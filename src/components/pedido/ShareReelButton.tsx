'use client';

import { useEffect, useRef, useState } from 'react';

/** Texto sugerido para la publicación: Instagram no toma el texto que llega con el archivo. */
const CAPTION = 'Nuestro sello de bronce ya está en camino 🔥\nMecanizado por @alcohn.cnc';

type Status = 'idle' | 'working' | 'copied' | 'downloaded' | 'error';

/**
 * "Compartir en Instagram": abre el menú de compartir del teléfono con el MP4 del sello
 * (de ahí, Instagram lo carga para Reel, Historia o publicación). No hay forma de abrir
 * Instagram directo desde una web, por eso pasa por el menú. El video se baja apenas se
 * muestra el botón: si se bajara al tocar, el teléfono puede negar el menú por la demora.
 * Sin menú de compartir con archivos (compu, navegadores internos), se descarga el MP4.
 * El texto sugerido se copia antes, para pegarlo en la publicación.
 */
export default function ShareReelButton({
  videoUrl,
  fileName,
  label,
  onTrack,
}: {
  videoUrl: string;
  fileName: string;
  label: { share: string; copied: string; downloaded: string; error: string };
  onTrack?: (accion: string) => void;
}) {
  const file = useRef<File | null>(null);
  const [status, setStatus] = useState<Status>('idle');

  useEffect(() => {
    let cancelled = false;
    file.current = null;
    const t = setTimeout(() => {
      fetch(videoUrl)
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then((b) => {
          if (!cancelled) file.current = new File([b], fileName, { type: 'video/mp4' });
        })
        .catch(() => undefined);
    }, 1500);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [videoUrl, fileName]);

  useEffect(() => {
    if (status === 'idle' || status === 'working') return;
    const t = setTimeout(() => setStatus('idle'), 4500);
    return () => clearTimeout(t);
  }, [status]);

  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(CAPTION);
      return true;
    } catch {
      return false;
    }
  };

  const download = async () => {
    let blob: Blob | null = file.current;
    if (!blob) blob = await fetch(videoUrl).then((r) => (r.ok ? r.blob() : null));
    if (!blob) throw new Error('sin video');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const onClick = async () => {
    setStatus('working');
    try {
      const f = file.current;
      const canShareFile = Boolean(f && typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] }));
      if (f && canShareFile) {
        // Primero el texto: después del menú el portapapeles puede no estar disponible.
        const copied = await copyCaption();
        try {
          await navigator.share({ files: [f] });
          onTrack?.('compartir_video');
          setStatus(copied ? 'copied' : 'idle');
        } catch (e) {
          // Cerró el menú sin elegir: no es un error.
          if ((e as Error)?.name === 'AbortError') setStatus('idle');
          else throw e;
        }
        return;
      }
      await copyCaption();
      await download();
      onTrack?.('descargar_video');
      setStatus('downloaded');
    } catch {
      setStatus('error');
    }
  };

  const message =
    status === 'copied' ? label.copied : status === 'downloaded' ? label.downloaded : status === 'error' ? label.error : null;

  return (
    <div className="flex flex-col items-end gap-1.5">
      <button
        type="button"
        onClick={onClick}
        disabled={status === 'working'}
        className="inline-flex min-h-[36px] items-center gap-1.5 border border-[var(--alcohn-bronze)] bg-[var(--alcohn-bronze)] px-3 text-[12px] font-semibold tracking-wide text-neutral-950 transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        <svg aria-hidden viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="2" y="2" width="12" height="12" rx="3.5" />
          <circle cx="8" cy="8" r="2.8" />
          <circle cx="11.6" cy="4.4" r="0.5" fill="currentColor" />
        </svg>
        {label.share}
      </button>
      {message && (
        <p role="status" className="max-w-[230px] bg-black/75 px-2.5 py-1.5 text-right text-[11.5px] leading-snug text-white backdrop-blur-sm">
          {message}
        </p>
      )}
    </div>
  );
}
