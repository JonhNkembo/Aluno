'use client';

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Printer, Search, Trash2 } from 'lucide-react';
import { Donut } from './Charts';
import { attendancePct, downloadCsv, formatRoll, isCritical, pctColor, slug, todayStr } from '@/lib/utils';
import type { Aluno, Aula, Turma } from '@/lib/types';

type SortKey = 'roll' | 'nome' | 'p' | 'j' | 'f' | 'pct';

interface Row {
  aluno: Aluno;
  roll: number;
  p: number;
  f: number;
  j: number;
  pct: number;
  critical: boolean;
}

interface Props {
  turma: Turma;
  aulas: Aula[];
  onRemoveStudent: (aluno: Aluno) => void;
}

export default function ReportPanel({ turma, aulas, onRemoveStudent }: Props) {
  const [search, setSearch] = useState('');
  const [onlyRisk, setOnlyRisk] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('roll');
  const [asc, setAsc] = useState(true);

  const rows: Row[] = useMemo(
    () =>
      turma.alunos.map((aluno, idx) => {
        let p = 0, f = 0, j = 0;
        aulas.forEach((aula) => {
          const m = aula.registos[aluno.id];
          if (m === 'P') p++;
          else if (m === 'F') f++;
          else if (m === 'J') j++;
        });
        const pct = attendancePct(p, f, j);
        return { aluno, roll: idx + 1, p, f, j, pct, critical: isCritical(pct) };
      }),
    [turma.alunos, aulas]
  );

  const totals = useMemo(
    () => rows.reduce((acc, r) => ({ p: acc.p + r.p, f: acc.f + r.f, j: acc.j + r.j }), { p: 0, f: 0, j: 0 }),
    [rows]
  );
  const riskCount = rows.filter((r) => r.critical).length;

  const term = search.trim().toLowerCase();
  const shown = useMemo(() => {
    const list = rows.filter(
      (r) =>
        (!term || r.aluno.nome.toLowerCase().includes(term) || r.aluno.matricula.toLowerCase().includes(term)) &&
        (!onlyRisk || r.critical)
    );
    const dir = asc ? 1 : -1;
    return list.sort((a, b) => {
      if (sortKey === 'nome') return dir * a.aluno.nome.localeCompare(b.aluno.nome, 'pt');
      return dir * (a[sortKey] - b[sortKey]);
    });
  }, [rows, term, onlyRisk, sortKey, asc]);

  function toggleSort(k: SortKey) {
    if (k === sortKey) setAsc((v) => !v);
    else {
      setSortKey(k);
      setAsc(k === 'roll' || k === 'nome');
    }
  }

  function exportCsv() {
    downloadCsv(`pauta-${slug(`${turma.grade} ${turma.turma_name} ${turma.subject}`)}-${todayStr()}.csv`, [
      ['Nº', 'Nome', 'Processo', 'Presenças', 'Justificadas', 'Faltas', 'Assiduidade %', 'Situação'],
      ...rows.map((r) => [
        formatRoll(r.roll), r.aluno.nome, r.aluno.matricula, r.p, r.j, r.f, r.pct,
        r.critical ? 'Excesso de faltas (>25%)' : 'Regular',
      ]),
    ]);
  }

  const Th = ({ k, label, center }: { k: SortKey; label: string; center?: boolean }) => {
    const active = sortKey === k;
    const Icon = !active ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
    return (
      <th className={`py-3.5 px-3 font-extrabold ${center ? 'text-center' : ''}`} aria-sort={active ? (asc ? 'ascending' : 'descending') : 'none'}>
        <button onClick={() => toggleSort(k)} className={`inline-flex items-center gap-1 uppercase tracking-wider hover:text-brand-600 ${active ? 'text-brand-600' : ''}`}>
          {label}
          <Icon className="w-3 h-3" />
        </button>
      </th>
    );
  };

  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Donut p={totals.p} f={totals.f} j={totals.j} />
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Pauta de Assiduidade — {turma.grade} • {turma.turma_name} • {turma.subject}
            </h3>
            <p className="text-xs text-slate-500">
              {aulas.length} aula(s) registada(s) • {riskCount} aluno(s) com mais de 25% de faltas.
            </p>
            <div className="flex items-center gap-3 mt-1.5 text-[11px] font-bold">
              <span className="text-emerald-600">● P {totals.p}</span>
              <span className="text-amber-600">● J {totals.j}</span>
              <span className="text-rose-600">● F {totals.f}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar..."
              className="w-40 pl-8 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <button
            onClick={() => setOnlyRisk((v) => !v)}
            aria-pressed={onlyRisk}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
              onlyRisk ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-600 border-slate-200 hover:border-rose-300'
            }`}
          >
            Só em risco
          </button>
          <button onClick={exportCsv} className="px-3 py-2 rounded-xl text-xs font-bold bg-white text-slate-700 border border-slate-200 hover:border-brand-300 flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
          <button onClick={() => window.print()} className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 flex items-center gap-1.5">
            <Printer className="w-3.5 h-3.5" /> Imprimir
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-[11px] border-b border-slate-200">
              <Th k="roll" label="Nº" center />
              <Th k="nome" label="Nome / Processo" />
              <Th k="p" label="Presenças" center />
              <Th k="j" label="Justif." center />
              <Th k="f" label="Faltas" center />
              <Th k="pct" label="Assiduidade" center />
              <th className="py-3.5 px-4 font-extrabold text-right uppercase tracking-wider">Situação</th>
              <th className="py-3.5 px-3 print:hidden" aria-label="Ações" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {turma.alunos.length === 0 ? (
              <tr><td colSpan={8} className="py-8 text-center text-xs text-slate-500">Nenhum aluno inscrito nesta turma.</td></tr>
            ) : shown.length === 0 ? (
              <tr><td colSpan={8} className="py-8 text-center text-xs text-slate-500">Nenhum aluno corresponde aos filtros.</td></tr>
            ) : (
              shown.map((r) => (
                <tr key={r.aluno.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3.5 px-4 text-center font-mono font-extrabold text-xs text-brand-700">{formatRoll(r.roll)}</td>
                  <td className="py-3.5 px-3">
                    <p className="font-bold text-slate-900 text-sm">{r.aluno.nome}</p>
                    <p className="text-xs text-slate-500 font-mono">Proc: {r.aluno.matricula}</p>
                  </td>
                  <td className="py-3.5 px-3 text-center font-bold text-emerald-600">{r.p}</td>
                  <td className="py-3.5 px-3 text-center font-bold text-amber-600">{r.j}</td>
                  <td className="py-3.5 px-3 text-center font-bold text-rose-600">{r.f}</td>
                  <td className="py-3.5 px-3 text-center">
                    <div className="inline-flex items-center gap-2">
                      <div className="w-16 h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div className={`h-full ${pctColor(r.pct)}`} style={{ width: `${r.pct}%` }} />
                      </div>
                      <span className={`font-extrabold text-xs ${r.critical ? 'text-rose-600' : 'text-slate-800'}`}>{r.pct}%</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {r.critical ? (
                      <span className="inline-flex px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-rose-100 text-rose-700 border border-rose-200">Excesso Faltas (&gt;25%)</span>
                    ) : (
                      <span className="inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">Regular</span>
                    )}
                  </td>
                  <td className="py-3.5 px-3 text-right print:hidden">
                    <button
                      onClick={() => onRemoveStudent(r.aluno)}
                      aria-label={`Remover ${r.aluno.nome} da turma`}
                      title="Remover da turma"
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
