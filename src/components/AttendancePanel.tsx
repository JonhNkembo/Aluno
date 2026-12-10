'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowDownAZ, CheckCheck, Save, Search } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './ToastProvider';
import { formatDatePt, formatRoll, rpcErrorMessage, todayStr } from '@/lib/utils';
import type { Aula, Estado, Turma } from '@/lib/types';

interface Props {
  turma: Turma;
  aulas: Aula[];
  onSaved: () => void;
}

export default function AttendancePanel({ turma, aulas, onSaved }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const showToast = useToast();

  const [date, setDate] = useState(todayStr());
  const [search, setSearch] = useState('');
  const [records, setRecords] = useState<Record<string, Estado>>({});
  const [saving, setSaving] = useState(false);

  const alunos = turma.alunos; // já em ordem alfabética

  // Recalcula as marcações ao mudar de turma, data, alunos ou chamadas guardadas
  useEffect(() => {
    const existing = aulas.find((a) => a.data === date);
    const next: Record<string, Estado> = {};
    alunos.forEach((a) => {
      next[a.id] = existing?.registos[a.id] ?? 'P';
    });
    setRecords(next);
  }, [turma.id, alunos, aulas, date]);

  useEffect(() => setSearch(''), [turma.id]);

  const counts = useMemo(() => {
    let p = 0, f = 0, j = 0;
    alunos.forEach((a) => {
      const s = records[a.id] ?? 'P';
      if (s === 'P') p++;
      else if (s === 'F') f++;
      else j++;
    });
    return { p, f, j };
  }, [alunos, records]);

  const term = search.trim().toLowerCase();

  function setStatus(id: string, s: Estado) {
    setRecords((r) => ({ ...r, [id]: s }));
  }

  function markAllPresent() {
    const next: Record<string, Estado> = {};
    alunos.forEach((a) => (next[a.id] = 'P'));
    setRecords(next);
    showToast('Todos os alunos marcados como Presentes.', 'info');
  }

  async function save() {
    if (alunos.length === 0) {
      showToast('Não existem alunos nesta turma para guardar chamada.', 'error');
      return;
    }
    const data = date || todayStr();
    setSaving(true);
    const { error } = await supabase.rpc('salvar_chamada', {
      p_turma: turma.id,
      p_data: data,
      p_registos: alunos.map((a) => ({ aluno_id: a.id, estado: records[a.id] ?? 'P' })),
    });
    setSaving(false);

    if (error) {
      showToast(rpcErrorMessage(error.message), 'error');
      return;
    }
    onSaved();
    showToast(`Chamada do dia ${formatDatePt(data)} guardada com sucesso!`);
  }

  const statusBtn = (id: string, value: Estado, label: string, on: string, hover: string) => (
    <button
      type="button"
      onClick={() => setStatus(id, value)}
      className={`status-btn px-3.5 py-2 rounded-xl text-xs font-extrabold border ${
        (records[id] ?? 'P') === value ? on : `bg-white text-slate-600 border-slate-200 ${hover}`
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="p-5 sm:p-6 bg-slate-50/80 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-extrabold text-slate-900">Chamada por Ordem Alfabética</h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800">
              <ArrowDownAZ className="w-3 h-3" /> A–Z Automático
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Novos alunos que entrarem pelo código são ordenados e numerados automaticamente.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <label htmlFor="attendance-date" className="text-xs font-bold text-slate-600">
            Data da Aula:
          </label>
          <input
            type="date"
            id="attendance-date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500"
          />
        </div>
      </div>

      <div className="px-5 sm:px-6 py-3.5 bg-white border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold">
            Total: <strong>{alunos.length}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 font-bold">
            Presentes: <strong>{counts.p}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold">
            Faltas: <strong>{counts.f}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 font-bold">
            Justif.: <strong>{counts.j}</strong>
          </span>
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
          <button
            type="button"
            onClick={markAllPresent}
            className="text-brand-600 hover:text-brand-700 text-xs font-bold flex items-center gap-1 whitespace-nowrap"
          >
            <CheckCheck className="w-4 h-4" />
            Todos Presentes
          </button>
        </div>
      </div>

      <div className="divide-y divide-slate-100">
        {alunos.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-bold text-slate-700">Nenhum aluno inscrito nesta turma ainda.</p>
            <p className="text-xs text-slate-500">
              Partilhe o código{' '}
              <span className="font-mono font-bold text-brand-600 bg-indigo-50 px-2 py-0.5 rounded">{turma.code}</span>{' '}
              com os alunos para que entrem e sejam organizados de A a Z.
            </p>
          </div>
        ) : (
          alunos.map((a, index) => {
            if (term && !a.nome.toLowerCase().includes(term) && !a.matricula.toLowerCase().includes(term)) {
              return null;
            }
            return (
              <div
                key={a.id}
                className="p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/90 transition"
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-brand-700 font-mono font-extrabold text-xs flex items-center justify-center shrink-0"
                    title="Número na Pauta Alfabética"
                  >
                    Nº {formatRoll(index + 1)}
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-900">{a.nome}</p>
                    <p className="text-xs text-slate-500">
                      Processo: <span className="font-mono font-semibold">{a.matricula}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  {statusBtn(a.id, 'P', 'P • Presente', 'bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20', 'hover:bg-emerald-50 hover:text-emerald-700')}
                  {statusBtn(a.id, 'F', 'F • Falta', 'bg-rose-600 text-white border-rose-600 shadow-sm shadow-rose-600/20', 'hover:bg-rose-50 hover:text-rose-700')}
                  {statusBtn(a.id, 'J', 'J • Justif.', 'bg-amber-500 text-white border-amber-500 shadow-sm shadow-amber-500/20', 'hover:bg-amber-50 hover:text-amber-700')}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="p-5 bg-slate-50 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> <strong>P</strong> = Presente
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> <strong>F</strong> = Falta
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> <strong>J</strong> = Justificada
          </span>
        </div>
        <button
          onClick={save}
          disabled={saving}
          className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-bold rounded-xl shadow-md shadow-emerald-600/20 transition flex items-center justify-center gap-2"
        >
          <Save className="w-4 h-4" />
          {saving ? 'A guardar…' : 'Guardar Chamada do Dia'}
        </button>
      </div>
    </div>
  );
}
