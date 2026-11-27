import type { Metadata } from 'next';
import { Suspense } from 'react';
import { IBM_Plex_Mono, Inter } from 'next/font/google';
import './globals.css';
import ConditionalHeader from '@/components/ConditionalHeader';
import ConditionalFooter from '@/components/ConditionalFooter';
import ConditionalWhatsapp from '@/components/ConditionalWhatsapp';
import CookieConsentBanner from '@/components/CookieConsentBanner';
import AnalyticsProvider from '@/components/AnalyticsProvider';
import GoogleTagManager from '@/components/GoogleTagManager';
import MetaPixel from '@/components/MetaPixel';
import { CartProvider } from '@/contexts/CartContext';
import CartDrawer from '@/components/cart/CartDrawer';
import { MarketProvider } from '@/contexts/MarketContext';
import {
  DEFAULT_OG_IMAGE,
  SITE_DEFAULT_DESCRIPTION,
  SITE_DEFAULT_TITLE,
  SITE_NAME,
  buildGlobalSchemaGraph,
  SITE_URL,
} from '@/lib/seo';
import { TEST_MODE_INIT_SCRIPT } from '@/lib/testMode';
import TestModeBanner from '@/components/TestModeBanner';

const inter = Inter({ subsets: ['latin'], variable: '--font-body' });
const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID?.trim();
const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();

const META_PIXEL_BASE_SCRIPT = META_PIXEL_ID
  ? `if(!window.__alcohnPrueba){!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');try{var c=document.cookie.match(/(?:^|; )alcohn_cookie_consent_v2=([^;]+)/);if(c&&JSON.parse(decodeURIComponent(c[1])).marketing===false)fbq('consent','revoke');}catch(e){}fbq('init','${META_PIXEL_ID}');}`
  : null;

const GTM_CONSENT_DEFAULTS_SCRIPT = `
window.dataLayer=window.dataLayer||[];
function gtag(){dataLayer.push(arguments);}
window.gtag=gtag;
gtag('consent','default',{
  'analytics_storage':'denied',
  'ad_storage':'denied',
  'ad_user_data':'denied',
  'ad_personalization':'denied',
  'wait_for_update':2000
});
`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_DEFAULT_TITLE,
  description: SITE_DEFAULT_DESCRIPTION,
  openGraph: {
    type: 'website',
    locale: 'es_AR',
    url: '/',
    siteName: SITE_NAME,
    title: SITE_DEFAULT_TITLE,
    description: SITE_DEFAULT_DESCRIPTION,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: 'Sellos de bronce Alcohn',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_DEFAULT_TITLE,
    description: SITE_DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <head>
        <meta
          name="facebook-domain-verification"
          content="nm2dt01nlz693pflegun6lmmz5ewvk"
        />
        {/* Primero de todo: `?prueba=1` apaga el pixel y GTM (ver lib/testMode). */}
        <script dangerouslySetInnerHTML={{ __html: TEST_MODE_INIT_SCRIPT }} />
        {GTM_ID ? (
          <script dangerouslySetInnerHTML={{ __html: GTM_CONSENT_DEFAULTS_SCRIPT }} />
        ) : null}
        {META_PIXEL_BASE_SCRIPT ? (
          <>
            <script dangerouslySetInnerHTML={{ __html: META_PIXEL_BASE_SCRIPT }} />
            {/* Como HTML crudo: si React ve el <img>, lo precarga en el head y Meta
                recibe un PageView extra en cada carga, aun con cookies rechazadas. */}
            <noscript
              dangerouslySetInnerHTML={{
                __html: `<img height="1" width="1" style="display:none" alt="" src="https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1" />`,
              }}
            />
          </>
        ) : null}
      </head>
      <body className={`${inter.className} ${inter.variable} ${ibmPlexMono.variable}`}>
        {GTM_ID ? (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
              height="0"
              width="0"
              style={{ display: 'none', visibility: 'hidden' }}
              title="Google Tag Manager"
            />
          </noscript>
        ) : null}
        <GoogleTagManager />
        <Suspense fallback={null}>
          <MetaPixel />
        </Suspense>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(buildGlobalSchemaGraph()) }}
        />
        <MarketProvider>
          <CartProvider>
            <Suspense fallback={null}>
              <AnalyticsProvider />
            </Suspense>
            <ConditionalHeader />
            <main className="w-full max-w-full">{children}</main>
            <ConditionalFooter />
            <ConditionalWhatsapp />
            <CookieConsentBanner />
            <CartDrawer />
            <TestModeBanner />
          </CartProvider>
        </MarketProvider>
      </body>
    </html>
  );
}

