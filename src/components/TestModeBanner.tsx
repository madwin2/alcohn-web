'use client';

import { useEffect, useState } from 'react';
import {
  exitTestMode,
  getTestModeLog,
  isTestMode,
  TEST_MODE_EVENT,
  type TestModeLogEntry,
} from '@/lib/testMode';

const KIND_LABEL: Record<TestModeLogEntry['kind'], string> = {
  evento: 'Base',
  gtm: 'GA4',
  meta: 'Meta',
  base: 'Guardado',
  pedido: 'Pedido',
};

/**
 * Aviso fijo del modo prueba (`?prueba=1`): deja claro que no se guarda nada y muestra cada
 * envío que se frenó, para revisar qué eventos se habrían mandado.
 */
export default function TestModeBanner() {
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<TestModeLogEntry[]>([]);

  useEffect(() => {
    setOn(isTestMode());
    setLog(getTestModeLog());
    const onEntry = () => {
      setOn(isTestMode());
      setLog(getTestModeLog());
    };
    window.addEventListener(TEST_MODE_EVENT, onEntry);
    return () => window.removeEventListener(TEST_MODE_EVENT, onEntry);
  }, []);

  if (!on) return null;

  const exit = () => {
    exitTestMode();
    const url = new URL(window.location.href);
    url.searchParams.delete('prueba');
    window.location.assign(url.toString());
  };

  return (
    // Celular: pastilla chica sobre el logo del encabezado (no tapa botones ni títulos). Desktop: abajo a la izquierda.
    <div className="fixed right-2 top-[14px] z-[200] flex max-w-[calc(100vw-1rem)] flex-col-reverse items-end font-sans md:bottom-5 md:left-5 md:right-auto md:top-auto md:flex-col md:items-start">
      {open && (
        <div className="mt-2 max-h-[50vh] md:mb-2 md:mt-0 w-[min(420px,calc(100vw-1.5rem))] overflow-y-auto border border-neutral-300 bg-[#f7f7f5] shadow-[0_18px_40px_-18px_rgba(17,16,14,0.5)]">
          <div className="sticky top-0 flex items-center justify-between gap-3 border-b border-neutral-200 bg-[#f7f7f5] px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
              Frenado en esta pestaña · {log.length}
            </p>
            <button
              type="button"
              onClick={exit}
              className="text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-950 underline underline-offset-4"
            >
              Salir del modo prueba
            </button>
          </div>
          {log.length === 0 ? (
            <p className="px-3 py-3 text-[12.5px] text-neutral-500">Todavía nada.</p>
          ) : (
            <ol className="divide-y divide-neutral-200">
              {[...log].reverse().map((e, i) => (
                <li key={`${e.at}-${i}`} className="px-3 py-2">
                  <div className="flex items-baseline gap-2">
                    <span className="w-14 shrink-0 text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[var(--alcohn-bronze-dark)]">
                      {KIND_LABEL[e.kind]}
                    </span>
                    <span className="min-w-0 truncate text-[12.5px] font-medium text-neutral-950">{e.name}</span>
                  </div>
                  {e.data !== undefined && (
                    <p className="mt-0.5 truncate pl-16 font-mono text-[10.5px] text-neutral-500">
                      {JSON.stringify(e.data)}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      <div className="flex items-stretch bg-neutral-950 text-white shadow-[0_12px_30px_-12px_rgba(17,16,14,0.7)]">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex items-center gap-2 px-3 py-1.5 text-left md:gap-2.5 md:px-3.5 md:py-2.5"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--alcohn-bronze)]" />
          <span>
            <span className="block text-[10.5px] font-semibold uppercase tracking-[0.14em]">
              Modo prueba<span className="tabular-nums text-white/60 md:hidden"> · {log.length}</span>
            </span>
            <span className="hidden text-[11px] text-white/60 md:block">
              No se guarda nada · {log.length} {log.length === 1 ? 'envío frenado' : 'envíos frenados'}
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={exit}
          className="hidden border-l border-white/15 px-3.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/80 hover:text-white md:block"
        >
          Salir
        </button>
      </div>
    </div>
  );
}
