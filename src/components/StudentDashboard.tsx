'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CalendarDays, CheckCircle2, Hash, Percent, Plus, UserCheck, XCircle } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './ToastProvider';
import AppHeader from './AppHeader';
import { attendancePct, formatDatePt, formatRoll, isCritical, rpcErrorMessage } from '@/lib/utils';
import type { Profile, StudentTurma } from '@/lib/types';

const BADGE_COLORS = {
  P: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  F: 'bg-rose-100 text-rose-800 border-rose-200',
  J: 'bg-amber-100 text-amber-800 border-amber-200',
} as const;
const STATUS_LABEL = { P: 'Presente', F: 'Falta', J: 'Justif.' } as const;

export default function StudentDashboard({ profile }: { profile: Profile }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const showToast = useToast();

  const [turmas, setTurmas] = useState<StudentTurma[]>([]);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('student_overview');
    if (error) {
      showToast('Não foi possível carregar as suas turmas.', 'error');
      return;
    }
    setTurmas((data ?? []) as StudentTurma[]);
  }, [supabase, showToast]);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace('/');
    router.refresh();
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    setJoining(true);
    const { data, error } = await supabase.rpc('join_turma', { p_code: clean });
    setJoining(false);

    if (error) {
      showToast(
        error.message.includes('CODIGO_INVALIDO') ? `Código "${clean}" inválido ou inexistente.` : rpcErrorMessage(error.message),
        'error'
      );
      return;
    }
    setCode('');
    if (data.ja_inscrito) {
      showToast(`Já está inscrito na ${data.grade} (${data.turma_name}).`, 'info');
      return;
    }
    await load();
    showToast(`Inscrição confirmada! Ficou com o Nº ${formatRoll(data.roll)} na pauta alfabética.`);
  }

  // Resumo global
  const totals = useMemo(() => {
    let p = 0, f = 0, j = 0;
    turmas.forEach((t) =>
      t.sessions.forEach((s) => {
        if (s.estado === 'P') p++;
        else if (s.estado === 'F') f++;
        else j++;
      })
    );
    return { p, f, j, total: p + f + j, rate: attendancePct(p, f, j) };
  }, [turmas]);

  const matriculaLabel = `Processo: ${profile.matricula ?? '—'}`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppHeader variant="student" name={profile.name} subtitle={matriculaLabel} onLogout={handleLogout} />

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 flex-1">
        {/* Boas-vindas + entrar em nova turma */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              <Hash className="w-3.5 h-3.5 text-brand-600" />
              <span>{matriculaLabel}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Olá, <span className="text-brand-600">{profile.name.split(' ')[0]}</span>!
            </h1>
            <p className="text-sm text-slate-500">
              Acompanhe aqui o seu número na pauta, presenças e faltas em cada disciplina da sua classe.
            </p>
          </div>

          <form
            onSubmit={handleJoin}
            className="bg-indigo-50/60 p-4 rounded-2xl border border-indigo-100 w-full lg:w-auto lg:min-w-[370px]"
          >
            <label className="block text-xs font-extrabold text-brand-900 mb-1.5">Entrar numa Nova Turma / Disciplina</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Código (Ex: 8B-1370)"
                className="flex-1 px-3.5 py-2.5 bg-white border border-indigo-200 rounded-xl text-sm font-mono font-bold uppercase focus:outline-none focus:ring-2 focus:ring-brand-600"
              />
              <button
                type="submit"
                disabled={joining}
                className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-sm transition whitespace-nowrap flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {joining ? 'A entrar…' : 'Aceder'}
              </button>
            </div>
          </form>
        </div>

        {/* Resumo */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Total de Aulas', value: totals.total, color: 'text-slate-900', lc: 'text-slate-400', ic: 'bg-slate-100 text-slate-600', Icon: CalendarDays },
            { label: 'Presenças', value: totals.p, color: 'text-emerald-600', lc: 'text-emerald-600', ic: 'bg-emerald-50 text-emerald-600', Icon: CheckCircle2 },
            { label: 'Faltas', value: totals.f, color: 'text-rose-600', lc: 'text-rose-600', ic: 'bg-rose-50 text-rose-600', Icon: XCircle },
            { label: 'Assiduidade', value: `${totals.rate}%`, color: 'text-brand-600', lc: 'text-brand-600', ic: 'bg-indigo-50 text-brand-600', Icon: Percent },
          ].map(({ label, value, color, lc, ic, Icon }) => (
            <div key={label} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className={`text-xs font-bold uppercase ${lc}`}>{label}</span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${ic}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className={`text-2xl font-extrabold ${color}`}>{value}</p>
            </div>
          ))}
        </div>

        {/* Turmas */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-slate-900">As Minhas Turmas e Disciplinas</h2>
            <span className="text-xs font-bold bg-indigo-50 text-brand-700 px-3 py-1 rounded-full">
              {turmas.length} Turma(s)
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {loading ? (
              <div className="col-span-full bg-white rounded-3xl border border-slate-200 p-12 text-center text-xs text-slate-500">
                A carregar…
              </div>
            ) : turmas.length === 0 ? (
              <div className="col-span-full bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-2">
                <p className="text-base font-bold text-slate-800">Ainda não acedeu a nenhuma turma.</p>
                <p className="text-xs text-slate-500">Peça o código da turma ao seu professor e insira no campo acima.</p>
              </div>
            ) : (
              turmas.map((t) => {
                let p = 0, f = 0, j = 0;
                t.sessions.forEach((s) => {
                  if (s.estado === 'P') p++;
                  else if (s.estado === 'F') f++;
                  else j++;
                });
                const pct = attendancePct(p, f, j);
                const critical = isCritical(pct);
                const barColor = critical ? 'bg-rose-500' : pct < 85 ? 'bg-amber-500' : 'bg-emerald-500';
                const textColor = critical ? 'text-rose-600' : pct < 85 ? 'text-amber-600' : 'text-emerald-600';

                return (
                  <div
                    key={t.id}
                    className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col justify-between space-y-5 fade-in"
                  >
                    <div className="space-y-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-md bg-brand-600 text-white">
                            {t.grade} • {t.turma_name}
                          </span>
                          <span className="text-[11px] font-mono font-extrabold text-brand-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-100">
                            Seu Nº Pauta: {t.roll ? formatRoll(t.roll) : '—'}
                          </span>
                        </div>
                        <h3 className="text-lg font-extrabold text-slate-900 mt-2">{t.subject}</h3>
                        <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                          {t.teacher_name} • {t.shift || 'Turno Regular'}
                        </p>
                      </div>

                      <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-600">Frequência na Disciplina</span>
                          <span className={`text-base font-extrabold ${textColor}`}>{pct}%</span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                          <div className={`h-full ${barColor} transition-all duration-500`} style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                          <span>Presenças: <strong className="text-emerald-600">{p}</strong></span>
                          <span>Justificadas: <strong className="text-amber-600">{j}</strong></span>
                          <span>Faltas: <strong className="text-rose-600">{f}</strong></span>
                        </div>
                      </div>

                      {critical && (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>Atenção: Ultrapassou o limite de 25% de faltas nesta disciplina!</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                        Registo Diário de Presenças e Faltas
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {t.sessions.length > 0 ? (
                          t.sessions.map((s) => (
                            <span
                              key={s.data}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${BADGE_COLORS[s.estado]}`}
                            >
                              {formatDatePt(s.data).slice(0, 5)}: <strong>{STATUS_LABEL[s.estado]}</strong>
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400 italic">Nenhuma aula registada até ao momento.</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
