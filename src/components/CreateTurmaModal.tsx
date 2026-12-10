'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { FolderPlus, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './ToastProvider';
import { GRADES, generateTurmaCode, randomSuffix } from '@/lib/utils';
import type { Grade } from '@/lib/types';

interface Props {
  open: boolean;
  defaultGrade: Grade;
  teacherId: string;
  onClose: () => void;
  onCreated: (id: string, grade: Grade, turmaName: string, code: string) => void;
}

const FIELD =
  'w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600';

export default function CreateTurmaModal({ open, defaultGrade, teacherId, onClose, onCreated }: Props) {
  const supabase = useMemo(() => createClient(), []);
  const showToast = useToast();

  const [grade, setGrade] = useState<Grade>(defaultGrade);
  const [turmaName, setTurmaName] = useState('Turma A');
  const [subject, setSubject] = useState('');
  const [shift, setShift] = useState('');
  const [suffix, setSuffix] = useState(randomSuffix());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setGrade(defaultGrade);
      setTurmaName('Turma A');
      setSubject('');
      setShift('');
      setSuffix(randomSuffix());
    }
  }, [open, defaultGrade]);

  if (!open) return null;

  const previewCode = generateTurmaCode(grade, turmaName, suffix);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const name = turmaName.trim();
    const subj = subject.trim();
    if (!name || !subj) return;

    setSaving(true);
    let sfx = suffix;

    for (let attempt = 0; attempt < 5; attempt++) {
      const code = generateTurmaCode(grade, name, sfx);
      const { data, error } = await supabase
        .from('turmas')
        .insert({
          teacher_id: teacherId,
          grade,
          turma_name: name,
          subject: subj,
          shift: shift.trim() || 'Turno Regular',
          code,
        })
        .select('id')
        .single();

      if (!error && data) {
        setSaving(false);
        onCreated(data.id, grade, name, code);
        return;
      }
      if (error?.code === '23505') {
        // Código já existe: gera outro e tenta de novo
        sfx = randomSuffix();
        setSuffix(sfx);
        continue;
      }
      showToast('Não foi possível criar a turma. Tente novamente.', 'error');
      break;
    }
    setSaving(false);
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl fade-in space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-brand-600 flex items-center justify-center">
              <FolderPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">Adicionar Nova Turma</h3>
              <p className="text-xs text-slate-500">Gera um código automático para os alunos entrarem.</p>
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Classe *</label>
              <select
                value={grade}
                onChange={(e) => setGrade(e.target.value as Grade)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Identificação da Turma *</label>
              <input
                type="text"
                required
                value={turmaName}
                onChange={(e) => setTurmaName(e.target.value)}
                placeholder="Ex: Turma A"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Disciplina *</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ex: Matemática, Língua Portuguesa, Física, TIC..."
              className={FIELD}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">Turno e Sala</label>
            <input
              type="text"
              value={shift}
              onChange={(e) => setShift(e.target.value)}
              placeholder="Ex: Turno da Manhã • Sala 06"
              className={FIELD}
            />
          </div>

          <div className="p-3.5 bg-indigo-50/80 rounded-2xl border border-indigo-100 flex items-center justify-between">
            <span className="text-xs font-bold text-brand-900">Código Automático da Turma:</span>
            <span className="font-mono font-extrabold text-sm text-brand-700 bg-white px-3 py-1 rounded-lg border border-indigo-200">
              {previewCode}
            </span>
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
              className="flex-1 py-2.5 px-4 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-bold rounded-xl shadow-md shadow-brand-600/20 transition"
            >
              {saving ? 'A criar…' : 'Criar Turma'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
