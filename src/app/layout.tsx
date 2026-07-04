import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Registro de Lotes — Nueva Farmacia Badra',
  description: 'Registro de lotes de producción de fórmulas magistrales (PILL.AR)',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
