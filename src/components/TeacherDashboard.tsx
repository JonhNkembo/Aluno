'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle, BarChart3, BookOpen, ClipboardCheck, Copy, FolderPlus, History, KeyRound,
  Plus, PlusCircle, Trash2, UserPlus, Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './ToastProvider';
import { useRealtimeRefresh } from '@/lib/hooks';
import AppHeader from './AppHeader';
import AttendancePanel from './AttendancePanel';
import ReportPanel from './ReportPanel';
import CreateTurmaModal from './CreateTurmaModal';
import AddStudentModal from './AddStudentModal';
import AuditModal from './AuditModal';
import ConfirmDialog from './ConfirmDialog';
import SessionGuard from './SessionGuard';
import { GRADES, attendancePct, formatRoll, generateTurmaCode, isCritical, sortAlfabetico } from '@/lib/utils';
import type { Aluno, Aula, Grade, Profile, RiscoRow, Turma } from '@/lib/types';

interface RawTurma {
  id: string;
  grade: Grade;
  turma_name: string;
  subject: string;
  shift: string;
  code: string;
  aberta: boolean;
  matriculas: { aluno: Aluno | null }[];
}

type ConfirmKind = { kind: 'remove'; aluno: Aluno } | { kind: 'delete' } | { kind: 'regen' } | null;

const EMPTY_AULAS: Aula[] = [];
const REALTIME_TABLES = ['turmas', 'matriculas', 'presencas'] as const;

export default function TeacherDashboard({ profile }: { profile: Profile }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const showToast = useToast();

  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [risk, setRisk] = useState<RiscoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [grade, setGrade] = useState<Grade>('7ª Classe');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [subtab, setSubtab] = useState<'attendance' | 'report'>('attendance');
  const [aulasData, setAulasData] = useState<{ turmaId: string; list: Aula[] } | null>(null);
  const [aulasVersion, setAulasVersion] = useState(0);
  const [showRisk, setShowRisk] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [showAudit, setShowAudit] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmKind>(null);
  const [busy, setBusy] = useState(false);

  // ---------- Dados ----------
  const loadTurmas = useCallback(async (): Promise<Turma[]> => {
    const { data, error } = await supabase
      .from('turmas')
      .select('id, grade, turma_name, subject, shift, code, aberta, matriculas(aluno:alunos(id, nome, matricula))')
      .eq('teacher_id', profile.id)
      .order('created_at', { ascending: true });

    if (error) {
      showToast('Não foi possível carregar as turmas.', 'error');
      return [];
    }
    const list: Turma[] = (data as unknown as RawTurma[]).map((t) => ({
      id: t.id,
      grade: t.grade,
      turma_name: t.turma_name,
      subject: t.subject,
      shift: t.shift,
      code: t.code,
      aberta: t.aberta,
      alunos: sortAlfabetico(t.matriculas.map((m) => m.aluno).filter((a): a is Aluno => !!a)),
    }));
    setTurmas(list);
    return list;
  }, [supabase, profile.id, showToast]);

  const loadRisk = useCallback(async () => {
    const { data, error } = await supabase.rpc('resumo_risco');
    if (!error) setRisk((data ?? []) as RiscoRow[]);
  }, [supabase]);

  useEffect(() => {
    Promise.all([loadTurmas(), loadRisk()]).finally(() => setLoading(false));
  }, [loadTurmas, loadRisk]);

  const gradeTurmas = useMemo(() => turmas.filter((t) => t.grade === grade), [turmas, grade]);
  const activeTurma = gradeTurmas.find((t) => t.id === selectedId) ?? gradeTurmas[0] ?? null;
  const activeId = activeTurma?.id ?? null;

  const fetchAulas = useCallback(
    async (turmaId: string) => {
      const { data, error } = await supabase.rpc('turma_registos', { p_turma: turmaId });
      if (error) {
        showToast('Não foi possível carregar as chamadas.', 'error');
        return;
      }
      setAulasData({ turmaId, list: (data ?? []) as Aula[] });
    },
    [supabase, showToast]
  );

  useEffect(() => {
    if (activeId) void fetchAulas(activeId);
  }, [activeId, aulasVersion, fetchAulas]);

  const aulas = aulasData && aulasData.turmaId === activeId ? aulasData.list : EMPTY_AULAS;

  // ---------- Tempo real ----------
  const refreshAll = useCallback(() => {
    void loadTurmas();
    void loadRisk();
    setAulasVersion((v) => v + 1);
  }, [loadTurmas, loadRisk]);
  const live = useRealtimeRefresh(supabase, `prof-${profile.id}`, REALTIME_TABLES, refreshAll);

  // ---------- Alunos em risco (>25% faltas, mínimo 3 aulas) ----------
  const turmaById = useMemo(() => new Map(turmas.map((t) => [t.id, t])), [turmas]);
  const riskList = useMemo(
    () =>
      risk
        .map((r) => ({ ...r, total: r.p + r.f + r.j, pct: attendancePct(r.p, r.f, r.j) }))
        .filter((r) => r.total >= 3 && isCritical(r.pct) && turmaById.has(r.turma_id))
        .sort((a, b) => a.pct - b.pct),
    [risk, turmaById]
  );
  const totalAlunos = turmas.reduce((n, t) => n + t.alunos.length, 0);

  // ---------- Ações ----------
  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace('/');
    router.refresh();
  }

  async function copyCode() {
    if (!activeTurma) return;
    try {
      await navigator.clipboard.writeText(activeTurma.code);
      showToast(`Código "${activeTurma.code}" copiado! Envie aos alunos da turma.`);
    } catch {
      showToast(`Código da turma: ${activeTurma.code}`, 'info');
    }
  }

  async function handleTurmaCreated(id: string, newGrade: Grade, turmaName: string, code: string) {
    await Promise.all([loadTurmas(), loadRisk()]);
    setGrade(newGrade);
    setSelectedId(id);
    setShowCreate(false);
    showToast(`${newGrade} (${turmaName}) criada! Partilhe o código ${code} com os alunos.`);
  }

  async function handleStudentAdded(alunoId: string, jaInscrito: boolean) {
    setShowAdd(false);
    if (jaInscrito) {
      showToast('Este aluno já está inscrito nesta turma.', 'info');
      return;
    }
    const fresh = await loadTurmas();
    void loadRisk();
    const turma = fresh.find((t) => t.id === activeId);
    const aluno = turma?.alunos.find((a) => a.id === alunoId);
    const pos = (turma?.alunos.findIndex((a) => a.id === alunoId) ?? -1) + 1;
    showToast(`${aluno?.nome ?? 'Aluno'} inscrito na posição Nº ${formatRoll(pos)} (Ordem Alfabética)!`);
  }

  async function toggleOpen() {
    if (!activeTurma) return;
    const next = !activeTurma.aberta;
    setTurmas((ts) => ts.map((t) => (t.id === activeTurma.id ? { ...t, aberta: next } : t))); // otimista
    const { error } = await supabase.from('turmas').update({ aberta: next }).eq('id', activeTurma.id);
    if (error) {
      setTurmas((ts) => ts.map((t) => (t.id === activeTurma.id ? { ...t, aberta: !next } : t)));
      showToast('Não foi possível alterar as inscrições.', 'error');
      return;
    }
    showToast(next ? 'Inscrições abertas: os alunos já podem entrar com o código.' : 'Inscrições fechadas: ninguém novo pode entrar.', 'info');
  }

  async function runConfirmed() {
    if (!confirm || !activeTurma) return;
    setBusy(true);
    try {
      if (confirm.kind === 'remove') {
        const { error } = await supabase
          .from('matriculas')
          .delete()
          .eq('turma_id', activeTurma.id)
          .eq('aluno_id', confirm.aluno.id);
        if (error) throw error;
        showToast(`${confirm.aluno.nome} foi removido da turma (o histórico de presenças é preservado).`, 'info');
      } else if (confirm.kind === 'regen') {
        let done = false;
        for (let i = 0; i < 5 && !done; i++) {
          const code = generateTurmaCode(activeTurma.grade, activeTurma.turma_name);
          const { error } = await supabase.from('turmas').update({ code }).eq('id', activeTurma.id);
          if (!error) {
            done = true;
            showToast(`Novo código: ${code}. O código antigo deixou de funcionar.`);
          } else if (error.code !== '23505') throw error;
        }
        if (!done) throw new Error('code');
      } else {
        const { error } = await supabase.from('turmas').delete().eq('id', activeTurma.id);
        if (error) throw error;
        setSelectedId(null);
        showToast(`Turma "${activeTurma.turma_name}" eliminada.`, 'info');
      }
      setConfirm(null);
      refreshAll();
    } catch {
      showToast('Não foi possível concluir a operação.', 'error');
    } finally {
      setBusy(false);
    }
  }

  function openRisk(turmaId: string) {
    const t = turmaById.get(turmaId);
    if (!t) return;
    setGrade(t.grade);
    setSelectedId(t.id);
    setSubtab('report');
  }

  const confirmProps = (() => {
    if (!confirm || !activeTurma) return null;
    if (confirm.kind === 'remove')
      return {
        title: 'Remover aluno da turma?',
        message: <>Remover <strong>{confirm.aluno.nome}</strong> de {activeTurma.turma_name}? As presenças já registadas são preservadas, mas o aluno deixa de aparecer na pauta.</>,
        confirmLabel: 'Remover', danger: true, requireText: undefined as string | undefined,
      };
    if (confirm.kind === 'regen')
      return {
        title: 'Gerar novo código?',
        message: <>O código <strong className="font-mono">{activeTurma.code}</strong> deixará de funcionar. Os alunos já inscritos mantêm o acesso.</>,
        confirmLabel: 'Gerar novo código', danger: false, requireText: undefined,
      };
    return {
      title: 'Eliminar turma?',
      message: <>Isto apaga <strong>{activeTurma.turma_name} — {activeTurma.subject}</strong>, todas as chamadas e o histórico. Não pode ser desfeito.</>,
      confirmLabel: 'Eliminar turma', danger: true, requireText: activeTurma.turma_name,
    };
  })();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppHeader variant="teacher" name={profile.name} subtitle={profile.email} live={live} onLogout={handleLogout} />
      <SessionGuard onTimeout={handleLogout} />

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 flex-1">
        {/* Seletor de classe */}
        <div className="bg-white p-4 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600">Nível de Ensino • 1º Ciclo</span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">Gestão de Classes e Turmas</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-2xl">
            {GRADES.map((g) => {
              const active = g === grade;
              const count = turmas.filter((t) => t.grade === g).length;
              return (
                <button
                  key={g}
                  onClick={() => setGrade(g)}
                  className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition flex items-center gap-2 ${
                    active ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{g}</span>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ${active ? 'bg-brand-100 text-brand-700' : 'bg-slate-200 text-slate-700'}`}>{count}</span>
                </button>
              );
            })}
          </div>

          <button
            onClick={() => setShowCreate(true)}
            className="px-5 py-3 bg-brand-600 hover:bg-brand-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md shadow-brand-600/20 transition flex items-center justify-center gap-2"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Adicionar Turma na {grade}</span>
          </button>
        </div>

        {/* Resumo + alunos em risco */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4 print:hidden">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase text-slate-400"><BookOpen className="w-3.5 h-3.5" /> Turmas</div>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{turmas.length}</p>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase text-slate-400"><Users className="w-3.5 h-3.5" /> Inscrições</div>
            <p className="text-2xl font-extrabold text-slate-900 mt-1">{totalAlunos}</p>
          </div>
          <button
            onClick={() => setShowRisk((v) => !v)}
            aria-expanded={showRisk}
            className={`text-left p-4 rounded-2xl border shadow-sm transition ${
              riskList.length > 0 ? 'bg-rose-50 border-rose-200 hover:border-rose-400' : 'bg-white border-slate-200/80'
            }`}
          >
            <div className={`flex items-center gap-2 text-[11px] font-bold uppercase ${riskList.length > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
              <AlertTriangle className="w-3.5 h-3.5" /> Em risco
            </div>
            <p className={`text-2xl font-extrabold mt-1 ${riskList.length > 0 ? 'text-rose-600' : 'text-slate-900'}`}>{riskList.length}</p>
          </button>
        </div>

        {showRisk && (
          <div className="bg-white rounded-3xl border border-rose-200 shadow-sm p-5 space-y-3 fade-in print:hidden">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Alunos com mais de 25% de faltas</h2>
              <p className="text-xs text-slate-500">Considera apenas alunos com pelo menos 3 aulas registadas. Clique para abrir a pauta da turma.</p>
            </div>
            {riskList.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhum aluno em risco neste momento. 🎉</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2">
                {riskList.map((r) => {
                  const t = turmaById.get(r.turma_id)!;
                  return (
                    <button
                      key={`${r.turma_id}-${r.aluno_id}`}
                      onClick={() => openRisk(r.turma_id)}
                      className="text-left p-3 rounded-xl border border-rose-100 bg-rose-50/50 hover:bg-rose-50 hover:border-rose-300 transition flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{r.nome}</p>
                        <p className="text-[11px] text-slate-500 truncate">{t.grade} • {t.turma_name} • {t.subject}</p>
                      </div>
                      <span className="text-xs font-extrabold text-rose-600 shrink-0">{r.pct}% • {r.f}F</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Lista de turmas */}
          <div className="lg:col-span-4 space-y-4 print:hidden">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Turmas da <span className="text-brand-600">{grade}</span>
              </h2>
              <span className="text-xs font-bold bg-slate-200 text-slate-700 px-2.5 py-0.5 rounded-full">{gradeTurmas.length}</span>
            </div>

            <div className="space-y-3">
              {loading ? (
                [0, 1].map((i) => <div key={i} className="h-24 rounded-2xl bg-slate-200/70 animate-pulse" />)
              ) : gradeTurmas.length === 0 ? (
                <div className="bg-white p-5 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
                  Nenhuma turma registada na <strong>{grade}</strong>. Clique em <strong>&quot;Adicionar Turma&quot;</strong> acima.
                </div>
              ) : (
                gradeTurmas.map((turma) => {
                  const isSelected = turma.id === activeId;
                  return (
                    <button
                      key={turma.id}
                      onClick={() => setSelectedId(turma.id)}
                      aria-pressed={isSelected}
                      className={`w-full text-left p-4 rounded-2xl border transition bg-white ${
                        isSelected ? 'border-brand-600 ring-2 ring-brand-600/15 shadow-md' : 'border-slate-200/80 hover:border-brand-200 shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className={`font-extrabold text-sm ${isSelected ? 'text-brand-700' : 'text-slate-900'}`}>{turma.turma_name}</span>
                            <span className="text-slate-300">•</span>
                            <span className="font-bold text-xs text-slate-700">{turma.subject}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">{turma.shift || 'Turno Regular'}</p>
                        </div>
                        <span className={`font-mono text-[11px] font-extrabold px-2.5 py-1 rounded-lg ${isSelected ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                          {turma.code}
                        </span>
                      </div>
                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          {turma.alunos.length} aluno(s) (A–Z)
                          {!turma.aberta && <span className="ml-1 text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">fechada</span>}
                        </span>
                        <span className={`font-bold ${isSelected ? 'text-brand-600' : 'text-slate-400'}`}>Abrir Pauta &rarr;</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Turma ativa */}
          <div className="lg:col-span-8">
            {!loading && !activeTurma && (
              <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-brand-600 flex items-center justify-center mx-auto">
                  <FolderPlus className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-extrabold text-slate-800">Nenhuma turma criada na {grade}</h3>
                <p className="text-sm text-slate-500 max-w-md mx-auto">
                  Adicione uma turma (ex: Turma A, Turma B) para gerar automaticamente um código de acesso para os estudantes.
                </p>
                <button onClick={() => setShowCreate(true)} className="px-5 py-2.5 bg-brand-600 text-white text-sm font-bold rounded-xl hover:bg-brand-700 transition inline-flex items-center gap-2">
                  <Plus className="w-4 h-4" /> Adicionar Primeira Turma
                </button>
              </div>
            )}

            {activeTurma && (
              <div className="space-y-6 fade-in" key={activeTurma.id}>
                <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 print:hidden">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-brand-600 text-white">{activeTurma.grade}</span>
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600">{activeTurma.shift || 'Turno Regular'}</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">{activeTurma.turma_name} — {activeTurma.subject}</h2>
                    </div>

                    <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-3.5 flex items-center justify-between gap-4">
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-600">Código de Acesso da Turma</span>
                        <span className="text-lg font-mono font-extrabold text-brand-900 tracking-wider">{activeTurma.code}</span>
                      </div>
                      <button onClick={copyCode} className="px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center gap-1.5">
                        <Copy className="w-3.5 h-3.5" /> Copiar
                      </button>
                    </div>
                  </div>

                  <div className="pt-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                    <div className="flex gap-2 bg-slate-100 p-1 rounded-xl self-start">
                      <button
                        onClick={() => setSubtab('attendance')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${subtab === 'attendance' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" /> Fazer Chamada (A–Z)
                      </button>
                      <button
                        onClick={() => setSubtab('report')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${subtab === 'report' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
                      >
                        <BarChart3 className="w-3.5 h-3.5" /> Pauta Geral &amp; Faltas
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={toggleOpen}
                        role="switch"
                        aria-checked={activeTurma.aberta}
                        title="Permite ou bloqueia novos alunos de entrarem com o código"
                        className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white hover:border-brand-300 flex items-center gap-2"
                      >
                        <span className={`w-8 h-4 rounded-full relative transition ${activeTurma.aberta ? 'bg-emerald-500' : 'bg-slate-300'}`}>
                          <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${activeTurma.aberta ? 'left-4.5 translate-x-0.5' : 'left-0.5'}`} style={{ left: activeTurma.aberta ? '18px' : '2px' }} />
                        </span>
                        Inscrições {activeTurma.aberta ? 'abertas' : 'fechadas'}
                      </button>
                      <button onClick={() => setConfirm({ kind: 'regen' })} className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white hover:border-brand-300 flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5" /> Novo código
                      </button>
                      <button onClick={() => setShowAudit(true)} className="px-3 py-2 rounded-xl text-xs font-bold border border-slate-200 bg-white hover:border-brand-300 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5" /> Histórico
                      </button>
                      <button onClick={() => setShowAdd(true)} className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition flex items-center gap-1.5">
                        <UserPlus className="w-3.5 h-3.5" /> Inscrever Aluno
                      </button>
                      <button
                        onClick={() => setConfirm({ kind: 'delete' })}
                        aria-label="Eliminar turma"
                        title="Eliminar turma"
                        className="w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {subtab === 'attendance' ? (
                  <AttendancePanel turma={activeTurma} aulas={aulas} onSaved={() => fetchAulas(activeTurma.id).then(loadRisk)} />
                ) : (
                  <ReportPanel turma={activeTurma} aulas={aulas} onRemoveStudent={(aluno) => setConfirm({ kind: 'remove', aluno })} />
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      <CreateTurmaModal open={showCreate} defaultGrade={grade} teacherId={profile.id} onClose={() => setShowCreate(false)} onCreated={handleTurmaCreated} />
      <AddStudentModal open={showAdd} turmaId={activeId} onClose={() => setShowAdd(false)} onAdded={handleStudentAdded} />
      <AuditModal open={showAudit} turmaId={activeId} onClose={() => setShowAudit(false)} />
      {confirmProps && (
        <ConfirmDialog
          open
          title={confirmProps.title}
          message={confirmProps.message}
          confirmLabel={confirmProps.confirmLabel}
          danger={confirmProps.danger}
          requireText={confirmProps.requireText}
          loading={busy}
          onConfirm={runConfirmed}
          onCancel={() => !busy && setConfirm(null)}
        />
      )}
    </div>
  );
}
