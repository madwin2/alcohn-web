/**
 * Pasos compartidos para pasar de un logo subido a una muestra: medir el dibujo, analizarlo,
 * optimizarlo con IA si hace falta y elegir con qué textura o escena se genera la muestra.
 * Lo usan el wizard de compra y la ficha de producto. Solo navegador (usa canvas y window).
 */

import { resolveSceneId } from '@/lib/mockupScenes/scenes';
import type { WizardMaterial } from '@/data/stampUseCases';

export function medianOfSortedCopy(values: number[]): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/**
 * Proporción ancho/alto del DIBUJO del logo (bounding box del contenido), no del archivo completo.
 * - PNG/SVG con transparencia: usa el canal alpha.
 * - Imagen opaca: estima color de fondo con la mediana del borde y toma píxeles que se alejan bastante.
 */
export function measureLogoContentAspectRatioFromDataUrl(dataUrl: string): Promise<number> {
  return new Promise((resolve) => {
    if (!dataUrl.startsWith('data:image')) {
      resolve(1);
      return;
    }
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const nw = img.naturalWidth || 1;
      const nh = img.naturalHeight || 1;
      const fullRatio = Math.max(0.15, Math.min(8, nw / nh));

      const maxSide = 640;
      const scale = Math.min(1, maxSide / Math.max(nw, nh));
      const cw = Math.max(1, Math.round(nw * scale));
      const ch = Math.max(1, Math.round(nh * scale));

      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        resolve(fullRatio);
        return;
      }
      ctx.drawImage(img, 0, 0, cw, ch);
      let imageData: ImageData;
      try {
        imageData = ctx.getImageData(0, 0, cw, ch);
      } catch {
        resolve(fullRatio);
        return;
      }
      const data = imageData.data;

      const borderRs: number[] = [];
      const borderGs: number[] = [];
      const borderBs: number[] = [];
      const borderAs: number[] = [];
      const pushBorderPixel = (x: number, y: number) => {
        const i = (y * cw + x) * 4;
        borderRs.push(data[i]);
        borderGs.push(data[i + 1]);
        borderBs.push(data[i + 2]);
        borderAs.push(data[i + 3]);
      };
      for (let x = 0; x < cw; x++) {
        pushBorderPixel(x, 0);
        pushBorderPixel(x, ch - 1);
      }
      for (let y = 0; y < ch; y++) {
        pushBorderPixel(0, y);
        pushBorderPixel(cw - 1, y);
      }

      const bgR = medianOfSortedCopy(borderRs);
      const bgG = medianOfSortedCopy(borderGs);
      const bgB = medianOfSortedCopy(borderBs);
      const meanBorderAlpha = borderAs.reduce((a, b) => a + b, 0) / borderAs.length;

      // Borde mayormente transparente → recortar por alpha
      const useAlphaMask = meanBorderAlpha < 252;

      const colorDist = (i: number) => {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        return Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
      };

      let minX = cw;
      let minY = ch;
      let maxX = -1;
      let maxY = -1;
      let count = 0;

      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          const i = (y * cw + x) * 4;
          const a = data[i + 3];
          let isFg = false;
          if (useAlphaMask) {
            isFg = a > 32;
          } else {
            const d = colorDist(i);
            const dr = Math.abs(data[i] - bgR);
            const dg = Math.abs(data[i + 1] - bgG);
            const db = Math.abs(data[i + 2] - bgB);
            const maxRgbDiff = Math.max(dr, dg, db);
            // Contenido = distinto del color típico del borde (fondo)
            isFg = d > 48 || maxRgbDiff > 28;
          }
          if (isFg) {
            count++;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }

      const boxW = maxX - minX + 1;
      const boxH = maxY - minY + 1;
      const areaFrac = (boxW * boxH) / (cw * ch);

      if (count < 8 || maxX < minX || boxW < 2 || boxH < 2 || areaFrac < 0.0008) {
        resolve(fullRatio);
        return;
      }

      // Si casi todo el canvas quedó marcado, el criterio de fondo falló → volver al marco completo
      if (areaFrac > 0.985 && !useAlphaMask) {
        resolve(fullRatio);
        return;
      }

      const r = boxW / boxH;
      resolve(Math.max(0.15, Math.min(8, Number.isFinite(r) ? r : fullRatio)));
    };
    img.onerror = () => resolve(1);
    img.src = dataUrl;
  });
}

export async function parseJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Respuesta vacía del servidor');
  }
  if (trimmed.startsWith('<')) {
    throw new Error(
      'El servidor devolvió HTML en lugar de JSON (reiniciá `npm run dev` o revisá la ruta de la API).'
    );
  }
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    throw new Error('La respuesta del servidor no es JSON válido');
  }
}

export const LOGO_ANALYSIS_TIMEOUT_MS = 12000;
export const LOGO_OPTIMIZE_TIMEOUT_MS = 120000;
export const LOGO_MEASURE_TIMEOUT_MS = 7000;
export const MOCKUP_GENERATE_TIMEOUT_MS = 20000;

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  timeoutMessage: string
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error: unknown) {
    if ((error as { name?: string })?.name === 'AbortError') {
      throw new Error(timeoutMessage);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

// Función para analizar el logo con OpenAI (con proporción medida en el cliente si falla la API)
export const analyzeLogoWithAI = async (
  imageUrl: string,
  fallbackAspectRatio: number
): Promise<{
  isOptimal: boolean;
  hasPlainBackground: boolean;
  isComplex: boolean;
  needsOptimization: boolean;
  reason: string;
  aspectRatio: number;
}> => {
  try {
    console.log('Enviando logo a analizar...', imageUrl.substring(0, 100));

    const response = await fetchWithTimeout(
      '/api/logo/analyze',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ logo: imageUrl }),
      },
      LOGO_ANALYSIS_TIMEOUT_MS,
      'El analisis del logo tardo demasiado. Usamos la proporcion de tu archivo para sugerir medidas.'
    );

    const result = await parseJsonResponse(response);
    console.log('Respuesta del análisis:', result);

    if (!response.ok || !result.success) {
      const errMsg =
        typeof result.error === 'string'
          ? result.error
          : (result.error as { message?: string })?.message || 'Error al analizar el logo';
      throw new Error(errMsg);
    }

    const analysis = result.analysis as Record<string, unknown> | undefined;
    if (!analysis) throw new Error('Respuesta de análisis incompleta');

    let ar = Number(analysis.aspectRatio);
    if (!Number.isFinite(ar) || ar <= 0) {
      ar = fallbackAspectRatio;
    }

    return {
      isOptimal: Boolean(analysis.isOptimal),
      hasPlainBackground: Boolean(analysis.hasPlainBackground),
      isComplex: Boolean(analysis.isComplex),
      needsOptimization: Boolean(analysis.needsOptimization),
      reason: String(analysis.reason || ''),
      aspectRatio: ar,
    };
  } catch (error: unknown) {
    console.error('Error analizando logo:', error);
    const msg = error instanceof Error ? error.message : 'Error al analizar el logo';
    // Si la API cae, intentar optimización con IA igual (como antes)
    return {
      isOptimal: false,
      hasPlainBackground: false,
      isComplex: true,
      needsOptimization: true,
      reason: `${msg} Intentaremos optimizar el logo con IA.`,
      aspectRatio: fallbackAspectRatio,
    };
  }
};

// Función helper para convertir dataURL a File
export const dataUrlToFile = (dataUrl: string, filename = 'logo.png'): File => {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) throw new Error('Data URL inválido');
  const meta = dataUrl.slice(0, comma);
  const b64 = dataUrl.slice(comma + 1).replace(/\s/g, '');
  const mime = meta.match(/data:([^;]+)/)?.[1] ?? 'image/png';
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return new File([bytes], filename, { type: mime });
};

// Función para optimizar el logo con OpenAI
export const optimizeLogoWithAI = async (imageUrl: string): Promise<{ optimizedLogo: string; aspectRatio: number }> => {
  try {
    // Convertir dataURL a File
    const file = dataUrlToFile(imageUrl, 'logo.png');
    
    // Enviar como FormData
    const formData = new FormData();
    formData.append('logo', file);
    formData.append('forceAi', 'true');

    const response = await fetchWithTimeout(
      '/api/logo/optimize',
      {
        method: 'POST',
        body: formData, // No establecer Content-Type, el navegador lo hace automáticamente
      },
      LOGO_OPTIMIZE_TIMEOUT_MS,
      'La optimizacion del logo tardo demasiado.'
    );

    const result = await parseJsonResponse(response);

    if (!response.ok || !result.success) {
      const err =
        typeof result.error === 'string'
          ? result.error
          : 'Error al optimizar el logo';
      throw new Error(err);
    }

    const ar = Number(result.aspectRatio);
    const optimizedLogo = result.optimizedLogo;
    if (typeof optimizedLogo !== 'string' || !optimizedLogo.startsWith('data:')) {
      throw new Error('No se recibió imagen optimizada del servidor');
    }

    return {
      optimizedLogo,
      aspectRatio: Number.isFinite(ar) && ar > 0 ? ar : 1.0,
    };
  } catch (error: unknown) {
    throw error;
  }
};

/** Medición del dibujo recortado (trim) en el servidor. */
export const measureLogoOnServer = async (
  dataUrl: string
): Promise<{
  aspectRatio: number;
  contentWidthPx: number;
  contentHeightPx: number;
} | null> => {
  try {
    const response = await fetchWithTimeout(
      '/api/logo/measure',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logo: dataUrl }),
      },
      LOGO_MEASURE_TIMEOUT_MS,
      'La medicion del logo tardo demasiado.'
    );
    const result = await parseJsonResponse(response);
    if (!response.ok || !result.success) return null;
    const ar = Number(result.aspectRatio);
    const contentWidthPx = Number(result.widthPx);
    const contentHeightPx = Number(result.heightPx);
    if (!Number.isFinite(ar) || ar <= 0) return null;
    return {
      aspectRatio: Math.max(0.05, Math.min(30, ar)),
      contentWidthPx:
        Number.isFinite(contentWidthPx) && contentWidthPx > 0 ? contentWidthPx : 0,
      contentHeightPx:
        Number.isFinite(contentHeightPx) && contentHeightPx > 0 ? contentHeightPx : 0,
    };
  } catch {
    return null;
  }
};

/**
 * Qué muestra se genera:
 * - Cuero y madera: textura + efecto (como siempre).
 * - Hielo, pan, piel de cítrico y cerámica: escena fotográfica propia (`mockupScenes`).
 * - Jabón, chocolate, packaging (cartón), lacre y cuerina: también escena propia.
 * - El resto: textura de referencia de cuero o madera.
 */
export function resolveMockupGeneration(
  material: WizardMaterial,
  usoSlug?: string,
): {
  mockupMaterial: 'cuero' | 'madera';
  usesFallback: boolean;
  sceneId: string | null;
} {
  const sceneId = resolveSceneId(usoSlug) ?? resolveSceneId(material);
  if (material === 'madera') return { mockupMaterial: 'madera', usesFallback: false, sceneId: null };
  if (material === 'cuero') return { mockupMaterial: 'cuero', usesFallback: false, sceneId: null };
  const mockupMaterial =
    material === 'ceramica' || material === 'otros' ? 'madera' : 'cuero';
  return { mockupMaterial, usesFallback: !sceneId, sceneId };
}

