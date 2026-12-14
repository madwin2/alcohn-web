'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import ActionButton from './ActionButton';
import { useMarket } from '@/contexts/MarketContext';
import { formatMarketMoney } from '@/lib/markets/money';
import { convertPublicArsToMarketPrice } from '@/lib/markets/pricing';
import AutoImageCarousel from './AutoImageCarousel';
import GoogleReviewsBadge from './GoogleReviewsBadge';
import { prefersReducedMotion } from '@/lib/motion';

gsap.registerPlugin(useGSAP);

interface HeroProps {
  title: string;
  /** Título corto solo para celular (el largo ocupaba media pantalla). */
  mobileTitle?: string;
  subtitle: string;
  priceFrom?: number;
  primaryCta?: {
    text: string;
    mobileText?: string;
    href: string;
  };
  secondaryCta?: {
    text: string;
    mobileText?: string;
    href: string;
  };
  /** Celular: un botón principal y un link chico, en lugar de dos botones del mismo peso. */
  mobileCta?: {
    primary: { text: string; href: string };
    secondary?: { text: string; href: string };
  };
}

export default function Hero({
  title,
  mobileTitle,
  subtitle,
  priceFrom,
  primaryCta,
  secondaryCta,
  mobileCta,
}: HeroProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const { market } = useMarket();
  const [guidesOn, setGuidesOn] = useState(false);
  // La invitación a scrollear se va apenas la persona empieza a bajar.
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 40);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  // Lleva justo debajo del hero, descontando la barra fija de arriba.
  const scrollPastHero = () => {
    const section = sectionRef.current;
    if (!section) return;
    const header = document.querySelector('header');
    const headerH = header ? header.getBoundingClientRect().bottom : 0;
    const top = section.getBoundingClientRect().bottom + window.scrollY - Math.max(0, headerH);
    window.scrollTo({ top, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };

  // Guías de la retícula: tecla G (o ?grid en la URL), igual que en Proceso.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('grid')) setGuidesOn(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'g' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      setGuidesOn((on) => !on);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useGSAP(
    () => {
      if (prefersReducedMotion()) return;

      const targets = sectionRef.current?.querySelectorAll('[data-hero-reveal]');
      if (!targets?.length) return;

      // Solo un desplazamiento corto: el texto y los botones quedan visibles desde el HTML.
      // Con opacidad 0 hasta hidratar, en 4G flojo se veía varios segundos solo la foto.
      gsap.from(targets, {
        y: 16,
        duration: 0.7,
        stagger: 0.08,
        ease: 'power3.out',
      });

      const bgImage = sectionRef.current?.querySelector('.hero-bg-image');
      if (bgImage) {
        gsap.fromTo(
          bgImage,
          { scale: 1.08 },
          { scale: 1, duration: 2.4, ease: 'power2.out', delay: 0.05 }
        );
      }
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      className="min-h-[70svh] md:min-h-[calc(100svh-4.5rem)] md:h-[calc(100vh-7rem)] py-8 md:py-0 flex items-center justify-center md:items-stretch relative text-white overflow-hidden"
      data-snap-section
    >
      <div className="absolute inset-0 z-0">
        <AutoImageCarousel
          images={[
            {
              id: 1,
              src: '/images/hero/sello-bronce-hero-taller-alcohn.webp',
              alt: 'Taller artesanal con sello de bronce personalizado Alcohn',
            },
          ]}
          priority
          imageClassName="hero-bg-image"
          sizes="100vw"
        />
      </div>

      <div className="absolute inset-0 z-10 bg-[linear-gradient(180deg,rgba(17,16,14,0.78)_0%,rgba(17,16,14,0.66)_55%,rgba(17,16,14,0.5)_100%)] md:bg-[linear-gradient(180deg,rgba(17,16,14,0.62)_0%,rgba(17,16,14,0.38)_28%,rgba(17,16,14,0.5)_55%,rgba(17,16,14,0.86)_100%)]" />
      <div className="hero-bottom-bridge md:hidden" aria-hidden="true">
        <div className="hero-bottom-bridge__paper" />
        <div className="hero-bottom-bridge__grid" />
      </div>

      {/*
        Retícula (desktop): 12 columnas a todo el ancho, margen 20 px (el mismo borde que el logo
        y el botón del header, y el de toda la home), medianil 24. La pantalla se encuadra en sus
        cuatro esquinas: arriba a la izquierda las reseñas, arriba a la derecha la propuesta y el
        precio; abajo a la izquierda el título con las dos acciones debajo (cols 1–9) y abajo a la
        derecha queda el botón de WhatsApp de toda la web. El centro es la foto.
        Celular: una columna en orden de lectura (título → texto → precio → acción → reseñas).
      */}
      {guidesOn && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 grid grid-cols-4 gap-x-4 px-5 md:grid-cols-12 md:gap-x-6"
        >
          {Array.from({ length: 12 }, (_, i) => (
            <div
              key={i}
              className={`relative border-x border-[rgba(214,120,60,0.55)] bg-[rgba(214,120,60,0.08)] ${i >= 4 ? 'max-md:hidden' : ''}`}
            >
              <span className="absolute left-1 top-2 font-mono text-[10px] text-[rgba(255,190,150,0.9)]">
                {i + 1}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="relative z-20 flex w-full flex-col px-5 md:grid md:h-full md:grid-cols-12 md:grid-rows-[auto_1fr_auto] md:gap-x-6 md:pb-14 md:pt-6">
        {/* Abajo a la izquierda: título y, debajo, las dos acciones. */}
        <div className="md:col-span-9 md:row-start-3">
          <h1
            data-hero-reveal
            className="font-abacaxi mb-4 max-w-[22ch] text-balance text-[1.95rem] font-semibold leading-[1.06] tracking-tight text-white drop-shadow-[0_12px_30px_rgba(0,0,0,0.55)] sm:text-5xl md:mb-8 md:max-w-none md:text-[clamp(3rem,4.4vw,5.5rem)] md:leading-[1]"
          >
            {mobileTitle ? (
              <>
                <span className="md:hidden">{mobileTitle}</span>
                <span className="hidden md:inline">{title}</span>
              </>
            ) : (
              title
            )}
          </h1>
          {primaryCta && (
            <div
              data-hero-reveal
              className={`hero-cta-row flex flex-row flex-nowrap gap-2 sm:gap-3 md:gap-6 ${mobileCta ? 'max-md:hidden' : ''}`}
            >
              <ActionButton
                href={primaryCta.href}
                variant="secondary"
                className="hero-cta hero-cta--solid min-w-0 flex-1 sm:w-auto sm:flex-none md:px-8 border-white bg-white text-neutral-900 hover:bg-[var(--alcohn-paper)] hover:border-[var(--alcohn-bronze)]"
              >
                <span className="md:hidden">{primaryCta.mobileText ?? primaryCta.text}</span>
                <span className="hidden md:inline">{primaryCta.text}</span>
              </ActionButton>
              {secondaryCta && (
                <ActionButton
                  href={secondaryCta.href}
                  variant="primary"
                  className="hero-cta hero-cta--frosted min-w-0 flex-1 sm:w-auto sm:flex-none md:px-8 md:bg-[var(--alcohn-ink)] md:border-[var(--alcohn-ink)]"
                >
                  <span className="md:hidden">{secondaryCta.mobileText ?? secondaryCta.text}</span>
                  <span className="hidden md:inline">{secondaryCta.text}</span>
                </ActionButton>
              )}
            </div>
          )}
        </div>

        {/* Arriba a la derecha: qué podés hacer y cuánto sale. */}
        <div className="md:col-span-5 md:col-start-8 md:row-start-1 md:text-right">
          <p
            data-hero-reveal
            className="font-abacaxi mb-6 max-w-2xl text-pretty text-[15px] font-normal not-italic leading-relaxed text-white/95 sm:text-lg md:mb-2 md:ml-auto md:text-lg md:font-thin md:italic md:text-white/90"
          >
            <span className="md:hidden">Subí tu logo y mirá tu sello antes de pagar.</span>
            <span className="hidden md:inline">{subtitle}</span>
          </p>
          {priceFrom != null && (
            <div
              data-hero-reveal
              className="mb-6 text-[13px] font-semibold uppercase tracking-wide text-white/90 md:mb-0 md:text-[13px]"
            >
              Desde {formatMarketMoney(convertPublicArsToMarketPrice(priceFrom, market), market)} ·
              <span className="md:hidden"> listo en 72 hs</span>
              <span className="hidden md:inline"> fabricación en 72hs hábiles · garantía de por vida</span>
            </div>
          )}
        </div>

        {/* Celular: un botón principal y un link chico. */}
        {mobileCta && (
          <div data-hero-reveal className="flex flex-col items-start gap-3 md:hidden">
            <ActionButton
              href={mobileCta.primary.href}
              variant="secondary"
              className="hero-cta hero-cta--solid w-full border-white bg-white text-neutral-900"
            >
              {mobileCta.primary.text}
            </ActionButton>
            {mobileCta.secondary && (
              <a
                href={mobileCta.secondary.href}
                className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-white underline decoration-[var(--alcohn-bronze)] underline-offset-4"
              >
                {mobileCta.secondary.text} →
              </a>
            )}
          </div>
        )}

        {/* Arriba a la izquierda: las reseñas (en celular, al final). */}
        <div data-hero-reveal className="mt-2 md:col-span-4 md:col-start-1 md:row-start-1 md:mt-0 md:self-start">
          <GoogleReviewsBadge tone="dark" />
        </div>

        {/* Celular: invitación a seguir bajando, al final de la columna (debajo queda el fundido a papel). */}
        <button
          type="button"
          onClick={scrollPastHero}
          data-hidden={scrolled ? 'true' : 'false'}
          className="hero-scroll-cue hero-scroll-cue--mobile md:hidden"
        >
          Deslizá
          <span className="scroll-cue-pill__chevrons" aria-hidden="true">
            <span />
            <span />
          </span>
        </button>
      </div>

      {/* Desktop: abajo al centro, entre el título (izquierda) y WhatsApp (derecha). */}
      <button
        type="button"
        onClick={scrollPastHero}
        data-hidden={scrolled ? 'true' : 'false'}
        className="scroll-cue-pill hero-scroll-cue hero-scroll-cue--desktop max-md:hidden"
      >
        <span className="scroll-cue-pill__mouse" aria-hidden="true" />
        Scrolleá<span className="hidden xl:inline"> para ver más</span>
        <span className="scroll-cue-pill__chevrons" aria-hidden="true">
          <span />
          <span />
        </span>
      </button>
    </section>
  );
}
