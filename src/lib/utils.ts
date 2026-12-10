import type { Grade } from './types';

export const GRADES: Grade[] = ['7ª Classe', '8ª Classe', '9ª Classe'];

/** Remove acentos e maiúsculas para ordenar "Ângela" junto de "Angela". */
export function normalizeName(s: string) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Ordem alfabética (A–Z). Usa a mesma regra da função SQL
 * (unaccent + lower, ordem por código de caractere + matrícula),
 * para o Nº da pauta ser igual no painel do professor e do aluno.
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
  return name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const formatRoll = (n: number) => String(n).padStart(2, '0');
export const formatDatePt = (iso: string) => iso.split('-').reverse().join('/');

export function attendancePct(p: number, f: number, j: number) {
  const total = p + f + j;
  return total === 0 ? 100 : Math.round(((p + j) / total) * 100);
}

/** Mais de 25% de faltas = risco de reprovação por frequência. */
export const isCritical = (pct: number) => 100 - pct > 25;

export const randomSuffix = () => Math.floor(1000 + Math.random() * 9000);

export function generateTurmaCode(grade: string, turmaName: string, suffix: number) {
  const gradeNum = grade.replace(/\D/g, '') || '7';
  const clean = turmaName.replace(/turma/i, '').trim().toUpperCase();
  const letter = clean ? clean.charAt(0).replace(/[^A-Z0-9]/g, 'T') : 'A';
  return `${gradeNum}${letter}-${suffix}`;
}

/** Traduz os erros levantados pelas funções SQL (raise exception). */
export function rpcErrorMessage(message?: string) {
  if (!message) return 'Ocorreu um erro. Tente novamente.';
  if (message.includes('CODIGO_INVALIDO')) return 'Código inválido ou inexistente.';
  if (message.includes('MATRICULA_EM_USO')) return 'Este nº de processo já pertence a outra conta.';
  if (message.includes('SEM_PERMISSAO')) return 'Não tem permissão para esta operação.';
  if (message.includes('APENAS_ALUNOS')) return 'Apenas contas de aluno podem entrar numa turma por código.';
  return 'Ocorreu um erro. Tente novamente.';
}
