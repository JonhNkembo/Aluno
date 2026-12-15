'use client';

import { Clock } from 'lucide-react';
import { useIdleLogout } from '@/lib/hooks';

/** Termina a sessão após inatividade (aviso de 60 s antes). */
export default function SessionGuard({ onTimeout }: { onTimeout: () => void }) {
  const { secondsLeft, stay } = useIdleLogout(onTimeout);
  if (secondsLeft === null) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl fade-in text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
          <Clock className="w-6 h-6" />
        </div>
        <h3 className="text-lg font-extrabold text-slate-900">Ainda está aí?</h3>
        <p className="text-sm text-slate-600">
          Por segurança, a sessão termina por inatividade em{' '}
          <strong className="text-rose-600">{secondsLeft}s</strong>.
        </p>
        <button
          autoFocus
          onClick={stay}
          className="w-full py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold rounded-xl transition"
        >
          Continuar sessão
        </button>
      </div>
    </div>
  );
}
