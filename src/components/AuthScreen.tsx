'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle, ArrowRight, Check, Eye, EyeOff, GraduationCap, Hash, KeyRound,
  Lock, Mail, Presentation, ShieldCheck, User, UserCheck,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { useToast } from './ToastProvider';
import {
  formatRoll, joinErrorMessage, passwordChecks, passwordOk, passwordScore, rpcErrorMessage,
} from '@/lib/utils';
import type { Role } from '@/lib/types';

const INPUT =
  'w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 transition';

const MAX_FAILS = 5;
const LOCK_SECONDS = 30;

function translateAuthError(msg: string, role: Role) {
  if (/already registered/i.test(msg)) return 'Este email já está registado no sistema.';
  if (/at least/i.test(msg) || /weak/i.test(msg)) return 'Palavra-passe demasiado fraca. Use 8+ caracteres com letras e números.';
  if (/rate limit/i.test(msg)) return 'Demasiadas tentativas. Aguarde um momento e tente de novo.';
  if (/database error/i.test(msg) && role === 'teacher') return 'Código de convite de professor inválido.';
  return 'Não foi possível criar a conta. Verifique os dados e tente de novo.';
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
  const [showPw, setShowPw] = useState(false);
  const [classCode, setClassCode] = useState('');
  const [invite, setInvite] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Bloqueio temporário após várias tentativas de login falhadas
  const [fails, setFails] = useState(0);
  const [lockLeft, setLockLeft] = useState(0);

  useEffect(() => {
    if (lockLeft <= 0) return;
    const id = setInterval(() => setLockLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [lockLeft]);

  const roleLabel = role === 'teacher' ? 'Professor' : 'Aluno';
  const isRegister = mode === 'register';
  const isStudentRegister = isRegister && role === 'student';
  const isTeacherRegister = isRegister && role === 'teacher';
  const checks = passwordChecks(password);
  const score = passwordScore(password);
  const locked = lockLeft > 0;

  function changeRole(r: Role) { setRole(r); setError(null); }
  function changeMode(m: 'login' | 'register') { setMode(m); setError(null); }

  function goTo(r: Role) {
    router.replace(r === 'teacher' ? '/professor' : '/aluno');
    router.refresh();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (locked) return;
    setError(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();

      // ---------- ENTRAR ----------
      if (!isRegister) {
        const { data, error: err } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        let ok = !err && !!data.user;
        let profileRole: string | null = null;

        if (ok && data.user) {
          const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).single();
          profileRole = profile?.role ?? null;
          if (profileRole !== role) {
            await supabase.auth.signOut();
            ok = false;
          }
        }

        if (!ok) {
          const n = fails + 1;
          setFails(n);
          if (n >= MAX_FAILS) {
            setLockLeft(LOCK_SECONDS);
            setFails(0);
            setError(`Demasiadas tentativas falhadas. Aguarde ${LOCK_SECONDS}s.`);
          } else {
            setError(`Credenciais inválidas para perfil de ${roleLabel}.`);
          }
          return;
        }
        setFails(0);
        goTo(role);
        return;
      }

      // ---------- CRIAR CONTA ----------
      if (!name.trim() || name.trim().length < 2) {
        setError('Por favor, informe o seu nome completo.');
        return;
      }
      if (!passwordOk(password)) {
        setError('A palavra-passe deve ter pelo menos 8 caracteres, com letras e números.');
        return;
      }

      const code = classCode.trim().toUpperCase();

      const { data, error: signErr } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            role,
            name: name.trim(),
            matricula: role === 'student' ? matricula.trim() : null,
            invite: role === 'teacher' ? invite.trim() : undefined,
          },
        },
      });

      if (signErr) {
        setError(translateAuthError(signErr.message, role));
        return;
      }
      if (data.user && data.user.identities?.length === 0) {
        setError('Este email já está registado no sistema.');
        return;
      }
      if (!data.session) {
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
        } else if (res?.erro) {
          showToast(`Conta criada, mas: ${joinErrorMessage(res.erro, code)} Tente de novo no seu painel.`, 'error');
        } else {
          showToast(`Inscrito na ${res.grade} (${res.turma_name}) • Nº ${formatRoll(res.roll)} na pauta!`);
        }
      }
      goTo(role);
    } finally {
      setLoading(false);
    }
  }

  const meterColors = ['bg-slate-200', 'bg-rose-500', 'bg-amber-500', 'bg-emerald-400', 'bg-emerald-600'];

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
        <div className="lg:col-span-5 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-100 text-brand-700 text-xs font-bold">
            <span className="w-2 h-2 rounded-full bg-brand-600 animate-pulse" />
            Organização Alfabética Automática (A–Z)
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight">
            Chamadas por <span className="text-brand-600">Classe e Turma</span> em segundos.
          </h1>
          <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
            Professores organizam as suas turmas da <strong>7ª, 8ª e 9ª Classe</strong> e geram códigos únicos. Quando
            os alunos acedem à turma, a pauta organiza-se automaticamente por <strong>ordem alfabética</strong>.
          </p>

          <div className="bg-white p-5 rounded-3xl border border-indigo-100 shadow-md space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-600">Como funciona</span>
            <ol className="text-xs text-slate-600 leading-relaxed space-y-2 list-decimal list-inside">
              <li>O professor cria a turma e recebe um código (ex: <code className="text-brand-700 font-bold">7A-K3M9QX</code>).</li>
              <li>O aluno cria a conta com esse código e entra na pauta, já ordenado de A a Z.</li>
              <li>O professor faz a chamada e o aluno acompanha as suas faltas, ao vivo.</li>
            </ol>
          </div>

          <div className="flex items-start gap-2.5 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>Os dados de cada aluno só são visíveis ao próprio e ao professor da turma.</span>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/60 border border-slate-100 p-6 sm:p-8">
            <div className="mb-6">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                1. Selecione o seu perfil
              </label>
              <div className="grid grid-cols-2 gap-3 p-1.5 bg-slate-100 rounded-2xl">
                {(['teacher', 'student'] as Role[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => changeRole(r)}
                    className={`py-3 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition ${
                      role === r ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r === 'teacher' ? <Presentation className="w-4 h-4" /> : <GraduationCap className="w-4 h-4" />}
                    {r === 'teacher' ? 'Sou Professor' : 'Sou Aluno'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex border-b border-slate-200 mb-6">
              {(['login', 'register'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => changeMode(m)}
                  className={`pb-3 px-4 text-sm border-b-2 transition ${
                    mode === m
                      ? 'font-bold border-brand-600 text-brand-600'
                      : 'font-semibold border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {m === 'login' ? 'Entrar na Conta' : 'Criar Nova Conta'}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" autoComplete="on">
              {isRegister && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Nome Completo (Usado na Ordem Alfabética)</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400"><User className="w-4 h-4" /></span>
                    <input type="text" required maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex: António Manuel Domingos" className={INPUT} />
                  </div>
                </div>
              )}

              {isStudentRegister && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">Nº de Processo / Matrícula</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400"><Hash className="w-4 h-4" /></span>
                    <input type="text" required maxLength={30} value={matricula} onChange={(e) => setMatricula(e.target.value)} placeholder="Ex: 20260412" className={INPUT} />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Email</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400"><Mail className="w-4 h-4" /></span>
                  <input type="email" required maxLength={160} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu.email@escola.ao" className={INPUT} />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Palavra-passe (Senha)</label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400"><Lock className="w-4 h-4" /></span>
                  <input
                    type={showPw ? 'text' : 'password'}
                    required
                    minLength={isRegister ? 8 : undefined}
                    maxLength={72}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`${INPUT} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label={showPw ? 'Esconder palavra-passe' : 'Mostrar palavra-passe'}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-700"
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {isRegister && (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex gap-1">
                      {[1, 2, 3, 4].map((i) => (
                        <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${score >= i ? meterColors[score] : 'bg-slate-200'}`} />
                      ))}
                    </div>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                      {[
                        [checks.len, '8+ caracteres'],
                        [checks.letter, 'Letras'],
                        [checks.digit, 'Números'],
                      ].map(([ok, label]) => (
                        <li key={label as string} className={`flex items-center gap-1 font-semibold ${ok ? 'text-emerald-600' : 'text-slate-400'}`}>
                          <Check className="w-3 h-3" /> {label as string}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {isTeacherRegister && (
                <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl">
                  <label className="text-xs font-bold text-amber-900 mb-1 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-600" />
                    Código de Convite de Professor
                  </label>
                  <p className="text-xs text-slate-500 mb-2">Fornecido pela direção da escola. Só professores autorizados podem criar conta.</p>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={invite}
                    onChange={(e) => setInvite(e.target.value)}
                    autoComplete="off"
                    className="w-full px-4 py-2.5 bg-white border border-amber-200 rounded-xl text-sm font-mono font-bold uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              )}

              {isStudentRegister && (
                <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-2xl">
                  <label className="text-xs font-bold text-brand-900 mb-1 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-brand-600" />
                    Código da Turma (Fornecido pelo Professor)
                  </label>
                  <p className="text-xs text-slate-500 mb-2">Ao entrar, o seu nome será inserido automaticamente na posição alfabética correta da pauta.</p>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    value={classCode}
                    onChange={(e) => setClassCode(e.target.value)}
                    placeholder="Ex: 7A-K3M9QX"
                    autoComplete="off"
                    className="w-full px-4 py-2.5 bg-white border border-indigo-200 rounded-xl text-sm font-mono font-bold uppercase tracking-wider text-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-600"
                  />
                </div>
              )}

              {error && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || locked}
                className="w-full py-3.5 px-5 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl shadow-md shadow-brand-600/20 transition flex items-center justify-center gap-2 mt-2"
              >
                {locked ? (
                  <span>Bloqueado por {lockLeft}s</span>
                ) : loading ? (
                  <span>A processar…</span>
                ) : !isRegister ? (
                  <><span>Entrar como {roleLabel}</span><ArrowRight className="w-4 h-4" /></>
                ) : role === 'student' ? (
                  <><span>Cadastrar e Entrar na Turma</span><UserCheck className="w-4 h-4" /></>
                ) : (
                  <><span>Criar Conta de Professor</span><Presentation className="w-4 h-4" /></>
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
