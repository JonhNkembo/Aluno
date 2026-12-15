import type { Grade } from './types';

export const GRADES: Grade[] = ['7ª Classe', '8ª Classe', '9ª Classe'];

export const STATUS_LABEL = { P: 'Presente', F: 'Falta', J: 'Justificada' } as const;

/** Remove acentos e maiúsculas para ordenar "Ângela" junto de "Angela". */
export function normalizeName(s: string) {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/**
 * Ordem alfabética (A–Z). Mesma regra da função SQL (unaccent + lower, por código de
 * caractere + matrícula): o Nº da pauta é igual no painel do professor e do aluno.
 */
export function sortAlfabetico<T extends { nome: string; matricula?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const na = normalizeName(a.nome);
    const nb = normalizeName(b.nome);
    if (na < nb) return -1;
    if (na > nb) return 1;
    const ma = a.matricula ?? '';
    const mb = b.matricula ?? '';
    return ma < mb ? -1 : ma > mb ? 1 : 0;
  });
}

export function getInitials(name: string) {
  return name.split(' ').filter(Boolean).map((n) => n[0]).slice(0, 2).join('').toUpperCase();
}

export function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function shiftDate(iso: string, delta: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export const formatRoll = (n: number) => String(n).padStart(2, '0');
export const formatDatePt = (iso: string) => iso.split('-').reverse().join('/');

export function weekdayPt(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][new Date(y, m - 1, d).getDay()];
}

export function formatDateTimePt(ts: string) {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(
    d.getHours()
  ).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function attendancePct(p: number, f: number, j: number) {
  const total = p + f + j;
  return total === 0 ? 100 : Math.round(((p + j) / total) * 100);
}

/** Mais de 25% de faltas = risco de reprovação por frequência. */
export const isCritical = (pct: number) => 100 - pct > 25;
export const pctColor = (pct: number) => (isCritical(pct) ? 'bg-rose-500' : pct < 85 ? 'bg-amber-500' : 'bg-emerald-500');

// ---------- Códigos de turma (aleatórios, gerados com crypto) ----------
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 símbolos, sem 0/O/1/I

export function randomSuffix(len = 6) {
  const arr = new Uint32Array(len);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => CODE_ALPHABET[n % CODE_ALPHABET.length]).join('');
}

export function generateTurmaCode(grade: string, turmaName: string, suffix: string = randomSuffix()) {
  const gradeNum = grade.replace(/\D/g, '') || '7';
  const clean = turmaName.replace(/turma/i, '').trim().toUpperCase();
  const letter = clean ? clean.charAt(0).replace(/[^A-Z0-9]/g, 'T') : 'A';
  return `${gradeNum}${letter}-${suffix}`;
}

// ---------- Palavra-passe ----------
export function passwordChecks(pw: string) {
  return {
    len: pw.length >= 8,
    letter: /[A-Za-z]/.test(pw),
    digit: /\d/.test(pw),
  };
}
export const passwordOk = (pw: string) => {
  const c = passwordChecks(pw);
  return c.len && c.letter && c.digit;
};
/** 0 a 4 */
export function passwordScore(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[A-Za-z]/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(s, 4);
}

// ---------- CSV (protegido contra injeção de fórmulas no Excel) ----------
export function csvCell(v: string | number) {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function slug(s: string) {
  return normalizeName(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// ---------- Erros ----------
export function rpcErrorMessage(message?: string) {
  if (!message) return 'Ocorreu um erro. Tente novamente.';
  if (message.includes('MATRICULA_EM_USO'))
    return 'Este nº de processo já existe com outro nome. Fale com o seu professor.';
  if (message.includes('SEM_PERMISSAO')) return 'Não tem permissão para esta operação.';
  if (message.includes('APENAS_ALUNOS')) return 'Apenas contas de aluno podem entrar numa turma por código.';
  if (message.includes('DATA_INVALIDA')) return 'Data inválida: não pode ser futura nem com mais de 2 anos.';
  if (message.includes('DADOS_INVALIDOS')) return 'Dados inválidos.';
  if (message.includes('check constraint')) return 'Dados inválidos: verifique os tamanhos dos campos.';
  return 'Ocorreu um erro. Tente novamente.';
}

export function joinErrorMessage(erro: string, code?: string) {
  switch (erro) {
    case 'CODIGO_INVALIDO':
      return `Código${code ? ` "${code}"` : ''} inválido ou inexistente.`;
    case 'MUITAS_TENTATIVAS':
      return 'Demasiadas tentativas falhadas. Aguarde 10 minutos e tente de novo.';
    case 'TURMA_FECHADA':
      return 'Esta turma não está a aceitar novas inscrições. Fale com o professor.';
    default:
      return 'Não foi possível entrar na turma.';
  }
}
