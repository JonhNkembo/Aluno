'use client';

import { useEffect, useMemo, useState } from 'react';
import { History, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatDatePt, formatDateTimePt, STATUS_LABEL } from '@/lib/utils';
import type { AuditRow } from '@/lib/types';

const CHIP = {
  P: 'bg-emerald-100 text-emerald-800',
  F: 'bg-rose-100 text-rose-800',
  J: 'bg-amber-100 text-amber-800',
} as const;

export default function AuditModal({ open, turmaId, onClose }: { open: boolean; turmaId: string | null; onClose: () => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<AuditRow[] | null>(null);

  useEffect(() => {
    if (!open || !turmaId) return;
    setRows(null);
    supabase
      .from('auditoria')
      .select('id, aluno_nome, data, estado_anterior, estado_novo, criado_em')
      .eq('turma_id', turmaId)
      .order('criado_em', { ascending: false })
      .limit(100)
      .then(({ data }) => setRows((data ?? []) as AuditRow[]));
  }, [open, turmaId, supabase]);

  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 print:hidden" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl fade-in">
        <div className="flex items-center justify-between p-6 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-brand-600 flex items-center justify-center">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">Histórico de alterações</h3>
              <p className="text-xs text-slate-500">Mudanças feitas em chamadas já guardadas (últimas 100).</p>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center" aria-label="Fechar">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 pt-4 space-y-2">
          {rows === null ? (
            <p className="text-xs text-slate-500 text-center py-6">A carregar…</p>
          ) : rows.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">Ainda não há alterações a chamadas guardadas.</p>
          ) : (
            rows.map((r) => (
              <div key={r.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/60 text-xs flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{r.aluno_nome}</p>
                  <p className="text-slate-500">Aula de {formatDatePt(r.data)} • alterado em {formatDateTimePt(r.criado_em)}</p>
                </div>
                <div className="flex items-center gap-1.5 font-bold">
                  {r.estado_anterior && (
                    <span className={`px-2 py-0.5 rounded-md ${CHIP[r.estado_anterior]}`}>{STATUS_LABEL[r.estado_anterior]}</span>
                  )}
                  <span className="text-slate-400">→</span>
                  <span className={`px-2 py-0.5 rounded-md ${CHIP[r.estado_novo]}`}>{STATUS_LABEL[r.estado_novo]}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
