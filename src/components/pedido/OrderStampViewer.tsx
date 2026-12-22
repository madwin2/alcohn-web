'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { pushGtmEvent } from '@/lib/analytics/gtm';
import { trackEvent } from '@/lib/analytics/client';
import { localizeText } from '@/lib/markets/localizeText';
import ShareReelButton from './ShareReelButton';
import type { MarketCode } from '@/lib/markets/types';
import type { KitAccessory } from '@/components/three/KitPieces';

/** Nombre de cada accesorio en "Qué incluye". */
const ACCESSORY_LABEL: Record<KitAccessory, string> = {
  SOLDADOR: 'calentador eléctrico',
  MANGO_GOLPE: 'mango metálico de golpe',
  BASE_REMACHADORA: 'base de aluminio para remachadora',
};

function joinY(list: string[]): string {
  return list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`;
}

function ViewerSkeleton({ label }: { label: string }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-black text-[13px] text-neutral-500">
      {label}
    </div>
  );
}

const CustomerStamp3D = dynamic(() => import('@/components/three/CustomerStamp3D'), {
  ssr: false,
  loading: () => <ViewerSkeleton label="…" />,
});

/** Sello de Alcohn de muestra, para el aviso de "acá vas a ver el tuyo". */
const BronzeStamp3D = dynamic(() => import('@/components/three/BronzeStamp3D'), {
  ssr: false,
  loading: () => <ViewerSkeleton label="…" />,
});

function canUseWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export type MockupMaterial = 'cuero' | 'madera' | 'pan' | 'lacre';

const MATERIAL_LABEL: Record<MockupMaterial, string> = {
  cuero: 'Cuero',
  madera: 'Madera',
  pan: 'Pan',
  lacre: 'Lacre',
};

/** Hash corto del link del vector: si se re-vectoriza, cambia la URL del mockup (y no se usa el guardado). */
function shortHash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Cómo marca: el vector pasado por el generador de mockups de la web, sobre el material. */
function MockupView({
  orderId,
  stamp,
  material,
  L,
}: {
  orderId: string;
  stamp: ViewerStamp;
  material: MockupMaterial;
  L: (s: string) => string;
}) {
  const src = `/api/orders/${orderId}/mockup?sello=${stamp.id}&material=${material}&v=${shortHash(stamp.vectorUrl)}`;
  const [state, setState] = useState<'cargando' | 'ok' | 'error'>('cargando');
  useEffect(() => setState('cargando'), [src]);
  return (
    <div className="relative h-full w-full bg-black">
      {state === 'cargando' && (
        <div className="absolute inset-0 flex items-center justify-center text-[13px] text-neutral-500">
          {L('Preparando la muestra…')}
        </div>
      )}
      {state === 'error' ? (
        <div className="absolute inset-0 flex items-center justify-center p-8 text-center text-[13px] text-neutral-400">
          {L('No pudimos armar la muestra ahora. Probá de nuevo en un rato.')}
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- imagen generada al vuelo por nuestra API
        <img
          key={src}
          src={src}
          alt={L(`Cómo marca el sello ${stamp.title} en ${MATERIAL_LABEL[material].toLowerCase()}`)}
          onLoad={() => setState('ok')}
          onError={() => setState('error')}
          className={`h-full w-full object-cover transition-opacity duration-300 ${state === 'ok' ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
    </div>
  );
}

export type View = '3d' | 'incluye' | 'marca' | 'foto';

/** Nombre de archivo para el vector: "alcohn-<diseño>". */
function slugFile(title: string) {
  const base = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `alcohn-${base || 'sello'}`;
}

export type ViewerStamp = {
  id: string;
  title: string;
  vectorUrl: string;
  longSideMm: number | null;
  photoUrl: string | null;
  mockupMaterial: MockupMaterial;
};

/** Botonera de vistas o sellos, sobre fondo oscuro. */
export function ViewerTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="tab"
          aria-selected={value === o.id}
          onClick={() => onChange(o.id)}
          className={`${size === 'sm' ? 'min-h-[36px] px-3 text-[12px]' : 'min-h-[44px] px-4 text-[13px]'} border font-medium tracking-wide backdrop-blur-sm transition-colors ${
            value === o.id
              ? 'border-white bg-white text-[#11100e]'
              : 'border-white/30 bg-black/60 text-white hover:border-white/70'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Visor del sello del cliente, ocupa todo el alto de su contenedor: 3D (el vector en
 * bronce, espejado como la pieza real), cómo marca (mockup del generador sobre cuero,
 * madera…) y, cuando existe, la foto real del sello terminado.
 */
export function OrderStampViewer({
  stamp,
  orderId,
  market,
  shareVideoUrl = null,
  request = null,
  accessories = [],
}: {
  stamp: ViewerStamp;
  orderId: string;
  market: MarketCode;
  /** Video 9:16 del sello para compartir en Instagram (si ya se grabó). */
  shareVideoUrl?: string | null;
  /** Pedido de vista desde afuera (p. ej. "Verlo armado" en Qué incluye); `n` cambia en cada pedido. */
  request?: { view: View; n: number } | null;
  /** Accesorios del pedido: aparecen en "Qué incluye", junto al sello. */
  accessories?: KitAccessory[];
}) {
  const L = (s: string) => localizeText(s, market);
  const [view, setView] = useState<View>(stamp.photoUrl ? 'foto' : '3d');
  const [material, setMaterial] = useState<MockupMaterial>(stamp.mockupMaterial);
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const interacted = useRef(false);

  useEffect(() => {
    setView(stamp.photoUrl ? 'foto' : '3d');
    setMaterial(stamp.mockupMaterial);
  }, [stamp.id, stamp.photoUrl, stamp.mockupMaterial]);

  useEffect(() => {
    if (request) setView(request.view);
  }, [request]);

  useEffect(() => {
    let cancelled = false;
    setSvg(null);
    setFailed(false);
    // Sin WebGL no hay 3D, pero el vector se baja igual (para descargarlo).
    if (!canUseWebGL()) setFailed(true);
    fetch(stamp.vectorUrl)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((text) => {
        if (!cancelled) setSvg(text);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [stamp.vectorUrl]);

  const onUnusable = useCallback(() => setFailed(true), []);

  const track = (accion: string) => {
    if (accion === 'girar') {
      if (interacted.current) return;
      interacted.current = true;
    }
    pushGtmEvent('pedido_3d_interaccion', { accion, market });
    void trackEvent('pedido_3d_interaccion', { metadata: { orden_id: orderId, accion, market } });
  };

  // Sin 3D (dispositivo viejo), se muestra directo cómo marca.
  // El armado (varilla, mango y prisionero) es para las placas; el cabezal de lacre va con su propio mango.
  const canAssemble = stamp.mockupMaterial !== 'lacre';
  const effectiveView: View =
    (view === '3d' || view === 'incluye') && failed ? 'marca' : view === 'incluye' && !canAssemble ? '3d' : view;
  const is3d = effectiveView === '3d' || effectiveView === 'incluye';

  const tabs: { id: View; label: string }[] = [
    ...(stamp.photoUrl ? [{ id: 'foto' as const, label: L('Foto real') }] : []),
    ...(!failed ? [{ id: '3d' as const, label: L('Tu sello en 3D') }] : []),
    ...(!failed && canAssemble ? [{ id: 'incluye' as const, label: L('Qué incluye') }] : []),
    { id: 'marca', label: L('Cómo marca') },
  ];
  const materials = Array.from(new Set<MockupMaterial>([stamp.mockupMaterial, 'cuero', 'madera']));

  const caption =
    effectiveView === '3d'
      ? L('Es el mismo archivo que sigue la fresa. La cara del sello lleva tu diseño espejado: así, al marcar, queda al derecho.')
      : effectiveView === 'incluye'
        ? L(
            `Incluye: tu sello de bronce con mango de madera, varilla de acero inoxidable M6 y prisionero para remachadora${
              accessories.length ? `; ${joinY(accessories.map((a) => ACCESSORY_LABEL[a]))}` : ''
            }. A escala real.`
          )
        : effectiveView === 'marca'
        ? L('Muestra de cómo queda la marca. El tono final depende del material, el calor y la presión.')
        : L('Tu sello terminado, recién salido de la máquina.');

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <div className="absolute inset-0" onPointerDown={() => is3d && track('girar')}>
        {effectiveView === 'foto' && stamp.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- foto de nuestro storage, tamaño variable
          <img
            src={stamp.photoUrl}
            alt={L(`Foto del sello ${stamp.title} terminado`)}
            className="h-full w-full object-cover"
          />
        ) : is3d ? (
          svg ? (
            <CustomerStamp3D
              kit={effectiveView === 'incluye' ? accessories : null}
              svg={svg}
              longSideMm={stamp.longSideMm}
              form={stamp.mockupMaterial === 'pan' ? 'contorno' : stamp.mockupMaterial === 'lacre' ? 'lacre' : 'placa'}
              onUnusable={onUnusable}
            />
          ) : (
            <ViewerSkeleton label={L('Armando tu sello en 3D…')} />
          )
        ) : (
          <MockupView orderId={orderId} stamp={stamp} material={material} L={L} />
        )}
      </div>

      {/* Descarga del vector, arriba a la izquierda */}
      {svg && effectiveView !== 'foto' && (
        <button
          type="button"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `${slugFile(stamp.title)}.svg`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            track('descargar_svg');
          }}
          className="absolute left-3 top-3 inline-flex min-h-[36px] items-center gap-1.5 border border-white/30 bg-black/60 px-3 text-[12px] font-medium tracking-wide text-white backdrop-blur-sm transition-colors hover:border-white/70 md:left-5 md:top-5"
        >
          <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M8 2v8m0 0L4.5 6.5M8 10l3.5-3.5M2.5 13.5h11" />
          </svg>
          <span>{L('Descargar vector')}<span className="hidden sm:inline"> (SVG)</span></span>
        </button>
      )}

      {/* Video para Instagram, arriba a la derecha (ahí van los materiales en "Cómo marca") */}
      {shareVideoUrl && effectiveView !== 'marca' && (
        <div className="absolute right-3 top-3 md:right-5 md:top-5">
          <ShareReelButton
            videoUrl={shareVideoUrl}
            fileName={`${slugFile(stamp.title)}.mp4`}
            label={{
              share: L('Compartir en Instagram'),
              copied: L('Texto copiado: pegalo en la publicación.'),
              downloaded: L('Video descargado. Subilo desde Instagram: el texto ya está copiado.'),
              error: L('No se pudo compartir. Probá de nuevo.'),
            }}
            onTrack={track}
          />
        </div>
      )}

      {/* Materiales de la muestra, arriba a la derecha */}
      {effectiveView === 'marca' && (
        <div className="absolute right-3 top-3 md:right-5 md:top-5">
          <ViewerTabs
            size="sm"
            label={L('Material de la muestra')}
            options={materials.map((m) => ({ id: m, label: L(MATERIAL_LABEL[m]) }))}
            value={material}
            onChange={(m) => {
              setMaterial(m);
              track(`material_${m}`);
            }}
          />
        </div>
      )}

      {/* Vistas y aclaración, abajo */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3 pb-3 pt-16 md:px-5 md:pb-5">
        {is3d && svg && (
          <p className="pointer-events-none mb-3 text-center text-[11px] uppercase tracking-[0.18em] text-neutral-400">
            {L('Arrastrá para girarlo')}
          </p>
        )}
        <ViewerTabs
          label={L('Vista del sello')}
          options={tabs}
          value={effectiveView}
          onChange={(v) => {
            setView(v);
            track(`vista_${v}`);
          }}
        />
        <p className="mt-2 hidden text-[12.5px] leading-snug text-neutral-300 md:block">{caption}</p>
      </div>
    </div>
  );
}

/**
 * Mientras se vectoriza: el sello de Alcohn como ejemplo de lo que va a ver.
 * `sin_diseno`: el pedido no lleva un diseño propio (accesorios, abecedario).
 */
export function StampViewerTeaser({
  market,
  mode = 'pendiente',
  canAdd = false,
  accessories = [],
}: {
  market: MarketCode;
  mode?: 'pendiente' | 'sin_diseno';
  /** Todavía se le puede sumar algo al pedido. */
  canAdd?: boolean;
  /** Pedido sin sello: sus accesorios en 3D, a escala real. */
  accessories?: KitAccessory[];
}) {
  const L = (s: string) => localizeText(s, market);
  const ownKit = mode === 'sin_diseno' && accessories.length > 0;
  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <div className="absolute inset-0">
        <BronzeStamp3D
          background="dark"
          lighting="hdri-08"
          pointerScope="element"
          kit={ownKit ? accessories : null}
          kitWithoutStamp={ownKit}
        />
      </div>
      <span className="pointer-events-none absolute left-3 top-3 border border-white/20 bg-black/50 px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] text-neutral-300 md:left-5 md:top-5">
        {ownKit ? L('Tu pedido en 3D') : L('Ejemplo con nuestro logo')}
      </span>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-4 pb-4 pt-20 md:px-6 md:pb-6">
        <p className="max-w-xl text-[14px] leading-relaxed text-neutral-200">
          {mode === 'sin_diseno' ? (
            <>
              <strong className="font-semibold text-white">
                {ownKit
                  ? L(`Incluye: ${joinY(accessories.map((a) => ACCESSORY_LABEL[a]))}.`)
                  : L('Así es un sello de bronce Alcohn.')}
              </strong>{' '}
              {canAdd
                ? L('Si querés uno con tu logo, lo podés sumar a este pedido y viaja en el mismo envío.')
                : L('Mecanizado en bronce macizo, con tu logo, para marcar cuero, madera y más.')}
            </>
          ) : (
            <>
              <strong className="font-semibold text-white">{L('Acá vas a ver tu sello en 3D.')}</strong>{' '}
              {L(
                'Apenas vectoricemos tu diseño, antes de que entre a la máquina, lo vas a poder girar y ver cómo marca sobre cuero o madera.'
              )}
            </>
          )}
        </p>
      </div>
    </div>
  );
}
