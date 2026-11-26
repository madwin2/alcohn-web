'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import PanelSheet from '@/components/sellos/PanelSheet';
import { peekCheckoutPrefill } from '@/lib/checkoutPrefill';
import type { MuestraContact } from '@/components/sellos/productBuyHooks';

type Errors = Partial<Record<keyof MuestraContact, string>>;

const inputClass =
  'mt-1.5 h-12 w-full border bg-white px-3.5 text-[15px] text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none';

function validate(c: MuestraContact): Errors {
  const errors: Errors = {};
  if (!c.nombre.trim()) errors.nombre = 'Escribí tu nombre.';
  const tel = c.telefono.replace(/[\s\-()]/g, '');
  if (!tel) errors.telefono = 'Escribí tu teléfono.';
  else if (tel.length < 10 || !/^\+?[0-9]+$/.test(tel)) errors.telefono = 'Revisá el número (con código de área).';
  if (!c.email.trim()) errors.email = 'Escribí tu mail.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())) errors.email = 'Revisá el mail.';
  return errors;
}

/**
 * Cartel que aparece al subir el logo en la ficha: con nombre, teléfono y mail arranca la muestra
 * gratis, que después se ve como primera foto de la galería.
 */
export default function MuestraContactSheet({
  open,
  onClose,
  onSubmit,
  logoPreview,
  materialLabel,
  uploadFailed = false,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (contact: MuestraContact) => void;
  logoPreview: string;
  materialLabel: string;
  /** El logo no se pudo subir: la muestra la armamos a mano con sus datos. */
  uploadFailed?: boolean;
}) {
  const id = useId();
  const [form, setForm] = useState<MuestraContact>({ nombre: '', telefono: '', email: '' });
  const [errors, setErrors] = useState<Errors>({});

  // Si ya dejó sus datos antes (wizard, otra ficha o checkout), vienen completos.
  useEffect(() => {
    if (!open) return;
    const prev = peekCheckoutPrefill();
    if (prev) {
      setForm((f) => ({
        nombre: f.nombre || prev.nombre,
        telefono: f.telefono || prev.whatsapp,
        email: f.email || prev.email,
      }));
    }
    setErrors({});
  }, [open]);

  const set = (key: keyof MuestraContact) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    if (errors[key]) setErrors((er) => ({ ...er, [key]: undefined }));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = validate(form);
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    onSubmit({ nombre: form.nombre.trim(), telefono: form.telefono.trim(), email: form.email.trim() });
  };

  const field = (key: keyof MuestraContact, label: string, props: Record<string, string>) => (
    <div>
      <label htmlFor={`${id}-${key}`} className="text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-600">
        {label}
      </label>
      <input
        id={`${id}-${key}`}
        value={form[key]}
        onChange={set(key)}
        aria-invalid={Boolean(errors[key])}
        aria-describedby={errors[key] ? `${id}-${key}-error` : undefined}
        className={`${inputClass} ${errors[key] ? 'border-red-600' : 'border-neutral-300'}`}
        {...props}
      />
      {errors[key] && (
        <p id={`${id}-${key}-error`} className="mt-1 text-[12.5px] text-red-700">
          {errors[key]}
        </p>
      )}
    </div>
  );

  return (
    <PanelSheet open={open} title="Tu muestra gratis" onClose={onClose} layer="top">
      <div className="mx-auto max-w-md">
        <div className="flex items-center gap-4">
          {logoPreview ? (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden border border-neutral-200 bg-white p-1.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={logoPreview} alt="Tu logo" className="max-h-full max-w-full object-contain" />
            </div>
          ) : null}
          {uploadFailed ? (
            <p className="text-[15px] leading-snug text-neutral-800">
              <strong className="font-semibold text-neutral-950">No pudimos subir tu logo desde acá.</strong>{' '}
              Dejanos tus datos y te escribimos por WhatsApp para armar tu muestra gratis en {materialLabel}.
            </p>
          ) : (
            <p className="text-[15px] leading-snug text-neutral-800">
              <strong className="font-semibold text-neutral-950">Para ver la muestra gratis, dejanos estos datos.</strong>{' '}
              En unos segundos ves cómo queda tu logo grabado en {materialLabel}.
            </p>
          )}
        </div>

        <form onSubmit={submit} noValidate className="mt-7 space-y-4">
          {field('nombre', 'Nombre completo', { autoComplete: 'name', placeholder: 'Ej. Juana Pérez' })}
          {field('telefono', 'Número de teléfono', {
            type: 'tel',
            inputMode: 'tel',
            autoComplete: 'tel',
            placeholder: 'Ej. 11 2345 6789',
          })}
          {field('email', 'Mail', { type: 'email', inputMode: 'email', autoComplete: 'email', placeholder: 'tu@mail.com' })}

          <button
            type="submit"
            className="mt-2 flex h-14 w-full items-center justify-center gap-2.5 bg-neutral-950 text-[12.5px] font-semibold uppercase tracking-[0.1em] text-white hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 focus-visible:ring-offset-2"
          >
            {uploadFailed ? 'Enviar mis datos' : 'Ver mi muestra gratis'}
            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.7}>
              <path d="M4 10h12M11 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <p className="text-center text-[12px] leading-snug text-neutral-500">
            Sin compromiso de compra. Te escribimos solo por tu sello.
          </p>
        </form>
      </div>
    </PanelSheet>
  );
}
