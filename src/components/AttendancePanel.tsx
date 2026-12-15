'use client';

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowDownAZ, CheckCheck, ChevronLeft, ChevronRight, Keyboard, RotateCcw, Save, Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './ToastProvider';
import { TrendChart, type TrendPoint } from './Charts';
import { formatDatePt, formatRoll, rpcErrorMessage, shiftDate, todayStr, weekdayPt } from '@/lib/utils';
import type { Aula, Estado, Turma } from '@/lib/types';

interface Props {
  turma: Turma;
  aulas: Aula[];
  onSaved: () => Promise<void>;
}

type Filter = 'all' | Estado | 'dirty';
const EMPTY: Record<string, Estado> = {};

export default function AttendancePanel({ turma, aulas, onSaved }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const showToast = useToast();
  const listRef = useRef<HTMLDivElement>(null);

  const [date, setDate] = useState(todayStr());
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  /** Alterações ainda não guardadas, por data: sobrevivem a atualizações em tempo real. */
  const [edits, setEdits] = useState<Record<string, Record<string, Estado>>>({});
  const [saving, setSaving] = useState(false);

  const alunos = turma.alunos;
  const today = todayStr();
  const existing = useMemo(() => aulas.find((a) => a.data === date), [aulas, date]);

  const baseline = useMemo(() => {
    const b: Record<string, Estado> = {};
    alunos.forEach((a) => (b[a.id] = existing?.registos[a.id] ?? 'P'));
    return b;
  }, [alunos, existing]);

  const dayEdits = edits[date] ?? EMPTY;
  const records = useMemo(() => ({ ...baseline, ...dayEdits }), [baseline, dayEdits]);
  const dirtyIds = useMemo(
    () => alunos.filter((a) => dayEdits[a.id] !== undefined && dayEdits[a.id] !== baseline[a.id]).map((a) => a.id),
    [alunos, dayEdits, baseline]
  );
  const dirty = new Set(dirtyIds);

  // Quando a base de dados passa a coincidir com a edição, a edição deixa de ser "pendente"
  useEffect(() => {
    setEdits((prev) => {
      const cur = prev[date];
      if (!cur) return prev;
      const next: Record<string, Estado> = {};
      let changed = false;
      for (const [id, s] of Object.entries(cur)) {
        if (baseline[id] === s) changed = true;
        else next[id] = s;
      }
      return changed ? { ...prev, [date]: next } : prev;
    });
  }, [baseline, date]);

  useEffect(() => setSearch(''), [turma.id]);

  // Aviso ao sair com alterações por guardar
  const hasPending = dirtyIds.length > 0 || Object.entries(edits).some(([d, m]) => d !== date && Object.keys(m).length > 0);
  useEffect(() => {
    if (!hasPending) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [hasPending]);

  const counts = useMemo(() => {
    let p = 0, f = 0, j = 0;
    alunos.forEach((a) => {
      const s = records[a.id];
      if (s === 'P') p++;
      else if (s === 'F') f++;
      else j++;
    });
    return { p, f, j };
  }, [alunos, records]);

  const trend: TrendPoint[] = useMemo(
    () =>
      [...aulas]
        .reverse()
        .slice(-24)
        .map((a) => {
          const vals = Object.values(a.registos);
          const p = vals.filter((v) => v === 'P').length;
          const f = vals.filter((v) => v === 'F').length;
          const j = vals.filter((v) => v === 'J').length;
          const t = p + f + j;
          return { date: a.data, label: formatDatePt(a.data).slice(0, 5), pct: t ? Math.round(((p + j) / t) * 100) : 100, p, f, j };
        }),
    [aulas]
  );

  function setStatus(id: string, s: Estado) {
    setEdits((prev) => ({ ...prev, [date]: { ...(prev[date] ?? {}), [id]: s } }));
  }

  function markAll(s: Estado) {
    const all: Record<string, Estado> = {};
    alunos.forEach((a) => (all[a.id] = s));
    setEdits((prev) => ({ ...prev, [date]: all }));
    showToast(s === 'P' ? 'Todos os alunos marcados como Presentes.' : 'Todos marcados como Faltosos.', 'info');
  }

  function resetDay() {
    setEdits((prev) => {
      const n = { ...prev };
      delete n[date];
      return n;
    });
    showToast('Alterações descartadas.', 'info');
  }

  function changeDay(delta: number) {
    const next = shiftDate(date, delta);
    if (next > today) return;
    setDate(next);
  }

  async function save() {
    if (alunos.length === 0) {
      showToast('Não existem alunos nesta turma para guardar chamada.', 'error');
      return;
    }
    const data = date || today;
    setSaving(true);
    const { error } = await supabase.rpc('salvar_chamada', {
      p_turma: turma.id,
      p_data: data,
      p_registos: alunos.map((a) => ({ aluno_id: a.id, estado: records[a.id] ?? 'P' })),
    });

    if (error) {
      setSaving(false);
      showToast(rpcErrorMessage(error.message), 'error');
      return;
    }
    await onSaved();
    setSaving(false);
    showToast(`Chamada do dia ${formatDatePt(data)} guardada com sucesso!`);
  }

  // Ctrl/Cmd + S guarda a chamada
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    const h = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void saveRef.current();
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  function onRowKey(e: KeyboardEvent<HTMLDivElement>, id: string) {
    if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []);
    const i = rows.indexOf(e.currentTarget);

    if (k === 'p' || k === 'f' || k === 'j') {
      e.preventDefault();
      setStatus(id, k.toUpperCase() as Estado);
      rows[i + 1]?.focus(); // avança para o aluno seguinte
    } else if (k === 'arrowdown' || k === 'arrowup') {
      e.preventDefault();
      rows[i + (k === 'arrowdown' ? 1 : -1)]?.focus();
    }
  }

  const term = search.trim().toLowerCase();
  const visible = alunos
    .map((a, idx) => ({ a, roll: idx + 1 }))
    .filter(({ a }) => {
      if (term && !a.nome.toLowerCase().includes(term) && !a.matricula.toLowerCase().includes(term)) return false;
      if (filter === 'dirty') return dirty.has(a.id);
      if (filter !== 'all') return records[a.id] === filter;
      return true;
    });

  const statusBtn = (id: string, value: Estado, label: string, on: string, hover: string) => (
    <button
      type="button"
      tabIndex={-1}
      onClick={() => setStatus(id, value)}
      aria-pressed={records[id] === value}
      className={`status-btn px-3.5 py-2 rounded-xl text-xs font-extrabold border ${
        records[id] === value ? on : `bg-white text-slate-600 border-slate-200 ${hover}`
      }`}
    >
      {label}
    </button>
  );

  const chip = (value: Filter, label: string, n?: number) => (
    <button
      key={value}
      onClick={() => setFilter(value)}
      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
        filter === value ? 'bg-brand-600 text-white border-brand-600' : 'bg-white text-slate-600 border-slate-200 hover:border-brand-200'
      }`}
    >
      {label}
      {n !== undefined && <span className="ml-1 opacity-80">{n}</span>}
    </button>
  );

  return (
    <div className="space-y-6">
      {trend.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 sm:p-6 space-y-2 print:hidden">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">Assiduidade por aula</h3>
            <span className="text-[11px] text-slate-500">Clique numa barra para abrir essa chamada</span>
          </div>
          <TrendChart points={trend} selected={date} onSelect={setDate} />
        </div>
      )}

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="p-5 sm:p-6 bg-slate-50/80 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-slate-900">Chamada por Ordem Alfabética</h3>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
                <ArrowDownAZ className="w-3 h-3" /> A–Z Automático
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {weekdayPt(date)}, {formatDatePt(date)} •{' '}
              {existing ? (
                <span className="font-bold text-emerald-700">chamada já guardada (pode editar)</span>
              ) : (
                <span className="font-bold text-amber-700">nova chamada</span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-1.5 self-start lg:self-auto">
            <button onClick={() => changeDay(-1)} aria-label="Dia anterior" className="w-9 h-9 rounded-xl bg-white border border-slate-300 hover:border-brand-500 flex items-center justify-center">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={date}
              max={today}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Data da aula"
              className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <button onClick={() => changeDay(1)} disabled={date >= today} aria-label="Dia seguinte" className="w-9 h-9 rounded-xl bg-white border border-slate-300 hover:border-brand-500 disabled:opacity-40 flex items-center justify-center">
              <ChevronRight className="w-4 h-4" />
            </button>
            {date !== today && (
              <button onClick={() => setDate(today)} className="ml-1 px-3 py-2 text-xs font-bold text-brand-600 hover:bg-indigo-50 rounded-xl">
                Hoje
              </button>
            )}
          </div>
        </div>

        <div className="px-5 sm:px-6 py-3.5 bg-white border-b border-slate-100 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold">Total: <strong>{alunos.length}</strong></span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">Presentes: <strong>{counts.p}</strong></span>
              <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold">Faltas: <strong>{counts.f}</strong></span>
              <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 font-bold">Justif.: <strong>{counts.j}</strong></span>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative flex-1 sm:w-44">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filtrar aluno..."
                  className="w-full pl-8 pr-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
                />
              </div>
              <button type="button" onClick={() => markAll('P')} className="text-brand-600 hover:text-brand-700 text-xs font-bold flex items-center gap-1 whitespace-nowrap">
                <CheckCheck className="w-4 h-4" /> Todos Presentes
              </button>
              <button type="button" onClick={() => markAll('F')} className="text-rose-600 hover:text-rose-700 text-xs font-bold whitespace-nowrap">
                Todos Faltas
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {chip('all', 'Todos', alunos.length)}
            {chip('P', 'Presentes', counts.p)}
            {chip('F', 'Faltas', counts.f)}
            {chip('J', 'Justif.', counts.j)}
            {chip('dirty', 'Alterados', dirtyIds.length)}
            <span className="ml-auto hidden md:flex items-center gap-1.5 text-[11px] text-slate-400">
              <Keyboard className="w-3.5 h-3.5" />
              Clique num aluno: <kbd className="px-1 bg-slate-100 rounded">P</kbd> <kbd className="px-1 bg-slate-100 rounded">F</kbd> <kbd className="px-1 bg-slate-100 rounded">J</kbd> marcam,{' '}
              <kbd className="px-1 bg-slate-100 rounded">↑</kbd><kbd className="px-1 bg-slate-100 rounded">↓</kbd> navegam,{' '}
              <kbd className="px-1 bg-slate-100 rounded">Ctrl+S</kbd> guarda
            </span>
          </div>
        </div>

        <div ref={listRef} className="divide-y divide-slate-100">
          {alunos.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-bold text-slate-700">Nenhum aluno inscrito nesta turma ainda.</p>
              <p className="text-xs text-slate-500">
                Partilhe o código <span className="font-mono font-bold text-brand-600 bg-indigo-50 px-2 py-0.5 rounded">{turma.code}</span>{' '}
                com os alunos: aparecerão aqui em tempo real, de A a Z.
              </p>
            </div>
          ) : visible.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">Nenhum aluno corresponde ao filtro.</p>
          ) : (
            visible.map(({ a, roll }) => (
              <div
                key={a.id}
                data-row
                tabIndex={0}
                onKeyDown={(e) => onRowKey(e, a.id)}
                className={`p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition outline-none focus:bg-indigo-50/60 focus:ring-2 focus:ring-inset focus:ring-brand-500 ${
                  dirty.has(a.id) ? 'bg-amber-50/50' : 'hover:bg-slate-50/90'
                }`}
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-brand-700 font-mono font-extrabold text-xs flex items-center justify-center shrink-0" title="Número na Pauta Alfabética">
                    Nº {formatRoll(roll)}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      {a.nome}
                      {dirty.has(a.id) && <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">alterado</span>}
                    </p>
                    <p className="text-xs text-slate-500">Processo: <span className="font-mono font-semibold">{a.matricula}</span></p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  {statusBtn(a.id, 'P', 'P • Presente', 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20', 'hover:bg-emerald-50 hover:text-emerald-700')}
                  {statusBtn(a.id, 'F', 'F • Falta', 'bg-rose-600 text-white border-rose-600 shadow-sm shadow-rose-600/20', 'hover:bg-rose-50 hover:text-rose-700')}
                  {statusBtn(a.id, 'J', 'J • Justif.', 'bg-amber-500 text-white border-amber-500 shadow-sm shadow-amber-500/20', 'hover:bg-amber-50 hover:text-amber-700')}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="sticky bottom-0 p-4 sm:p-5 bg-slate-50/95 backdrop-blur border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs">
            {dirtyIds.length > 0 ? (
              <span className="font-bold text-amber-700 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                {dirtyIds.length} alteração(ões) por guardar
              </span>
            ) : (
              <span className="text-slate-500">Sem alterações pendentes.</span>
            )}
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {dirtyIds.length > 0 && (
              <button onClick={resetDay} className="px-4 py-3 text-xs font-bold text-slate-600 hover:bg-slate-200 rounded-xl flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5" /> Descartar
              </button>
            )}
            <button
              onClick={save}
              disabled={saving}
              className="flex-1 sm:flex-none px-6 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl shadow-md shadow-emerald-600/20 transition flex items-center justify-center gap-2"
            >
              <Save className="w-4 h-4" />
              {saving ? 'A guardar…' : 'Guardar Chamada do Dia'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
