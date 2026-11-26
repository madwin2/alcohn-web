import { notFound } from 'next/navigation';
import DemoMedida from './DemoMedida';

export const metadata = { title: 'Prueba: medida en un producto', robots: { index: false, follow: false } };

/** Página de prueba interna. Solo existe en desarrollo: en producción responde 404. */
export default function Page() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <DemoMedida />;
}
