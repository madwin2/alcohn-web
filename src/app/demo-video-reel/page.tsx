import { notFound } from 'next/navigation';
import DemoVideoReel from './DemoVideoReel';

export const metadata = { title: 'Prueba: video 9:16 del sello', robots: { index: false, follow: false } };

/** Página de prueba interna. Solo existe en desarrollo: en producción responde 404. */
export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <DemoVideoReel />;
}
