'use client';

import { useEffect, useRef, useState } from 'react';
import { trackEvent } from '@/lib/analytics/client';
import { STAMP_SIZE_CATEGORIES, type StampSizeCategoryKey } from '@/lib/stampSizeCategories';
import { createMockupSolicitud, uploadMockupImage } from '@/lib/supabase/mockupApiClient';
import type { WizardMaterial } from '@/data/stampUseCases';
import { saveCheckoutPrefill } from '@/lib/checkoutPrefill';
import {
  MOCKUP_GENERATE_TIMEOUT_MS,
  analyzeLogoWithAI,
  fetchWithTimeout,
  measureLogoContentAspectRatioFromDataUrl,
  optimizeLogoWithAI,
  parseJsonResponse,
  resolveMockupGeneration,
} from '@/lib/logoMockupPipeline';
import { getOrCreateWebSessionId } from '@/lib/wizardSupabaseSession';
import {
  markMockupPendingApproval,
  syncWizardContact,
  syncWizardLogos,
  syncWizardMockupContact,
  syncWizardMockupPreview,
  type WizardMedidasCotizacionJson,
} from '@/lib/wizardSupabaseSync';

export type Measure = { ancho: number; largo: number };
export type CategoryQuote = {
  key: StampSizeCategoryKey;
  price: number;
  transferPrice: number;
  measures: Measure[];
};

/**
 * Respaldo si el cotizador no responde (sin red / Supabase caído). Mismos valores que el
 * catálogo al 10/11/2026; el checkout igual re-cotiza en el servidor antes de cobrar.
 */
export const FALLBACK_QUOTES: Record<StampSizeCategoryKey, CategoryQuote> = {
  chico: { key: 'chico', transferPrice: 76000, price: 87400, measures: [{ ancho: 3, largo: 2 }, { ancho: 2.5, largo: 2.5 }, { ancho: 4, largo: 2 }, { ancho: 8, largo: 1 }] },
  mediano: { key: 'mediano', transferPrice: 91500, price: 105225, measures: [{ ancho: 3, largo: 3 }, { ancho: 5, largo: 3 }, { ancho: 4, largo: 4 }, { ancho: 5, largo: 4 }] },
  grande: { key: 'grande', transferPrice: 113000, price: 129950, measures: [{ ancho: 6, largo: 4 }, { ancho: 7, largo: 4 }, { ancho: 8, largo: 3 }, { ancho: 8, largo: 4 }] },
};

/** Precio y medidas de chico / mediano / grande desde el catálogo (con respaldo local). */
export function useCategoryQuotes(): Record<StampSizeCategoryKey, CategoryQuote> {
  const [quotes, setQuotes] = useState<Record<StampSizeCategoryKey, CategoryQuote>>(FALLBACK_QUOTES);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/cotizador/categorias')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { categories?: CategoryQuote[] } | null) => {
        if (cancelled || !data?.categories?.length) return;
        const next = { ...FALLBACK_QUOTES };
        for (const c of data.categories) {
          if (c.price > 0 && c.transferPrice > 0 && next[c.key]) next[c.key] = c;
        }
        setQuotes(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return quotes;
}

/** Lado largo primero, como en el catálogo. */
export function orientMeasure(ancho: number, largo: number): Measure {
  return { ancho: Math.max(ancho, largo), largo: Math.min(ancho, largo) };
}

/** Sin cotizador: el tamaño más chico cuyas medidas contienen la pedida. */
export function categoryByContainment(
  quotes: Record<StampSizeCategoryKey, CategoryQuote>,
  m: Measure
): StampSizeCategoryKey | null {
  const o = orientMeasure(m.ancho, m.largo);
  for (const cat of STAMP_SIZE_CATEGORIES) {
    const fits = quotes[cat.key].measures.some((q) => {
      const qo = orientMeasure(q.ancho, q.largo);
      return o.ancho <= qo.ancho + 0.001 && o.largo <= qo.largo + 0.001;
    });
    if (fits) return cat.key;
  }
  return null;
}

const MAX_LOGO_BYTES = 12 * 1024 * 1024;
const MAX_LOGO_SIDE_PX = 1800;

export type LogoState =
  | { status: 'none' }
  | { status: 'uploading'; name: string; preview: string }
  | {
      status: 'ready';
      name: string;
      preview: string;
      solicitudId: string;
      dataUrl: string;
      /** Ancho / alto del dibujo (sin el fondo); null si no se pudo medir (PDF). */
      aspect: number | null;
    }
  /** `uploadFailed`: el archivo no se pudo guardar (servidor); igual se le piden los datos. */
  | { status: 'error'; message: string; uploadFailed?: boolean };

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/** Achica fotos grandes del celular antes de subirlas (el logo no necesita 4000 px). */
async function prepareLogoDataUrl(file: File): Promise<string> {
  const dataUrl = await readFileAsDataUrl(file);
  if (file.type === 'image/svg+xml' || !file.type.startsWith('image/')) return dataUrl;
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('No pudimos leer la imagen.'));
    img.src = dataUrl;
  });
  const longest = Math.max(img.naturalWidth, img.naturalHeight);
  if (longest <= MAX_LOGO_SIDE_PX && file.size < 2.5 * 1024 * 1024) return dataUrl;
  const scale = MAX_LOGO_SIDE_PX / longest;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.naturalWidth * Math.min(1, scale));
  canvas.height = Math.round(img.naturalHeight * Math.min(1, scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(file.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.9);
}

/** Sube el logo opcional de la ficha a una solicitud de muestra nueva. */
export function useFichaLogoUpload({ usoSlug, buyMaterial }: { usoSlug: string; buyMaterial: WizardMaterial }) {
  const [logo, setLogo] = useState<LogoState>({ status: 'none' });
  const uploadSeq = useRef(0);

  const upload = async (file: File) => {
    if (file.size > MAX_LOGO_BYTES) {
      setLogo({ status: 'error', message: 'El archivo es muy pesado (máximo 12 MB).' });
      return;
    }
    const seq = ++uploadSeq.current;
    let dataUrl: string;
    try {
      dataUrl = await prepareLogoDataUrl(file);
    } catch (err) {
      console.error('[ficha] leer logo', err);
      if (seq !== uploadSeq.current) return;
      setLogo({ status: 'error', message: 'No pudimos leer el archivo. Probá con otra imagen o un PDF.' });
      return;
    }
    const preview = file.type.startsWith('image/') ? dataUrl : '';
    setLogo({ status: 'uploading', name: file.name, preview });
    // Un reintento: un corte de red momentáneo no debería costar el lead.
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const { id } = await createMockupSolicitud({
          material: buyMaterial,
          metadata_web: { origen: 'ficha_producto', uso_slug: usoSlug },
          web_session_id: getOrCreateWebSessionId(),
        });
        const [aspect] = await Promise.all([
          preview ? measureLogoContentAspectRatioFromDataUrl(dataUrl).catch(() => null) : Promise.resolve(null),
          uploadMockupImage(id, 'logo_original', dataUrl),
        ]);
        if (seq !== uploadSeq.current) return;
        setLogo({ status: 'ready', name: file.name, preview, solicitudId: id, dataUrl, aspect });
        void trackEvent('ficha_logo_subido', { metadata: { uso: usoSlug } });
        return;
      } catch (err) {
        console.error(`[ficha] subir logo (intento ${attempt})`, err);
        if (seq !== uploadSeq.current) return;
      }
    }
    setLogo({
      status: 'error',
      uploadFailed: true,
      message: 'No pudimos subir el logo. Podés comprar igual y mandarlo por WhatsApp.',
    });
    void trackEvent('ficha_logo_error', { metadata: { uso: usoSlug } });
  };

  const clear = () => {
    uploadSeq.current += 1;
    setLogo({ status: 'none' });
  };

  return { logo, upload, clear };
}

export type MuestraState =
  | { status: 'none' }
  /** Logo subido, falta que deje sus datos (el cartel está abierto o lo cerró). */
  | { status: 'needs-contact' }
  | { status: 'generating'; message: string }
  | { status: 'ready'; url: string; thumbnailUrl: string }
  /** No se pudo generar sola (PDF, logo complejo o error): la armamos a mano y se la mandamos. */
  | { status: 'manual' }
  | { status: 'error'; message: string };

export type MuestraContact = { nombre: string; telefono: string; email: string };

/** Medida de referencia cuando todavía no eligió una (la misma que usa el wizard). */
const REFERENCE_SIZE = '40x40mm';

/**
 * Muestra gratis de la ficha: después de subir el logo pide nombre, teléfono y mail, y con eso
 * corre el mismo camino que el wizard (análisis → optimización con IA si hace falta → muestra en
 * el material del uso). Todo queda en la solicitud de muestra que creó la subida del logo.
 */
export function useFichaMuestra({ usoSlug, buyMaterial }: { usoSlug: string; buyMaterial: WizardMaterial }) {
  const [muestra, setMuestra] = useState<MuestraState>({ status: 'none' });
  const runSeq = useRef(0);

  const reset = () => {
    runSeq.current += 1;
    setMuestra({ status: 'none' });
  };

  const requestContact = () => {
    runSeq.current += 1;
    setMuestra({ status: 'needs-contact' });
  };

  const generate = async (
    logo: Extract<LogoState, { status: 'ready' }>,
    contact: MuestraContact,
    measureMm: { widthMm: number; heightMm: number } | null,
    /** Medida y precio elegidos al momento de guardar la muestra (pueden cambiar mientras se genera). */
    getMedidas: () => WizardMedidasCotizacionJson | null
  ) => {
    const seq = ++runSeq.current;
    const alive = () => seq === runSeq.current;
    const mid = logo.solicitudId;
    setMuestra({ status: 'generating', message: 'Preparando tu logo…' });

    saveCheckoutPrefill({ nombre: contact.nombre, whatsapp: contact.telefono, email: contact.email });
    const webSessionId = getOrCreateWebSessionId();
    const clienteId = await syncWizardContact(contact.nombre, contact.telefono, contact.email, webSessionId, mid);
    await syncWizardMockupContact(mid, {
      clienteId,
      nombre: contact.nombre,
      whatsapp: contact.telefono,
      email: contact.email,
    });
    void trackEvent('ficha_muestra_pedida', { metadata: { uso: usoSlug } });

    // Un PDF no se puede leer en el navegador: la muestra la armamos nosotros.
    if (!logo.dataUrl.startsWith('data:image')) {
      await markMockupPendingApproval(mid);
      if (alive()) setMuestra({ status: 'manual' });
      return;
    }

    try {
      const original = logo.dataUrl;
      const aspect = await measureLogoContentAspectRatioFromDataUrl(original);
      const analysis = await analyzeLogoWithAI(original, aspect);
      if (!alive()) return;

      let finalLogo = original;
      const shouldOptimize =
        analysis.needsOptimization || !analysis.isOptimal || analysis.isComplex || !analysis.hasPlainBackground;
      if (shouldOptimize) {
        setMuestra({ status: 'generating', message: 'Limpiando tu logo para el bronce…' });
        try {
          finalLogo = (await optimizeLogoWithAI(original)).optimizedLogo;
        } catch (err) {
          console.info('[ficha] optimización omitida; se usa el logo original', err);
        }
        if (!alive()) return;
        // Logo complejo que no se pudo limpiar: mejor revisarlo a mano que mostrar una muestra fea.
        if (finalLogo === original && (analysis.isComplex || !analysis.hasPlainBackground)) {
          await markMockupPendingApproval(mid);
          if (alive()) setMuestra({ status: 'manual' });
          return;
        }
        void syncWizardLogos(mid, original, finalLogo);
      }

      setMuestra({ status: 'generating', message: `Grabando tu logo en ${muestraMaterialLabel(buyMaterial)}…` });
      const { mockupMaterial, sceneId } = resolveMockupGeneration(buyMaterial, usoSlug);
      const size = measureMm ? `${measureMm.widthMm}x${measureMm.heightMm}mm` : REFERENCE_SIZE;
      const response = await fetchWithTimeout(
        '/api/mockups/generate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            logo: finalLogo,
            size,
            material: sceneId ? buyMaterial : mockupMaterial,
            uso: usoSlug,
            sizeIsReference: !measureMm,
            // En la galería cuadrada el logo de 54 mm queda debajo de las flechas: más chico.
            displayLongMm: 32,
          }),
        },
        MOCKUP_GENERATE_TIMEOUT_MS,
        'La muestra tardó demasiado en generarse.'
      );
      const result = (await parseJsonResponse(response)) as {
        success?: boolean;
        mockupUrl?: string;
        thumbnailUrl?: string;
      };
      if (!result.success || !result.mockupUrl) throw new Error('No se pudo generar la muestra.');
      if (!alive()) return;
      setMuestra({ status: 'ready', url: result.mockupUrl, thumbnailUrl: result.thumbnailUrl || result.mockupUrl });
      void syncWizardMockupPreview(mid, buyMaterial, result.mockupUrl, getMedidas() ?? { size });
      void trackEvent('ficha_muestra_generada', { metadata: { uso: usoSlug, optimizado: finalLogo !== original } });
    } catch (err) {
      console.error('[ficha] generar muestra', err);
      await markMockupPendingApproval(mid);
      if (alive()) setMuestra({ status: 'manual' });
    }
  };

  /**
   * El logo no se pudo subir: igual se guarda el cliente (como hace el wizard) y la muestra se
   * arma a mano por WhatsApp.
   */
  const saveContactOnly = async (contact: MuestraContact) => {
    runSeq.current += 1;
    saveCheckoutPrefill({ nombre: contact.nombre, whatsapp: contact.telefono, email: contact.email });
    await syncWizardContact(contact.nombre, contact.telefono, contact.email, getOrCreateWebSessionId(), null);
    void trackEvent('ficha_contacto_sin_logo', { metadata: { uso: usoSlug } });
    setMuestra({ status: 'manual' });
  };

  return { muestra, reset, requestContact, generate, saveContactOnly };
}

function muestraMaterialLabel(material: WizardMaterial): string {
  switch (material) {
    case 'cuero':
      return 'cuero';
    case 'madera':
      return 'madera';
    case 'ceramica':
      return 'cerámica';
    default:
      return 'tu material';
  }
}
