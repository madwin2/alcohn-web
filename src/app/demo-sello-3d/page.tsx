import { notFound } from 'next/navigation';
import DemoSello3D from './DemoSello3D';

export const metadata = { title: 'Prueba: sello 3D', robots: { index: false, follow: false } };

/** Página de prueba interna. Solo existe en desarrollo: en producción responde 404. */
export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <DemoSello3D />;
}
