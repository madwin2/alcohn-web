'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { productsForMaterial } from '@/lib/mockupScenes/products';

type ProductResult = {
  imageUrl: string;
  fits: boolean;
  spotLabel: string;
  /** Medida real del dibujo del logo (mm). */
  logoMm: { width: number; height: number } | null;
};

/** 39 → "3,9" (cm, con coma). */
function cm(mm: number): string {
  return (Math.round(mm) / 10).toLocaleString('es-AR', { maximumFractionDigits: 1 });
}

type WizardProductPreviewProps = {
  /** Logo del cliente (data URL). */
  logoUrl?: string | null;
  /** Material del generador (`madera`, `cuero`…). Sin objetos para ese material, no se muestra. */
  material?: string | null;
  /**
   * Medida elegida: la placa del sello ("40x20mm") o el ancho del dibujo ("ancho:40", en mm;
   * el alto sale de la proporción del logo).
   */
  sizeLabel?: string | null;
  /** Otras medidas a dejar listas para que el cambio sea instantáneo. */
  prefetchSizes?: string[];
  className?: string;
};

async function fetchProductMockup(
  logo: string,
  size: string,
  objeto: string,
  signal?: AbortSignal,
): Promise<ProductResult | null> {
  const res = await fetch('/api/mockups/product', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(
      size.startsWith('ancho:') ? { logo, objeto, anchoLogoMm: Number(size.slice(6)) } : { logo, size, objeto },
    ),
    signal,
  });
  const json = (await res.json().catch(() => null)) as
    | {
        success?: boolean;
        imageUrl?: string;
        fits?: boolean;
        spotLabel?: string;
        logoMm?: { width: number; height: number };
      }
    | null;
  if (!json?.success || !json.imageUrl) return null;
  return {
    imageUrl: json.imageUrl,
    fits: json.fits !== false,
    spotLabel: json.spotLabel ?? '',
    logoMm: json.logoMm ?? null,
  };
}

/**
 * "Así queda en un producto": el logo a la medida elegida sobre la foto de un objeto real
 * (tabla, billetera…). El cliente solo elige el objeto; la posición se acomoda sola.
 */
export default function WizardProductPreview({
  logoUrl,
  material,
  sizeLabel,
  prefetchSizes,
  className = '',
}: WizardProductPreviewProps) {
  const products = useMemo(() => productsForMaterial(material), [material]);
  const [productId, setProductId] = useState<string | null>(null);
  const [result, setResult] = useState<ProductResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const cache = useRef(new Map<string, ProductResult>());
  const cacheLogo = useRef<string | null>(null);

  const activeId = products.some((p) => p.id === productId) ? productId : products[0]?.id ?? null;
  const product = products.find((p) => p.id === activeId) ?? null;
  const prefetchKey = (prefetchSizes ?? []).join('|');

  useEffect(() => {
    if (!logoUrl || !sizeLabel || !activeId) return;
    if (cacheLogo.current !== logoUrl) {
      cache.current.clear();
      cacheLogo.current = logoUrl;
    }
    const key = `${activeId}|${sizeLabel}`;
    const controller = new AbortController();
    let cancelled = false;

    const prefetchRest = async () => {
      for (const s of prefetchKey ? prefetchKey.split('|') : []) {
        if (cancelled) return;
        const k = `${activeId}|${s}`;
        if (cache.current.has(k)) continue;
        try {
          const r = await fetchProductMockup(logoUrl, s, activeId, controller.signal);
          if (r) cache.current.set(k, r);
        } catch {
          return;
        }
      }
    };

    const cached = cache.current.get(key);
    if (cached) {
      setResult(cached);
      setLoading(false);
      setFailed(false);
      void prefetchRest();
    } else {
      setLoading(true);
      setFailed(false);
      fetchProductMockup(logoUrl, sizeLabel, activeId, controller.signal)
        .then((r) => {
          if (cancelled) return;
          if (r) {
            cache.current.set(key, r);
            setResult(r);
          } else {
            setFailed(true);
          }
          setLoading(false);
          void prefetchRest();
        })
        .catch(() => {
          if (cancelled) return;
          setFailed(true);
          setLoading(false);
        });
    }
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [logoUrl, sizeLabel, activeId, prefetchKey]);

  if (!products.length || !logoUrl || !product) return null;

  const objectSize = product.sizeText;

  return (
    <section className={`border border-[var(--alcohn-line)] bg-[var(--alcohn-surface)] p-3 md:p-4 ${className}`}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-neutral-950 md:text-base">Así queda en un producto</h3>
        <span className="text-[12px] text-neutral-600">Tamaño real</span>
      </div>

      <div className="relative aspect-[3/2] w-full overflow-hidden bg-neutral-100">
        {result?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={result.imageUrl}
            alt={`Tu logo en ${product.label.toLowerCase()}`}
            className={`h-full w-full object-cover transition-opacity duration-200 ${loading ? 'opacity-60' : 'opacity-100'}`}
          />
        ) : null}
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="bg-white/90 px-3 py-1.5 text-[13px] font-medium text-neutral-800">
              Preparando la muestra…
            </span>
          </div>
        )}
        {!sizeLabel && !loading && (
          <div className="absolute inset-0 flex items-center justify-center px-4 text-center text-[13.5px] text-neutral-600">
            Elegí una medida para verla acá.
          </div>
        )}
      </div>

      <p className="mt-2 min-h-[20px] text-[13px] leading-snug text-neutral-700" aria-live="polite">
        {failed ? (
          'No pudimos armar esta muestra. Podés seguir igual: la medida no cambia.'
        ) : result && sizeLabel && !result.fits ? (
          <span className="font-medium text-amber-800">
            {result.logoMm ? `Tu logo de ${cm(result.logoMm.width)} × ${cm(result.logoMm.height)} cm` : 'Esta medida'} no
            entra en {product.label.toLowerCase()} ({objectSize}). Probá una medida más chica u otro objeto.
          </span>
        ) : result && sizeLabel ? (
          <>
            {result.logoMm ? (
              <>
                Tu logo mide{' '}
                <span className="font-medium">
                  {cm(result.logoMm.width)} × {cm(result.logoMm.height)} cm
                </span>{' '}
                ·{' '}
              </>
            ) : null}
            {product.label} de {objectSize} · {result.spotLabel}
          </>
        ) : null}
      </p>

      {products.length > 1 && (
        <div className="mt-2">
          <p className="mb-1.5 text-[12.5px] text-neutral-600">Probalo en</p>
          <div className="flex flex-wrap gap-2">
            {products.map((p) => {
              const on = p.id === activeId;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setProductId(p.id)}
                  className={`min-h-[44px] border px-3.5 text-[14px] font-medium transition-colors ${
                    on
                      ? 'border-[var(--alcohn-ink)] bg-[var(--alcohn-ink)] text-white'
                      : 'border-[var(--alcohn-line-strong)] bg-white text-neutral-900'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
