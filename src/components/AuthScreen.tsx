'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  GraduationCap,
  Hash,
  KeyRound,
  Lock,
  Mail,
  Presentation,
  User,
  UserCheck,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './ToastProvider';
import { formatRoll, rpcErrorMessage } from '@/lib/utils';
import type { Role } from '@/lib/types';

const INPUT =
  'w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 transition';

function translateAuthError(msg: string) {
  if (/already registered/i.test(msg)) return 'Este email já está registado no sistema.';
  if (/at least 6/i.test(msg)) return 'A palavra-passe deve ter pelo menos 6 caracteres.';
  if (/rate limit/i.test(msg)) return 'Demasiadas tentativas. Aguarde um momento e tente de novo.';
  return msg;
}

export default function AuthScreen() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const showToast = useToast();

  const [role, setRole] = useState<Role>('teacher');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [matricula, setMatricula] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [classCode, setClassCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const roleLabel = role === 'teacher' ? 'Professor' : 'Aluno';
  const isStudentRegister = mode === 'register' && role === 'student';

  function changeRole(r: Role) {
    setRole(r);
    setError(null);
  }
  function changeMode(m: 'login' | 'register') {
    setMode(m);
    setError(null);
  }

  function goTo(r: Role) {
    router.replace(r === 'teacher' ? '/professor' : '/aluno');
    router.refresh();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();

      // ---------- ENTRAR ----------
      if (mode === 'login') {
        const { data, error: err } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (err || !data.user) {
          setError(`Credenciais inválidas para perfil de ${roleLabel}.`);
          return;
        }
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', data.user.id)
          .single();

        if (!profile || profile.role !== role) {
          await supabase.auth.signOut();
          setError(`Credenciais inválidas para perfil de ${roleLabel}.`);
          return;
        }
        goTo(profile.role as Role);
        return;
      }

      // ---------- CRIAR CONTA ----------
      if (!name.trim()) {
        setError('Por favor, informe o seu nome completo.');
        return;
      }

      const code = classCode.trim().toUpperCase();
      if (role === 'student') {
        const { data: valido } = await supabase.rpc('codigo_valido', { p_code: code });
        if (!valido) {
          setError(`Código de turma "${code}" não encontrado. Peça o código ao professor.`);
          return;
        }
      }

      const { data, error: signErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            role,
            name: name.trim(),
            matricula: role === 'student' ? matricula.trim() : null,
          },
        },
      });

      if (signErr) {
        setError(translateAuthError(signErr.message));
        return;
      }
      if (data.user && data.user.identities?.length === 0) {
        setError('Este email já está registado no sistema.');
        return;
      }
      if (!data.session) {
        // Confirmação de email ativa no Supabase
        showToast('Conta criada! Confirme o seu email e depois entre na conta.', 'info');
        changeMode('login');
        return;
      }

      if (role === 'teacher') {
        showToast('Conta de professor criada com sucesso!');
      } else {
        const { data: res, error: joinErr } = await supabase.rpc('join_turma', { p_code: code });
        if (joinErr) {
          showToast(rpcErrorMessage(joinErr.message), 'error');
        } else {
          showToast(
            `Inscrito na ${res.grade} (${res.turma_name}) • Nº ${formatRoll(res.roll)} na pauta!`
          );
        }
      }
      goTo(role);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-gradient-to-br from-slate-50 via-indigo-50/50 to-slate-100">
      <header className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex items-center">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-brand-600 text-white flex items-center justify-center shadow-lg shadow-brand-600/25">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <span className="text-2xl font-extrabold tracking-tight text-slate-900">
              Falta<span className="text-brand-600">Aluno</span>
            </span>
            <p className="text-xs text-slate-500 font-medium hidden sm:block">
              1º Ciclo do Ensino Secundário • 7ª, 8ª e 9ª Classe
            </p>
          </div>
        </div>
      </header>

      <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center my-auto">
        {/* Apresentação */}
        <div className="lg:col-span-5 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-100 text-brand-700 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-brand-600 animate-pulse" />
            Organização Alfabética Automática (A–Z)
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
            Chamadas por <span className="text-brand-600">Classe e Turma</span> em segundos.
          </h1>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
            Professores organizam as suas turmas da <strong>7ª, 8ª e 9ª Classe</strong> e geram códigos
            únicos. Quando os alunos acedem à turma, a pauta organiza-se automaticamente por{' '}
            <strong>ordem alfabética</strong>.
          </p>

          <div className="bg-white p-5 rounded-3xl border border-indigo-100 shadow-md space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Como funciona</span>
            <ol className="text-xs text-slate-600 leading-relaxed space-y-2 list-decimal list-inside">
              <li>O professor cria a turma e recebe um código (ex: <code className="text-brand-700 font-bold">7A-4821</code>).</li>
              <li>O aluno cria a conta com esse código e entra na pauta, já ordenado de A a Z.</li>
              <li>O professor faz a chamada e o aluno acompanha as suas faltas no portal.</li>
            </ol>
          </div>
        </div>

        {/* Formulário */}
        <div className="lg:col-span-7">
          <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 p-6 sm:p-8">
            <div className="mb-6">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                1. Selecione o seu perfil
              </label>
              <div className="grid grid-cols-2 gap-3 p-1.5 bg-slate-100 rounded-2xl">
                <button
                  type="button"
                  onClick={() => changeRole('teacher')}
                  className={`py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition ${
                    role === 'teacher' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Presentation className="w-4 h-4" />
                  Sou Professor
                </button>
                <button
                  type="button"
                  onClick={() => changeRole('student')}
                  className={`py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition ${
                    role === 'student' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  Sou Aluno
                </button>
              </div>
            </div>

            <div className="flex border-b border-slate-200 mb-6">
              <button
                type="button"
                onClick={() => changeMode('login')}
                className={`pb-3 px-4 text-sm border-b-2 transition ${
                  mode === 'login'
                    ? 'font-bold border-brand-600 text-brand-600'
                    : 'font-semibold border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Entrar na Conta
              </button>
              <button
                type="button"
                onClick={() => changeMode('register')}
                className={`pb-3 px-4 text-sm border-b-2 transition ${
                  mode === 'register'
                    ? 'font-bold border-brand-600 text-brand-600'
                    : 'font-semibold border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Criar Nova Conta
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Nome Completo (Usado na Ordem Alfabética)
                  </label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                      <User className="w-4 h-4" />
                    </span>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Ex: António Manuel Domingos"
                      className={INPUT}
                    />
                  </div>
                </div>
              )}

              {isStudentRegister && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Nº de Processo / Matrícula</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                      <Hash className="w-4 h-4" />
                    </span>
                    <input
                      type="text"
                      required
                      value={matricula}
                      onChange={(e) => setMatricula(e.target.value)}
                      placeholder="Ex: 20260412"
                      className={INPUT}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Email</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                    <Mail className="w-4 h-4" />
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seu.email@escola.ao"
                    className={INPUT}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Palavra-passe (Senha)</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={INPUT}
                  />
                </div>
              </div>

              {isStudentRegister && (
                <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-2xl">
                  <label className="text-xs font-bold text-brand-900 mb-1 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-brand-600" />
                    Código da Turma (Fornecido pelo Professor)
                  </label>
                  <p className="text-xs text-slate-500 mb-2">
                    Ao entrar, o seu nome será inserido automaticamente na posição alfabética correta da pauta.
                  </p>
                  <input
                    type="text"
                    required
                    value={classCode}
                    onChange={(e) => setClassCode(e.target.value)}
                    placeholder="Ex: 7A-4821 ou 8B-1370"
                    className="w-full px-4 py-2.5 bg-white border border-indigo-200 rounded-xl text-sm font-mono font-bold uppercase tracking-wider text-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3.5 px-5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl shadow-md shadow-brand-600/20 transition flex items-center justify-center gap-2 mt-2"
              >
                {loading ? (
                  <span>A processar…</span>
                ) : mode === 'login' ? (
                  <>
                    <span>Entrar como {roleLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : role === 'student' ? (
                  <>
                    <span>Cadastrar e Entrar na Turma</span>
                    <UserCheck className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <span>Criar Conta de Professor</span>
                    <Presentation className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </main>

      <footer className="w-full text-center py-4 text-xs text-slate-400">
        &copy; 2026 FaltaAluno — Sistema de Controlo de Assiduidade Escolar (7ª, 8ª e 9ª Classe).
      </footer>
    </div>
  );
}
