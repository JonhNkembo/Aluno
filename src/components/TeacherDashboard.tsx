'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart3, ClipboardCheck, Copy, FolderPlus, Plus, PlusCircle, UserPlus, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './ToastProvider';
import AppHeader from './AppHeader';
import AttendancePanel from './AttendancePanel';
import ReportPanel from './ReportPanel';
import CreateTurmaModal from './CreateTurmaModal';
import AddStudentModal from './AddStudentModal';
import { GRADES, formatRoll, sortAlfabetico } from '@/lib/utils';
import type { Aluno, Aula, Estado, Grade, Profile, Turma } from '@/lib/types';

interface RawTurma {
  id: string;
  grade: Grade;
  turma_name: string;
  subject: string;
  shift: string;
  code: string;
  matriculas: { aluno: Aluno | null }[];
}

interface RawAula {
  id: string;
  data: string;
  presencas: { aluno_id: string; estado: Estado }[];
}

const EMPTY_AULAS: Aula[] = [];

export default function TeacherDashboard({ profile }: { profile: Profile }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const showToast = useToast();

  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [loading, setLoading] = useState(true);
  const [grade, setGrade] = useState<Grade>('7ª Classe');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [subtab, setSubtab] = useState<'attendance' | 'report'>('attendance');
  const [aulasData, setAulasData] = useState<{ turmaId: string; list: Aula[] } | null>(null);
  const [aulasVersion, setAulasVersion] = useState(0);
  const [showCreate, setShowCreate] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  // ---------- Carregar turmas (com alunos já ordenados de A a Z) ----------
  const loadTurmas = useCallback(async (): Promise<Turma[]> => {
    const { data, error } = await supabase
      .from('turmas')
      .select('id, grade, turma_name, subject, shift, code, matriculas(aluno:alunos(id, nome, matricula))')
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
      alunos: sortAlfabetico(t.matriculas.map((m) => m.aluno).filter((a): a is Aluno => !!a)),
    }));
    setTurmas(list);
    return list;
  }, [supabase, profile.id, showToast]);

  useEffect(() => {
    loadTurmas().finally(() => setLoading(false));
  }, [loadTurmas]);

  // ---------- Turma ativa ----------
  const gradeTurmas = useMemo(() => turmas.filter((t) => t.grade === grade), [turmas, grade]);
  const activeTurma = gradeTurmas.find((t) => t.id === selectedId) ?? gradeTurmas[0] ?? null;
  const activeId = activeTurma?.id ?? null;

  // ---------- Carregar chamadas da turma ativa ----------
  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;

    (async () => {
      const { data, error } = await supabase
        .from('aulas')
        .select('id, data, presencas(aluno_id, estado)')
        .eq('turma_id', activeId)
        .order('data', { ascending: false });

      if (cancelled) return;
      if (error) {
        showToast('Não foi possível carregar as chamadas.', 'error');
        return;
      }
      const list: Aula[] = (data as unknown as RawAula[]).map((a) => ({
        id: a.id,
        data: a.data,
        registos: Object.fromEntries(a.presencas.map((p) => [p.aluno_id, p.estado])),
      }));
      setAulasData({ turmaId: activeId, list });
    })();

    return () => {
      cancelled = true;
    };
  }, [activeId, aulasVersion, supabase, showToast]);

  const aulas = aulasData && aulasData.turmaId === activeId ? aulasData.list : EMPTY_AULAS;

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
    await loadTurmas();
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
    const turma = fresh.find((t) => t.id === activeId);
    const aluno = turma?.alunos.find((a) => a.id === alunoId);
    const pos = (turma?.alunos.findIndex((a) => a.id === alunoId) ?? -1) + 1;
    showToast(`${aluno?.nome ?? 'Aluno'} inscrito na posição Nº ${formatRoll(pos)} (Ordem Alfabética)!`);
  }

  // ---------- Render ----------
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <AppHeader variant="teacher" name={profile.name} subtitle={profile.email} onLogout={handleLogout} />

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 flex-1">
        {/* Seletor de classe */}
        <div className="bg-white p-4 sm:p-6 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-600">
              Nível de Ensino • 1º Ciclo
            </span>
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
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full ${
                      active ? 'bg-brand-100 text-brand-700' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {count}
                  </span>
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Lista de turmas */}
          <div className="lg:col-span-4 space-y-4">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                Turmas da <span className="text-brand-600">{grade}</span>
              </h2>
              <span className="text-xs font-bold bg-slate-200 text-slate-700 px-2.5 py-0.5 rounded-full">
                {gradeTurmas.length}
              </span>
            </div>

            <div className="space-y-3">
              {loading ? (
                <div className="bg-white p-5 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
                  A carregar turmas…
                </div>
              ) : gradeTurmas.length === 0 ? (
                <div className="bg-white p-5 rounded-2xl border border-slate-200 text-center text-xs text-slate-500">
                  Nenhuma turma registada na <strong>{grade}</strong>. Clique em <strong>&quot;Adicionar Turma&quot;</strong> acima.
                </div>
              ) : (
                gradeTurmas.map((turma) => {
                  const isSelected = turma.id === activeId;
                  return (
                    <div
                      key={turma.id}
                      onClick={() => setSelectedId(turma.id)}
                      className={`cursor-pointer p-4 rounded-2xl border transition bg-white ${
                        isSelected
                          ? 'border-brand-600 ring-2 ring-brand-600/15 shadow-md'
                          : 'border-slate-200/80 hover:border-brand-200 shadow-sm'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className={`font-extrabold text-sm ${isSelected ? 'text-brand-700' : 'text-slate-900'}`}>
                              {turma.turma_name}
                            </span>
                            <span className="text-slate-300">•</span>
                            <span className="font-bold text-xs text-slate-700">{turma.subject}</span>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">{turma.shift || 'Turno Regular'}</p>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-extrabold px-2.5 py-1 rounded-lg ${
                            isSelected ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {turma.code}
                        </span>
                      </div>
                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          {turma.alunos.length} aluno(s) (A–Z)
                        </span>
                        <span className={`font-bold ${isSelected ? 'text-brand-600' : 'text-slate-400'}`}>
                          Abrir Pauta &rarr;
                        </span>
                      </div>
                    </div>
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
                  Adicione uma turma (ex: Turma A, Turma B) para gerar automaticamente um código de acesso para os
                  estudantes.
                </p>
                <button
                  onClick={() => setShowCreate(true)}
                  className="px-5 py-2.5 bg-brand-600 text-white text-sm font-bold rounded-xl hover:bg-brand-700 transition inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Adicionar Primeira Turma
                </button>
              </div>
            )}

            {activeTurma && (
              <div className="space-y-6 fade-in" key={activeTurma.id}>
                <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-100">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-lg bg-brand-600 text-white">
                          {activeTurma.grade}
                        </span>
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-600">
                          {activeTurma.shift || 'Turno Regular'}
                        </span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                        {activeTurma.turma_name} — {activeTurma.subject}
                      </h2>
                    </div>

                    <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-3.5 flex items-center justify-between gap-4">
                      <div>
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-brand-600">
                          Código de Acesso da Turma
                        </span>
                        <span className="text-lg font-mono font-extrabold text-brand-900 tracking-wider">
                          {activeTurma.code}
                        </span>
                      </div>
                      <button
                        onClick={copyCode}
                        className="px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-sm transition flex items-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copiar
                      </button>
                    </div>
                  </div>

                  <div className="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex gap-2 bg-slate-100 p-1 rounded-xl">
                      <button
                        onClick={() => setSubtab('attendance')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                          subtab === 'attendance' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Fazer Chamada (A–Z)
                      </button>
                      <button
                        onClick={() => setSubtab('report')}
                        className={`px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                          subtab === 'report' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        Pauta Geral &amp; Faltas
                      </button>
                    </div>

                    <button
                      onClick={() => setShowAdd(true)}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white transition flex items-center gap-1.5"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Inscrever Aluno Manualmente
                    </button>
                  </div>
                </div>

                {subtab === 'attendance' ? (
                  <AttendancePanel turma={activeTurma} aulas={aulas} onSaved={() => setAulasVersion((v) => v + 1)} />
                ) : (
                  <ReportPanel turma={activeTurma} aulas={aulas} />
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      <CreateTurmaModal
        open={showCreate}
        defaultGrade={grade}
        teacherId={profile.id}
        onClose={() => setShowCreate(false)}
        onCreated={handleTurmaCreated}
      />
      <AddStudentModal
        open={showAdd}
        turmaId={activeId}
        onClose={() => setShowAdd(false)}
        onAdded={handleStudentAdded}
      />
    </div>
  );
}
