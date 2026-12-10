-- =====================================================================
-- FaltaAluno — esquema Supabase (1º Ciclo: 7ª, 8ª e 9ª Classe)
-- Cole este ficheiro inteiro em: Supabase → SQL Editor → New query → Run
-- =====================================================================

create extension if not exists unaccent with schema extensions;

-- ---------- Tipos ----------
do $$ begin
  create type public.app_role as enum ('teacher', 'student');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.presenca_estado as enum ('P', 'F', 'J');
exception when duplicate_object then null; end $$;

-- ---------- Tabelas ----------
-- Perfil de cada conta (professor ou aluno) ligado ao Supabase Auth
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        public.app_role not null,
  name        text not null,
  email       text not null,
  matricula   text,
  created_at  timestamptz not null default now()
);

create table if not exists public.turmas (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references public.profiles(id) on delete cascade,
  grade       text not null check (grade in ('7ª Classe', '8ª Classe', '9ª Classe')),
  turma_name  text not null,
  subject     text not null,
  shift       text not null default 'Turno Regular',
  code        text not null unique,
  created_at  timestamptz not null default now()
);

-- Lista de alunos. user_id é nulo quando o professor inscreve manualmente
-- um aluno que ainda não criou conta.
create table if not exists public.alunos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid unique references public.profiles(id) on delete set null,
  nome        text not null,
  matricula   text not null unique,
  email       text,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- Inscrição do aluno na turma
create table if not exists public.matriculas (
  turma_id    uuid not null references public.turmas(id) on delete cascade,
  aluno_id    uuid not null references public.alunos(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (turma_id, aluno_id)
);

-- Uma aula (chamada) por turma e por dia
create table if not exists public.aulas (
  id          uuid primary key default gen_random_uuid(),
  turma_id    uuid not null references public.turmas(id) on delete cascade,
  data        date not null,
  created_at  timestamptz not null default now(),
  unique (turma_id, data)
);

create table if not exists public.presencas (
  aula_id     uuid not null references public.aulas(id) on delete cascade,
  aluno_id    uuid not null references public.alunos(id) on delete cascade,
  estado      public.presenca_estado not null,
  primary key (aula_id, aluno_id)
);

create index if not exists idx_turmas_teacher     on public.turmas(teacher_id);
create index if not exists idx_matriculas_aluno   on public.matriculas(aluno_id);
create index if not exists idx_aulas_turma        on public.aulas(turma_id);
create index if not exists idx_presencas_aluno    on public.presencas(aluno_id);

-- ---------- Criar o perfil automaticamente ao registar ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, role, name, email, matricula)
  values (
    new.id,
    case when new.raw_user_meta_data->>'role' = 'teacher'
         then 'teacher'::public.app_role
         else 'student'::public.app_role end,
    coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)),
    new.email,
    nullif(trim(new.raw_user_meta_data->>'matricula'), '')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Funções auxiliares para as políticas RLS ----------
create or replace function public.is_teacher()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'teacher');
$$;

create or replace function public.owns_turma(t uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from turmas where id = t and teacher_id = auth.uid());
$$;

create or replace function public.my_aluno_id()
returns uuid language sql stable security definer set search_path = public as $$
  select id from alunos where user_id = auth.uid();
$$;

create or replace function public.in_turma(t uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from matriculas m
    join alunos a on a.id = m.aluno_id
    where m.turma_id = t and a.user_id = auth.uid()
  );
$$;

-- ---------- Row Level Security ----------
alter table public.profiles   enable row level security;
alter table public.turmas     enable row level security;
alter table public.alunos     enable row level security;
alter table public.matriculas enable row level security;
alter table public.aulas      enable row level security;
alter table public.presencas  enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (id = auth.uid());

drop policy if exists "turmas_teacher_all" on public.turmas;
create policy "turmas_teacher_all" on public.turmas
  for all using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid() and public.is_teacher());

drop policy if exists "turmas_student_select" on public.turmas;
create policy "turmas_student_select" on public.turmas
  for select using (public.in_turma(id));

drop policy if exists "alunos_teacher_select" on public.alunos;
create policy "alunos_teacher_select" on public.alunos
  for select using (
    created_by = auth.uid()
    or exists (
      select 1 from public.matriculas m
      where m.aluno_id = alunos.id and public.owns_turma(m.turma_id)
    )
  );

drop policy if exists "alunos_student_select" on public.alunos;
create policy "alunos_student_select" on public.alunos
  for select using (user_id = auth.uid());

drop policy if exists "matriculas_teacher_all" on public.matriculas;
create policy "matriculas_teacher_all" on public.matriculas
  for all using (public.owns_turma(turma_id))
  with check (public.owns_turma(turma_id));

drop policy if exists "matriculas_student_select" on public.matriculas;
create policy "matriculas_student_select" on public.matriculas
  for select using (aluno_id = public.my_aluno_id());

drop policy if exists "aulas_teacher_all" on public.aulas;
create policy "aulas_teacher_all" on public.aulas
  for all using (public.owns_turma(turma_id))
  with check (public.owns_turma(turma_id));

drop policy if exists "aulas_student_select" on public.aulas;
create policy "aulas_student_select" on public.aulas
  for select using (public.in_turma(turma_id));

drop policy if exists "presencas_teacher_all" on public.presencas;
create policy "presencas_teacher_all" on public.presencas
  for all using (
    exists (select 1 from public.aulas a where a.id = aula_id and public.owns_turma(a.turma_id))
  )
  with check (
    exists (select 1 from public.aulas a where a.id = aula_id and public.owns_turma(a.turma_id))
  );

drop policy if exists "presencas_student_select" on public.presencas;
create policy "presencas_student_select" on public.presencas
  for select using (aluno_id = public.my_aluno_id());

-- ---------- Funções chamadas pela aplicação (RPC) ----------

-- Verifica se um código de turma existe (usada antes de criar a conta do aluno)
create or replace function public.codigo_valido(p_code text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from turmas where upper(code) = upper(trim(p_code)));
$$;

-- Aluno entra numa turma pelo código. Devolve o Nº na pauta (ordem A–Z).
create or replace function public.join_turma(p_code text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid   uuid := auth.uid();
  v_prof  profiles%rowtype;
  v_turma turmas%rowtype;
  v_aluno uuid;
  v_ja    boolean;
  v_roll  int;
begin
  if v_uid is null then raise exception 'SEM_PERMISSAO'; end if;

  select * into v_prof from profiles where id = v_uid;
  if not found or v_prof.role <> 'student' then raise exception 'APENAS_ALUNOS'; end if;

  select * into v_turma from turmas where upper(code) = upper(trim(p_code));
  if not found then raise exception 'CODIGO_INVALIDO'; end if;

  select id into v_aluno from alunos where user_id = v_uid;

  if v_aluno is null then
    -- Liga a conta a um registo criado manualmente pelo professor (mesmo nº de processo)
    if v_prof.matricula is not null then
      update alunos set user_id = v_uid
       where matricula = v_prof.matricula and user_id is null
       returning id into v_aluno;
    end if;

    if v_aluno is null then
      begin
        insert into alunos (user_id, nome, matricula, email)
        values (
          v_uid,
          v_prof.name,
          coalesce(v_prof.matricula, 'PROC-' || floor(1000 + random() * 9000)::int),
          v_prof.email
        )
        returning id into v_aluno;
      exception when unique_violation then
        raise exception 'MATRICULA_EM_USO';
      end;
    end if;
  end if;

  select exists (select 1 from matriculas where turma_id = v_turma.id and aluno_id = v_aluno)
    into v_ja;

  if not v_ja then
    insert into matriculas (turma_id, aluno_id) values (v_turma.id, v_aluno);
  end if;

  select x.r into v_roll from (
    select a.id,
           row_number() over (
             order by extensions.unaccent(lower(a.nome)) collate "C", a.matricula
           ) as r
      from matriculas m join alunos a on a.id = m.aluno_id
     where m.turma_id = v_turma.id
  ) x where x.id = v_aluno;

  return jsonb_build_object(
    'turma_id', v_turma.id,
    'grade', v_turma.grade,
    'turma_name', v_turma.turma_name,
    'roll', v_roll,
    'ja_inscrito', v_ja
  );
end;
$$;

-- Professor inscreve um aluno manualmente na sua turma
create or replace function public.add_aluno_to_turma(
  p_turma uuid, p_nome text, p_matricula text, p_email text default null
)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_aluno uuid;
  v_ja    boolean;
  v_email text := nullif(trim(coalesce(p_email, '')), '');
begin
  if not exists (select 1 from turmas where id = p_turma and teacher_id = auth.uid()) then
    raise exception 'SEM_PERMISSAO';
  end if;

  select id into v_aluno from alunos where matricula = trim(p_matricula);

  if v_aluno is null and v_email is not null then
    select id into v_aluno from alunos where lower(email) = lower(v_email);
  end if;

  if v_aluno is null then
    insert into alunos (nome, matricula, email, created_by)
    values (trim(p_nome), trim(p_matricula), v_email, auth.uid())
    returning id into v_aluno;
  end if;

  select exists (select 1 from matriculas where turma_id = p_turma and aluno_id = v_aluno)
    into v_ja;

  if not v_ja then
    insert into matriculas (turma_id, aluno_id) values (p_turma, v_aluno);
  end if;

  return jsonb_build_object('aluno_id', v_aluno, 'ja_inscrito', v_ja);
end;
$$;

-- Guarda a chamada do dia (cria ou atualiza), de forma atómica
create or replace function public.salvar_chamada(p_turma uuid, p_data date, p_registos jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_aula uuid;
begin
  if not exists (select 1 from turmas where id = p_turma and teacher_id = auth.uid()) then
    raise exception 'SEM_PERMISSAO';
  end if;

  insert into aulas (turma_id, data) values (p_turma, p_data)
  on conflict (turma_id, data) do update set data = excluded.data
  returning id into v_aula;

  insert into presencas (aula_id, aluno_id, estado)
  select v_aula, (r->>'aluno_id')::uuid, (r->>'estado')::presenca_estado
    from jsonb_array_elements(p_registos) r
   where exists (
     select 1 from matriculas m
      where m.turma_id = p_turma and m.aluno_id = (r->>'aluno_id')::uuid
   )
  on conflict (aula_id, aluno_id) do update set estado = excluded.estado;

  return v_aula;
end;
$$;

-- Painel do aluno: turmas, Nº na pauta e histórico de presenças/faltas
create or replace function public.student_overview()
returns jsonb
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(t order by t.grade, t.turma_name), '[]'::jsonb)
  from (
    select
      tu.id, tu.grade, tu.turma_name, tu.subject, tu.shift,
      pr.name as teacher_name,
      (
        select x.r from (
          select m2.aluno_id,
                 row_number() over (
                   order by extensions.unaccent(lower(a2.nome)) collate "C", a2.matricula
                 ) as r
            from matriculas m2 join alunos a2 on a2.id = m2.aluno_id
           where m2.turma_id = tu.id
        ) x where x.aluno_id = me.id
      ) as roll,
      coalesce((
        select jsonb_agg(jsonb_build_object('data', au.data, 'estado', p.estado) order by au.data desc)
          from aulas au join presencas p on p.aula_id = au.id
         where au.turma_id = tu.id and p.aluno_id = me.id
      ), '[]'::jsonb) as sessions
    from alunos me
    join matriculas m on m.aluno_id = me.id
    join turmas tu on tu.id = m.turma_id
    join profiles pr on pr.id = tu.teacher_id
    where me.user_id = auth.uid()
  ) t;
$$;

-- Permissões de execução
revoke all on function public.join_turma(text)                        from public;
revoke all on function public.add_aluno_to_turma(uuid, text, text, text) from public;
revoke all on function public.salvar_chamada(uuid, date, jsonb)       from public;
revoke all on function public.student_overview()                      from public;

grant execute on function public.codigo_valido(text)                        to anon, authenticated;
grant execute on function public.join_turma(text)                           to authenticated;
grant execute on function public.add_aluno_to_turma(uuid, text, text, text) to authenticated;
grant execute on function public.salvar_chamada(uuid, date, jsonb)          to authenticated;
grant execute on function public.student_overview()                         to authenticated;
