'use client';

import { GraduationCap, LogOut } from 'lucide-react';
import { getInitials } from '@/lib/utils';

interface Props {
  variant: 'teacher' | 'student';
  name: string;
  subtitle: string;
  live?: boolean;
  onLogout: () => void;
}

export default function AppHeader({ variant, name, subtitle, live, onLogout }: Props) {
  const isTeacher = variant === 'teacher';
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 print:hidden">
      <div className={`${isTeacher ? 'max-w-7xl' : 'max-w-6xl'} mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between`}>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-sm">
            <GraduationCap className="w-5 h-5" />
          </div>
          <span className="text-xl font-extrabold tracking-tight text-slate-900">
            Falta<span className="text-brand-600">Aluno</span>
          </span>
          <span
            className={`hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold border ${
              isTeacher ? 'bg-indigo-50 text-brand-700 border-indigo-100' : 'bg-emerald-50 text-emerald-700 border-emerald-100'
            }`}
          >
            {isTeacher ? 'Área Docente • 1º Ciclo' : 'Portal do Estudante'}
          </span>
          <span
            title={live ? 'Atualizações em tempo real ativas' : 'A ligar ao tempo real…'}
            className={`hidden md:inline-flex items-center gap-1.5 text-[11px] font-bold px-2 py-0.5 rounded-full ${
              live ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${live ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
            {live ? 'Ao vivo' : 'Offline'}
          </span>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <div className="text-right hidden sm:block">
            <p className="text-sm font-bold text-slate-800">{name}</p>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
          <div
            className={`w-9 h-9 rounded-full font-bold flex items-center justify-center text-sm ${
              isTeacher ? 'bg-brand-100 text-brand-700' : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {getInitials(name)}
          </div>
          <button
            onClick={onLogout}
            className="px-3 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 transition flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>
    </header>
  );
}
