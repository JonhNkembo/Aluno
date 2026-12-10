export type Role = 'teacher' | 'student';
export type Grade = '7ª Classe' | '8ª Classe' | '9ª Classe';
export type Estado = 'P' | 'F' | 'J';

export interface Profile {
  id: string;
  role: Role;
  name: string;
  email: string;
  matricula: string | null;
}

export interface Aluno {
  id: string;
  nome: string;
  matricula: string;
}

export interface Turma {
  id: string;
  grade: Grade;
  turma_name: string;
  subject: string;
  shift: string;
  code: string;
  /** Sempre ordenados de A a Z: a posição na lista é o Nº da pauta. */
  alunos: Aluno[];
}

export interface Aula {
  id: string;
  data: string; // YYYY-MM-DD
  registos: Record<string, Estado>;
}

export interface StudentTurma {
  id: string;
  grade: Grade;
  turma_name: string;
  subject: string;
  shift: string;
  teacher_name: string;
  roll: number | null;
  sessions: { data: string; estado: Estado }[];
}
