# FaltaAluno — Next.js + Supabase

Controlo de assiduidade do 1º Ciclo (7ª, 8ª e 9ª Classe). Professores criam turmas com código,
alunos entram pelo código e a pauta fica sempre em ordem alfabética (A–Z).

Baseado no modelo `faltaaluno_controlo_de_faltas_educacional.html` (mesmo visual e fluxo), agora com
base de dados real e autenticação no Supabase.

## 1. Criar o projeto no Supabase

1. Crie um projeto em <https://supabase.com>.
2. Abra **SQL Editor → New query**, cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Em **Authentication → Providers → Email**, desative **Confirm email** (recomendado para começar:
   o aluno entra na turma logo após criar a conta). Se deixar ativo, o utilizador confirma o email
   e depois entra normalmente; o aluno usa então o campo "Entrar numa Nova Turma" com o código.
4. Em **Project Settings → API**, copie a *Project URL* e a chave *anon public*.

## 2. Executar localmente

```bash
cp .env.example .env.local     # preencha URL e chave anon
npm install
npm run dev                    # http://localhost:3000
```

## 3. Publicar (Vercel)

Importe o repositório na Vercel e defina as variáveis `NEXT_PUBLIC_SUPABASE_URL` e
`NEXT_PUBLIC_SUPABASE_ANON_KEY`. Em **Supabase → Authentication → URL Configuration**, adicione o
domínio da Vercel em *Site URL*.

## Estrutura

```
supabase/schema.sql          tabelas, RLS e funções (RPC)
middleware.ts                renova a sessão e protege /professor e /aluno
src/app/                     páginas (/, /professor, /aluno)
src/components/              AuthScreen, TeacherDashboard, AttendancePanel, ReportPanel,
                             CreateTurmaModal, AddStudentModal, StudentDashboard, ...
src/lib/                     clientes Supabase, tipos e utilitários
```

## Modelo de dados

| Tabela       | Função                                                          |
|--------------|-----------------------------------------------------------------|
| `profiles`   | conta (professor/aluno), criada por trigger no registo          |
| `turmas`     | classe, turma, disciplina, turno e código único                 |
| `alunos`     | lista de alunos (pode existir sem conta, se inscrito à mão)     |
| `matriculas` | inscrição aluno ↔ turma                                         |
| `aulas`      | uma chamada por turma e por dia                                 |
| `presencas`  | P / F / J por aluno em cada aula                                |

O Nº da pauta não é guardado: calcula-se pela posição na ordem alfabética, por isso atualiza-se
sozinho quando entra um novo aluno.

## Diferenças em relação ao modelo HTML

- Palavras-passe e sessões passam a ser geridas pelo Supabase Auth (mínimo 6 caracteres).
- Removidos os botões de demonstração e "Repor Dados Demo" (precisavam de `localStorage`).
- Alunos inscritos à mão não têm palavra-passe fixa: se o aluno criar conta depois com o **mesmo
  nº de processo**, a conta liga-se automaticamente ao registo que o professor criou.

## Pontos a ter em conta

- Qualquer pessoa pode criar conta de **professor**. Para restringir, retire a opção do ecrã de
  registo e crie professores manualmente no Supabase (Authentication → Users, com
  `raw_user_meta_data` `{"role":"teacher","name":"..."}`).
- Os nº de processo são fáceis de adivinhar; um aluno mal-intencionado poderia reclamar o registo
  de outro. Se isso for um risco na sua escola, peça ao professor para confirmar os alunos.
