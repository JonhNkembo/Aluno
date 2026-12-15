'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle, CalendarDays, CheckCircle2, ChevronDown, Hash, Percent, Plus, RefreshCw, UserCheck, XCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './ToastProvider';
import { useRealtimeRefresh } from '@/lib/hooks';
import AppHeader from './AppHeader';
import SessionGuard from './SessionGuard';
import {
  STATUS_LABEL, attendancePct, formatDatePt, formatRoll, isCritical, joinErrorMessage, pctColor, rpcErrorMessage, weekdayPt,
} from '@/lib/utils';
import type { Estado, Profile, StudentTurma } from '@/lib/types';

const BADGE = {
  P: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  F: 'bg-rose-100 text-rose-800 border-rose-200',
  J: 'bg-amber-100 text-amber-800 border-amber-200',
} as const;
const DOT = { P: 'bg-emerald-500', F: 'bg-rose-500', J: 'bg-amber-500' } as const;
const REALTIME_TABLES = ['presencas', 'matriculas', 'turmas'] as const;

function count(sessions: { estado: Estado }[]) {
  let p = 0, f = 0, j = 0;
  sessions.forEach((s) => (s.estado === 'P' ? p++ : s.estado === 'F' ? f++ : j++));
  return { p, f, j };
}

export default function StudentDashboard({ profile }: { profile: Profile }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const showToast = useToast();

  const [turmas, setTurmas] = useState<StudentTurma[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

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

  const live = useRealtimeRefresh(supabase, `aluno-${profile.id}`, REALTIME_TABLES, load);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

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
      showToast(rpcErrorMessage(error.message), 'error');
      return;
    }
    if (data?.erro) {
      showToast(joinErrorMessage(data.erro, clean), 'error');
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

  const totals = useMemo(() => {
    const all = turmas.flatMap((t) => t.sessions);
    const c = count(all);
    return { ...c, total: all.length, rate: attendancePct(c.p, c.f, c.j) };
  }, [turmas]);

  const matriculaLabel = `Processo: ${profile.matricula ?? '—'}`;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppHeader variant="student" name={profile.name} subtitle={matriculaLabel} live={live} onLogout={handleLogout} />
      <SessionGuard onTimeout={handleLogout} />

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 flex-1">
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              <Hash className="w-3.5 h-3.5 text-brand-600" />
              <span>{matriculaLabel}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              Olá, <span className="text-brand-600">{profile.name.split(' ')[0]}</span>!
            </h1>
            <p className="text-sm text-slate-500">Acompanhe aqui o seu número na pauta, presenças e faltas em cada disciplina.</p>
          </div>

          <form onSubmit={handleJoin} className="bg-indigo-50/60 p-4 rounded-2xl border border-indigo-100 w-full lg:w-auto lg:min-w-[370px]">
            <label className="block text-xs font-extrabold text-brand-900 mb-1.5">Entrar numa Nova Turma / Disciplina</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                maxLength={20}
                autoComplete="off"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Código (Ex: 8B-K3M9QX)"
                className="flex-1 px-3.5 py-2.5 bg-white border border-indigo-200 rounded-xl text-sm font-mono font-bold uppercase focus:outline-none focus:ring-2 focus:ring-brand-600"
              />
              <button type="submit" disabled={joining} className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-sm transition whitespace-nowrap flex items-center gap-1.5">
                <Plus className="w-4 h-4" />
                {joining ? 'A entrar…' : 'Aceder'}
              </button>
            </div>
          </form>
        </div>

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
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${ic}`}><Icon className="w-4 h-4" /></div>
              </div>
              <p className={`text-2xl font-extrabold ${color}`}>{value}</p>
            </div>
          ))}
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-slate-900">As Minhas Turmas e Disciplinas</h2>
            <div className="flex items-center gap-2">
              <button onClick={refresh} disabled={refreshing} aria-label="Atualizar" title="Atualizar" className="w-8 h-8 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-indigo-50 flex items-center justify-center">
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
              <span className="text-xs font-bold bg-indigo-50 text-brand-700 px-3 py-1 rounded-full">{turmas.length} Turma(s)</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {loading ? (
              [0, 1].map((i) => <div key={i} className="h-72 rounded-3xl bg-slate-200/70 animate-pulse" />)
            ) : turmas.length === 0 ? (
              <div className="col-span-full bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-2">
                <p className="text-base font-bold text-slate-800">Ainda não acedeu a nenhuma turma.</p>
                <p className="text-xs text-slate-500">Peça o código da turma ao seu professor e insira no campo acima.</p>
              </div>
            ) : (
              turmas.map((t) => {
                const { p, f, j } = count(t.sessions);
                const total = p + f + j;
                const pct = attendancePct(p, f, j);
                const critical = isCritical(pct);
                const textColor = critical ? 'text-rose-600' : pct < 85 ? 'text-amber-600' : 'text-emerald-600';
                const margin = Math.floor(total * 0.25) - f;
                const isOpen = !!expanded[t.id];
                const ordered = [...t.sessions].reverse(); // antigas → recentes
                const list = isOpen ? t.sessions : t.sessions.slice(0, 6);

                return (
                  <div key={t.id} className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col justify-between space-y-5 fade-in">
                    <div className="space-y-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-md bg-brand-600 text-white">{t.grade} • {t.turma_name}</span>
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
                          <div className={`h-full ${pctColor(pct)} transition-all duration-500`} style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                          <span>Presenças: <strong className="text-emerald-600">{p}</strong></span>
                          <span>Justificadas: <strong className="text-amber-600">{j}</strong></span>
                          <span>Faltas: <strong className="text-rose-600">{f}</strong></span>
                        </div>
                      </div>

                      {critical ? (
                        <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>Atenção: ultrapassou o limite de 25% de faltas nesta disciplina!</span>
                        </div>
                      ) : total > 0 ? (
                        <p className="text-[11px] text-slate-500">
                          {margin > 0
                            ? <>Margem: pode ainda ter cerca de <strong className="text-slate-700">{margin}</strong> falta(s) injustificada(s) sem ultrapassar 25% (com base nas {total} aulas registadas).</>
                            : <>Cuidado: está no limite de faltas permitido com base nas {total} aulas registadas.</>}
                        </p>
                      ) : null}
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-3">
                      {ordered.length > 0 && (
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Linha do tempo</p>
                          <div className="flex flex-wrap gap-1">
                            {ordered.map((s) => (
                              <span
                                key={s.data}
                                title={`${weekdayPt(s.data)}, ${formatDatePt(s.data)} — ${STATUS_LABEL[s.estado]}`}
                                className={`w-3.5 h-3.5 rounded-[4px] ${DOT[s.estado]}`}
                              />
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">Registo Diário de Presenças e Faltas</p>
                        <div className="flex flex-wrap gap-1.5">
                          {t.sessions.length > 0 ? (
                            list.map((s) => (
                              <span key={s.data} className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${BADGE[s.estado]}`}>
                                {formatDatePt(s.data).slice(0, 5)}: <strong>{STATUS_LABEL[s.estado]}</strong>
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400 italic">Nenhuma aula registada até ao momento.</span>
                          )}
                        </div>
                        {t.sessions.length > 6 && (
                          <button
                            onClick={() => setExpanded((e) => ({ ...e, [t.id]: !isOpen }))}
                            aria-expanded={isOpen}
                            className="mt-2 text-xs font-bold text-brand-600 hover:text-brand-700 flex items-center gap-1"
                          >
                            {isOpen ? 'Mostrar menos' : `Ver todas (${t.sessions.length})`}
                            <ChevronDown className={`w-3.5 h-3.5 transition ${isOpen ? 'rotate-180' : ''}`} />
                          </button>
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
