'use client';

import { attendancePct, formatRoll, isCritical } from '@/lib/utils';
import type { Aula, Turma } from '@/lib/types';

export default function ReportPanel({ turma, aulas }: { turma: Turma; aulas: Aula[] }) {
  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-extrabold text-slate-900">Pauta Consolidada de Assiduidade (Ordem A–Z)</h3>
          <p className="text-xs text-slate-500">
            Estudantes com mais de 25% de faltas recebem alerta de risco de reprovação por frequência.
          </p>
        </div>
        <span className="text-xs font-bold bg-indigo-50 text-brand-700 px-3 py-1.5 rounded-xl self-start">
          {aulas.length} Aula(s) Registada(s)
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider border-b border-slate-200">
              <th className="py-3.5 px-4 font-extrabold text-center w-14">Nº</th>
              <th className="py-3.5 px-4 font-extrabold">Nome Completo / Processo</th>
              <th className="py-3.5 px-3 font-extrabold text-center">Presenças</th>
              <th className="py-3.5 px-3 font-extrabold text-center">Justif.</th>
              <th className="py-3.5 px-3 font-extrabold text-center">Faltas</th>
              <th className="py-3.5 px-4 font-extrabold text-center">Assiduidade</th>
              <th className="py-3.5 px-5 font-extrabold text-right">Situação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {turma.alunos.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                  Nenhum aluno inscrito nesta turma.
                </td>
              </tr>
            ) : (
              turma.alunos.map((a, idx) => {
                let p = 0, f = 0, j = 0;
                aulas.forEach((aula) => {
                  const mark = aula.registos[a.id];
                  if (mark === 'P') p++;
                  else if (mark === 'F') f++;
                  else if (mark === 'J') j++;
                });
                const pct = attendancePct(p, f, j);
                const critical = isCritical(pct);

                return (
                  <tr key={a.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3.5 px-4 text-center font-mono font-extrabold text-xs text-brand-700">
                      {formatRoll(idx + 1)}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-slate-900 text-sm">{a.nome}</p>
                      <p className="text-xs text-slate-500 font-mono">Proc: {a.matricula}</p>
                    </td>
                    <td className="py-3.5 px-3 text-center font-bold text-emerald-600">{p}</td>
                    <td className="py-3.5 px-3 text-center font-bold text-amber-600">{j}</td>
                    <td className="py-3.5 px-3 text-center font-bold text-rose-600">{f}</td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="inline-flex items-center gap-2">
                        <div className="w-16 h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${critical ? 'bg-rose-500' : pct < 85 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className={`font-extrabold text-xs ${critical ? 'text-rose-600' : 'text-slate-800'}`}>
                          {pct}%
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {critical ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-rose-100 text-rose-700 border border-rose-200">
                          Excesso Faltas (&gt;25%)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700">
                          Regular
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
