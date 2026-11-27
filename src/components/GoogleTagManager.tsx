'use client';

import { useEffect } from 'react';
import { getConsentState } from '@/lib/analytics/cookies';
import { getGtmId, loadGtmContainer, updateGtmConsent } from '@/lib/analytics/gtm';
import { captureMetaClickId } from '@/lib/analytics/metaClickId';
import { grantMetaPixelConsent } from '@/lib/analytics/metaPixel';

export default function GoogleTagManager() {
  useEffect(() => {
    // Clic del anuncio de Meta → cookie `_fbc`, para mandarlo con la compra desde el servidor.
    captureMetaClickId();

    const gtmId = getGtmId();
    if (!gtmId) return;

    // Opt-out: sin elección se mide completo. Si rechazó, GTM igual se carga con el
    // consentimiento en "denied" (modo avanzado: Google solo recibe señales sin cookies).
    const consent = getConsentState();
    const analytics = consent ? consent.analytics : true;
    const marketing = consent ? consent.marketing : true;

    updateGtmConsent(analytics, marketing);
    loadGtmContainer(analytics, marketing);
    if (marketing) {
      grantMetaPixelConsent();
    }
  }, []);

  return null;
}
