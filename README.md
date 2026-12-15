# FaltaAluno v2 — Next.js + Supabase

Controlo de assiduidade do 1º Ciclo (7ª, 8ª e 9ª Classe): professores criam turmas com código, alunos
entram pelo código e a pauta fica sempre em ordem alfabética (A–Z).

## 1. Configurar o Supabase

1. Crie um projeto em <https://supabase.com>.
2. **SQL Editor → New query**: cole `supabase/schema.sql` e execute (também serve para atualizar a v1).
3. Obtenha o **código de convite de professor** (gerado aleatoriamente):
   ```sql
   select valor from public.config where chave = 'teacher_invite_code';
   -- para mudar:
   update public.config set valor = 'NOVO-CODIGO' where chave = 'teacher_invite_code';
   ```
   Entregue-o só aos professores autorizados. Sem ele ninguém cria conta de professor.
4. **Authentication → Providers → Email**: desative *Confirm email* para entrada imediata (ou deixe ativo
   e os utilizadores confirmam o email). Em **Authentication → Policies/Password**, defina mínimo de
   8 caracteres e ative *Leaked password protection* (se disponível no seu plano).
5. **Project Settings → API**: copie *Project URL* e a chave *anon public*.

## 2. Executar

```bash
cp .env.example .env.local     # preencha URL e chave anon
npm install
npm run dev                    # http://localhost:3000
```

Publicar na Vercel: defina as duas variáveis de ambiente e, no Supabase, adicione o domínio em
*Authentication → URL Configuration → Site URL*.

## Novidades de interatividade

- **Tempo real**: alunos que entram aparecem na pauta do professor e as faltas chegam ao aluno sem recarregar
  (indicador "Ao vivo" no cabeçalho).
- **Chamada rápida**: clique num aluno e use **P / F / J** (avança sozinho), **↑ ↓** para navegar,
  **Ctrl+S** para guardar; filtros por estado; dia anterior/seguinte; "Todos Presentes/Faltas".
- **Alterações por guardar** destacadas, botão *Descartar* e aviso ao sair da página. Não se perdem se
  chegar uma atualização em tempo real.
- **Gráfico de assiduidade por aula** (clique numa barra para abrir essa chamada) e *donut* na pauta.
- **Pauta**: ordenar por coluna, pesquisar, "só em risco", **exportar CSV**, **imprimir**.
- **Alunos em risco** (>25% de faltas, mínimo 3 aulas) em todas as turmas, com atalho para a pauta.
- **Gestão da turma**: abrir/fechar inscrições, gerar novo código, remover aluno, eliminar turma
  (confirmação escrita), histórico de alterações.
- **Portal do aluno**: linha do tempo colorida, histórico expansível, margem de faltas, atualização ao vivo.

## Segurança

| Camada | Medida |
|---|---|
| Contas de professor | Exigem **código de convite** validado na base de dados (trigger); o código nunca fica guardado no utilizador |
| Dados | **RLS** em todas as tabelas; cada aluno só vê os seus dados; cada professor só vê as suas turmas |
| Permissões | `anon` sem acesso a tabelas; escrita sensível só via funções `security definer` que verificam o dono |
| Códigos de turma | 6 caracteres aleatórios (CSPRNG, ~10⁹ combinações), regeneráveis, com opção de **fechar inscrições** |
| Força bruta | Máx. 5 códigos errados / 10 min por aluno (na BD) e bloqueio de 30 s após 5 logins falhados |
| Ligação de contas | Registo manual só se liga a uma conta se **nº de processo e nome** coincidirem |
| Palavras-passe | Mín. 8 caracteres com letras e números, medidor de força, mostrar/ocultar |
| Sessão | Cookies geridos por `@supabase/ssr`; o servidor valida o token (`getUser`); **logout por inatividade** (20 min + aviso) |
| Navegador | **CSP com nonce**, X-Frame-Options, HSTS, Permissions-Policy, nosniff, Referrer-Policy |
| Integridade | Limites de tamanho/formato na BD; data da chamada validada (não futura, ≤ 2 anos); máx. 300 registos por chamada |
| Auditoria | Qualquer mudança de presença já guardada fica registada (quem, quando, antes → depois) |
| Exportações | CSV protegido contra injeção de fórmulas do Excel |

Notas: o Supabase aplica limites próprios ao registo/login (rate limiting). Nunca use a chave
`service_role` no frontend: esta aplicação só usa a chave `anon`.
