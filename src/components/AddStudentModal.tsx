'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { UserPlus, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './ToastProvider';
import { rpcErrorMessage } from '@/lib/utils';

interface Props {
  open: boolean;
  turmaId: string | null;
  onClose: () => void;
  onAdded: (alunoId: string, jaInscrito: boolean) => void;
}

const FIELD =
  'w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600';

export default function AddStudentModal({ open, turmaId, onClose, onAdded }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const showToast = useToast();

  const [nome, setNome] = useState('');
  const [matricula, setMatricula] = useState('');
  const [email, setEmail] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setNome('');
      setMatricula('');
      setEmail('');
    }
  }, [open]);

  if (!open || !turmaId) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    const { data, error } = await supabase.rpc('add_aluno_to_turma', {
      p_turma: turmaId,
      p_nome: nome.trim(),
      p_matricula: matricula.trim(),
      p_email: email.trim().toLowerCase() || null,
    });
    setSaving(false);

    if (error) {
      showToast(rpcErrorMessage(error.message), 'error');
      return;
    }
    onAdded(data.aluno_id, data.ja_inscrito);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl fade-in space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">Inscrever Aluno</h3>
              <p className="text-xs text-slate-500">Será organizado automaticamente por ordem alfabética (A–Z).</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Nome Completo do Estudante *</label>
            <input
              type="text"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: Carlos Alberto João"
              className={FIELD}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Nº de Processo / Matrícula *</label>
            <input
              type="text"
              required
              value={matricula}
              onChange={(e) => setMatricula(e.target.value)}
              placeholder="Ex: 20260912"
              className={FIELD}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Email (Opcional)</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aluno@escola.ao"
              className={FIELD}
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-bold rounded-xl shadow-md transition"
            >
              {saving ? 'A adicionar…' : 'Adicionar à Pauta'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
