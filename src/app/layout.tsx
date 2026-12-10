import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ToastProvider';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  weight: ['300', '400', '500', '600', '700', '800'],
});

export const metadata: Metadata = {
  title: 'FaltaAluno — Gestão Escolar (7ª, 8ª e 9ª Classe)',
  description: 'Controlo de assiduidade por classe e turma, com pauta em ordem alfabética.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-AO">
      <body className={`${inter.variable} font-sans text-slate-800 antialiased min-h-screen flex flex-col`}>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
