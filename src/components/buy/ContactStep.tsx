'use client';

import { useState } from 'react';
import { useMarket } from '@/contexts/MarketContext';
import { localizeTree } from '@/lib/markets/localizeTree';

interface ContactStepProps {
  nombre: string;
  whatsapp: string;
  email: string;
  onSubmit: (nombre: string, whatsapp: string, email: string) => void;
  /** Logo ya subido: se muestra arriba para que se note que falta poco. */
  logoUrl?: string;
  onChangeLogo?: () => void;
  isProcessing?: boolean;
  processingMessage?: string;
  /** Etiqueta del paso («Paso 03 de 05»), arriba del título en desktop. */
  eyebrow?: string;
}

function ContactStepContent({
  nombre: initialNombre,
  whatsapp: initialWhatsapp,
  email: initialEmail,
  onSubmit,
  logoUrl,
  onChangeLogo,
  isProcessing = false,
  processingMessage = 'Optimizando tu logo… Generando tu muestra…',
  eyebrow,
}: ContactStepProps) {
  const { config } = useMarket();
  const [nombre, setNombre] = useState(initialNombre);
  const [whatsapp, setWhatsapp] = useState(initialWhatsapp);
  const [email, setEmail] = useState(initialEmail);
  const [errors, setErrors] = useState<{ nombre?: string; whatsapp?: string; email?: string }>({});

  const validateWhatsApp = (value: string): boolean => {
    const cleaned = value.replace(/[\s\-\(\)]/g, '');
    return cleaned.length >= 10 && /^[\+]?[0-9]+$/.test(cleaned);
  };

  const validateEmail = (value: string): boolean => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(value);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newErrors: { nombre?: string; whatsapp?: string; email?: string } = {};

    if (!nombre.trim()) {
      newErrors.nombre = 'Ingresá tu nombre';
    }

    if (!whatsapp.trim()) {
      newErrors.whatsapp = 'Ingresá tu WhatsApp';
    } else if (!validateWhatsApp(whatsapp)) {
      newErrors.whatsapp = 'Revisá el número (con código de área)';
    }

    if (!email.trim()) {
      newErrors.email = 'Ingresá tu email';
    } else if (!validateEmail(email)) {
      newErrors.email = 'Revisá el email';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    onSubmit(nombre.trim(), whatsapp.trim(), email.trim());
  };

  if (isProcessing) {
    return (
      <div className="wizard-step flex min-h-[280px] flex-col justify-center md:min-h-[360px] md:items-center md:space-y-5 md:px-2 md:py-12 md:text-center md:[animation:none]">
        <div className="wizard-step-heading md:max-w-md md:space-y-2 md:text-center">
          <h2 className="text-[21px] font-semibold tracking-tight text-neutral-950 md:text-2xl">
            Preparando tu muestra…
          </h2>
          <p className="mt-1 text-[13.5px] text-neutral-600 md:text-base">
            Tarda unos segundos. No cierres la página.
          </p>
        </div>
        <div className="wizard-sheet mt-2 space-y-1 border border-[var(--alcohn-line)] bg-[var(--alcohn-surface)] p-4 md:mt-0 md:max-w-md md:border-0 md:bg-transparent md:p-0 md:shadow-none">
          <div className="flex items-center gap-2.5 py-1.5 text-[13.5px] text-neutral-900">
            <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-emerald-700 text-[10px] text-white">
              ✓
            </span>
            <span>Analizando tu logo</span>
          </div>
          <div className="flex items-center gap-2.5 py-1.5 text-[13.5px] font-semibold text-neutral-900">
            <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-[var(--alcohn-line)] border-t-[var(--alcohn-ink)]" />
            <span>{processingMessage}</span>
          </div>
          <div className="flex items-center gap-2.5 py-1.5 text-[13.5px] text-neutral-400">
            <span className="h-[18px] w-[18px] shrink-0 rounded-full border-[1.5px] border-[var(--alcohn-line-strong)]" />
            <span>Generando muestra digital</span>
          </div>
        </div>
        <div className="mx-auto mt-4 hidden h-12 w-12 animate-spin rounded-full border-4 border-[var(--alcohn-line)] border-t-[var(--alcohn-bronze)] md:block" />
      </div>
    );
  }

  return (
    <div className="wizard-step wizard-hang md:space-y-6 md:[animation:none]">
      {logoUrl && (
        <div className="mb-3 flex items-center gap-3 border border-[var(--alcohn-line)] bg-white p-2 pr-3 md:mb-0">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center bg-[var(--alcohn-surface)] p-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logoUrl} alt="Tu logo" className="max-h-full max-w-full object-contain" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-semibold text-neutral-900">
              <span className="text-emerald-700" aria-hidden>✓ </span>Tu logo está listo
            </p>
            <p className="text-[12px] text-neutral-500">Solo falta a dónde mandarte la muestra.</p>
          </div>
          {onChangeLogo && (
            <button
              type="button"
              onClick={onChangeLogo}
              className="min-h-[40px] shrink-0 text-[12.5px] font-medium text-neutral-600 underline underline-offset-2"
            >
              Cambiar
            </button>
          )}
        </div>
      )}
      <div className="wizard-step-heading" data-eyebrow={eyebrow}>
        <h2 className="text-[21px] font-semibold tracking-tight text-neutral-950 md:mb-2 md:text-2xl">
          <span className="md:hidden">¿A dónde te enviamos la muestra?</span>
          <span className="hidden md:inline">Dejanos tus datos y generamos tu muestra ahora</span>
        </h2>
        <p className="mt-1 text-[13.5px] leading-relaxed text-neutral-600 md:text-base">
          <span className="md:hidden">
            En segundos ves tu muestra, las medidas y el precio. Es gratis y sin compromiso, y te
            la mandamos también por WhatsApp.
          </span>
          <span className="hidden md:inline">
            Ya elegiste material y subiste tu logo. Dejanos tus datos y en segundos generamos la muestra digital, medidas y precio.
          </span>
        </p>
        <div className="mt-8 hidden max-w-[30rem] md:block">
          <div className="pb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500">Después</div>
          <ol className="border-y border-neutral-200">
            {[
              { k: 'Tu muestra', v: 'Tu logo sobre un producto real, en segundos.' },
              { k: 'Medida y precio', v: 'Elegís el tamaño y ves el precio final.' },
              { k: 'Pago', v: 'Elegís cómo pagar. No se cobra nada antes.' },
            ].map((row, i) => (
              <li key={row.k} className={`grid grid-cols-[1.75rem_1fr] gap-x-3 py-3 ${i > 0 ? 'border-t border-neutral-200' : ''}`}>
                <span className="text-[11px] font-medium tabular-nums tracking-[0.08em] text-neutral-400">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span>
                  <span className="block text-[14px] font-medium text-neutral-950">{row.k}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-neutral-600">{row.v}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex items-start gap-2 text-[12.5px] leading-snug text-neutral-500">
            <svg aria-hidden viewBox="0 0 20 20" className="mt-0.5 h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.6}>
              <rect x="4" y="9" width="12" height="8" />
              <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
            </svg>
            Usamos tus datos solo para la muestra y tu pedido. Sin spam.
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5 md:space-y-4">
        <div className={`wizard-field ${errors.nombre ? 'has-error' : ''}`}>
          <label htmlFor="nombre" className="mb-1.5 block text-xs font-semibold uppercase text-gray-600 md:mb-2">
            Nombre
          </label>
          <input
            type="text"
            id="nombre"
            autoComplete="name"
            value={nombre}
            onChange={(e) => {
              setNombre(e.target.value);
              if (errors.nombre) setErrors({ ...errors, nombre: undefined });
            }}
            className={`w-full border bg-white px-3.5 py-3 text-base text-neutral-950 focus:outline-none md:px-4 md:py-3 md:text-sm md:focus:ring-2 md:focus:ring-[var(--alcohn-bronze)] ${
              errors.nombre ? 'border-red-500' : 'border-[var(--alcohn-line-strong)] md:border-[var(--alcohn-line)]'
            }`}
          />
          {errors.nombre && (
            <p className="mt-1 text-sm text-red-600">{errors.nombre}</p>
          )}
        </div>

        <div className={`wizard-field ${errors.whatsapp ? 'has-error' : ''}`}>
          <label htmlFor="whatsapp" className="mb-1.5 block text-xs font-semibold uppercase text-gray-600 md:mb-2">
            WhatsApp
          </label>
          <input
            type="tel"
            id="whatsapp"
            autoComplete="tel"
            inputMode="tel"
            value={whatsapp}
            onChange={(e) => {
              setWhatsapp(e.target.value);
              if (errors.whatsapp) setErrors({ ...errors, whatsapp: undefined });
            }}
            className={`w-full border bg-white px-3.5 py-3 text-base text-neutral-950 focus:outline-none md:px-4 md:py-3 md:text-sm md:focus:ring-2 md:focus:ring-[var(--alcohn-bronze)] ${
              errors.whatsapp ? 'border-red-500' : 'border-[var(--alcohn-line-strong)] md:border-[var(--alcohn-line)]'
            }`}
            placeholder={config.phoneExample}
          />
          {errors.whatsapp ? (
            <p className="mt-1 text-sm text-red-600">{errors.whatsapp}</p>
          ) : (
            <p className="mt-1 text-[11.5px] text-neutral-500 md:text-xs">
              Con código de país y área
            </p>
          )}
        </div>

        <div className={`wizard-field ${errors.email ? 'has-error' : ''}`}>
          <label htmlFor="email" className="mb-1.5 block text-xs font-semibold uppercase text-gray-600 md:mb-2">
            Email
          </label>
          <input
            type="email"
            id="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors({ ...errors, email: undefined });
            }}
            className={`w-full border bg-white px-3.5 py-3 text-base text-neutral-950 focus:outline-none md:px-4 md:py-3 md:text-sm md:focus:ring-2 md:focus:ring-[var(--alcohn-bronze)] ${
              errors.email ? 'border-red-500' : 'border-[var(--alcohn-line-strong)] md:border-[var(--alcohn-line)]'
            }`}
          />
          {errors.email && (
            <p className="mt-1 text-sm text-red-600">{errors.email}</p>
          )}
        </div>

        <div className="wizard-notice md:hidden">
          <span aria-hidden>🔒</span>
          <span>Usamos tus datos solo para la muestra y tu pedido. Sin spam.</span>
        </div>

        <button
          type="submit"
          className="wizard-cta-btn flex w-full min-h-[52px] items-center justify-center border border-[var(--alcohn-ink)] bg-[var(--alcohn-ink)] px-4 text-[12.5px] font-semibold uppercase tracking-wider text-white transition-colors hover:bg-neutral-800 md:min-h-[44px]"
        >
          Ver mi muestra gratis →
        </button>
      </form>
    </div>
  );
}

export default function ContactStep(props: ContactStepProps) {
  const { market } = useMarket();
  return localizeTree(ContactStepContent(props), market);
}
