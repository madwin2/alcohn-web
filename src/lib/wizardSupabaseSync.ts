/**
 * Sincronización del BuyWizard con Supabase (vía API routes).
 * Errores se registran en consola; el flujo del wizard sigue aunque falle el sync.
 */

import {
  createMockupSolicitud,
  patchMockupSolicitud,
  uploadMockupImage,
  upsertCliente,
  type MockupUploadKind,
} from '@/lib/supabase/mockupApiClient';
import { saveWizardSupabaseSession } from '@/lib/wizardSupabaseSession';

type WizardMaterial = 'cuero' | 'madera' | 'ambos' | 'ceramica' | 'alimentos' | 'otros';

export async function syncWizardContact(
  nombre: string,
  whatsapp: string,
  email: string,
  webSessionId: string,
  mockupSolicitudId?: string | null
): Promise<string | null> {
  try {
    const { id } = await upsertCliente({ nombre, telefono: whatsapp, email });
    saveWizardSupabaseSession({
      web_session_id: webSessionId,
      cliente_id: id,
      mockup_solicitud_id: mockupSolicitudId ?? undefined,
    });
    return id;
  } catch (err) {
    console.error('[wizard] upsert cliente', err);
    return null;
  }
}

export async function syncWizardMockupContact(
  mockupId: string,
  contact: {
    clienteId?: string | null;
    nombre?: string;
    whatsapp?: string;
    email?: string;
  }
): Promise<void> {
  const patch: Record<string, unknown> = {};
  if (contact.clienteId) patch.cliente_id = contact.clienteId;
  if (contact.nombre?.trim()) patch.nombre_muestra = contact.nombre.trim();
  if (contact.whatsapp?.trim()) patch.whatsapp = contact.whatsapp.trim();
  if (contact.email?.trim()) patch.email = contact.email.trim();
  if (Object.keys(patch).length === 0) return;

  try {
    await patchMockupSolicitud(mockupId, patch);
  } catch (err) {
    console.error('[wizard] patch mockup contacto', err);
  }
}

export async function ensureMockupSolicitud(
  clienteId: string | null,
  material: WizardMaterial,
  opts: {
    nombre?: string;
    whatsapp?: string;
    email?: string;
    webSessionId: string;
    mockupSolicitudId?: string | null;
  }
): Promise<string | null> {
  if (opts.mockupSolicitudId) {
    saveWizardSupabaseSession({
      web_session_id: opts.webSessionId,
      cliente_id: clienteId ?? undefined,
      mockup_solicitud_id: opts.mockupSolicitudId,
    });
    await syncWizardMockupContact(opts.mockupSolicitudId, {
      clienteId,
      nombre: opts.nombre,
      whatsapp: opts.whatsapp,
      email: opts.email,
    });
    return opts.mockupSolicitudId;
  }

  try {
    const { id } = await createMockupSolicitud({
      cliente_id: clienteId ?? undefined,
      material,
      nombre_muestra: opts.nombre,
      whatsapp: opts.whatsapp,
      email: opts.email,
      web_session_id: opts.webSessionId,
    });
    saveWizardSupabaseSession({
      web_session_id: opts.webSessionId,
      cliente_id: clienteId ?? undefined,
      mockup_solicitud_id: id,
    });
    return id;
  } catch (err) {
    console.error('[wizard] create mockup solicitud', err);
    return null;
  }
}

export async function syncWizardLogos(
  mockupId: string,
  logoOriginal: string,
  logoOptimized?: string
): Promise<string | null> {
  try {
    const original = await uploadMockupImage(mockupId, 'logo_original', logoOriginal);
    if (logoOptimized && logoOptimized !== logoOriginal) {
      await uploadMockupImage(mockupId, 'logo_optimizado', logoOptimized);
    }
    return original.url;
  } catch (err) {
    console.error('[wizard] upload logos', err);
    return null;
  }
}

function mockupKindsForMaterial(material: WizardMaterial): MockupUploadKind[] {
  switch (material) {
    case 'madera':
      return ['mockup_madera'];
    case 'ambos':
      return ['mockup_cuero', 'mockup_madera'];
    default:
      return ['mockup_cuero'];
  }
}

export type WizardMedidasCotizacionJson = {
  /** Etiqueta legible (Pequeño / Mediano / Grande o medida en mm). */
  size: string;
  /** Medida real de fabricación, p. ej. `40×38mm` o `3×2,3CM`. */
  medidaExacta: string;
  approximateSizeKey?: 'pequeño' | 'medio' | 'grande';
  precio?: number;
  precio_transferencia?: number;
  customSize?: { width: number; height: number };
  tipo?: 'catalogo' | 'manual';
};

export async function syncWizardMedidasCotizacion(
  mockupId: string,
  medidas: WizardMedidasCotizacionJson
): Promise<void> {
  if (!medidas.medidaExacta.trim()) return;
  try {
    await patchMockupSolicitud(mockupId, {
      medidas_cotizacion_json: medidas,
    });
  } catch (err) {
    console.error('[wizard] medidas cotizacion', err);
  }
}

export async function syncWizardMockupPreview(
  mockupId: string,
  material: WizardMaterial,
  mockupDataUrl: string,
  cotizacion?: { size: string; price?: number; approximateSizeKey?: string } | WizardMedidasCotizacionJson
): Promise<void> {
  try {
    const kinds = mockupKindsForMaterial(material);
    for (const kind of kinds) {
      await uploadMockupImage(mockupId, kind, mockupDataUrl);
    }
    await patchMockupSolicitud(mockupId, {
      estado: 'completado',
      medidas_cotizacion_json: cotizacion ?? null,
    });
  } catch (err) {
    console.error('[wizard] sync mockup preview', err);
  }
}

export async function markMockupPendingApproval(mockupId: string): Promise<void> {
  try {
    await patchMockupSolicitud(mockupId, { estado: 'pendiente_aprobacion' });
  } catch (err) {
    console.error('[wizard] pendiente_aprobacion', err);
  }
}

export async function markCheckoutStarted(mockupId: string, carritoJson: unknown): Promise<void> {
  try {
    await patchMockupSolicitud(mockupId, {
      checkout_iniciado_at: new Date().toISOString(),
      carrito_json: carritoJson,
    });
  } catch (err) {
    console.error('[wizard] checkout_iniciado', err);
  }
}
