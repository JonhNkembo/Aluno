-- =====================================================================
-- FaltaAluno v2 — esquema Supabase (seguro e idempotente)
-- Cole TUDO em: Supabase → SQL Editor → New query → Run.
-- Pode ser executado de novo sobre a versão 1 (faz a atualização).
-- =====================================================================

create extension if not exists unaccent with schema extensions;

do $$ begin create type public.app_role as enum ('teacher', 'student');
exception when duplicate_object then null; end $$;
do $$ begin create type public.presenca_estado as enum ('P', 'F', 'J');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- TABELAS
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null,
  name text not null,
  email text not null,
  matricula text,
  created_at timestamptz not null default now()
);

create table if not exists public.turmas (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  grade text not null check (grade in ('7ª Classe', '8ª Classe', '9ª Classe')),
  turma_name text not null,
  subject text not null,
  shift text not null default 'Turno Regular',
  code text not null unique,
  created_at timestamptz not null default now()
);
alter table public.turmas add column if not exists aberta boolean not null default true;

create table if not exists public.alunos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.profiles(id) on delete set null,
  nome text not null,
  matricula text not null unique,
  email text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.matriculas (
  turma_id uuid not null references public.turmas(id) on delete cascade,
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (turma_id, aluno_id)
);

create table if not exists public.aulas (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas(id) on delete cascade,
  data date not null,
  created_at timestamptz not null default now(),
  unique (turma_id, data)
);

create table if not exists public.presencas (
  aula_id uuid not null references public.aulas(id) on delete cascade,
  aluno_id uuid not null references public.alunos(id) on delete cascade,
  estado public.presenca_estado not null,
  primary key (aula_id, aluno_id)
);

-- Configuração interna (código de convite dos professores). Sem acesso pela API.
create table if not exists public.config (
  chave text primary key,
  valor text not null
);

-- Tentativas falhadas de entrar numa turma por código (anti força-bruta)
create table if not exists public.tentativas_codigo (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  criado_em timestamptz not null default now()
);

-- Registo de auditoria: quem alterou uma presença já guardada
create table if not exists public.auditoria (
  id bigint generated always as identity primary key,
  turma_id uuid not null references public.turmas(id) on delete cascade,
  aula_id uuid,
  aluno_id uuid,
  aluno_nome text not null,
  data date not null,
  estado_anterior public.presenca_estado,
  estado_novo public.presenca_estado not null,
  alterado_por uuid references public.profiles(id) on delete set null,
  criado_em timestamptz not null default now()
);

create index if not exists idx_turmas_teacher   on public.turmas(teacher_id);
create index if not exists idx_matriculas_aluno on public.matriculas(aluno_id);
create index if not exists idx_aulas_turma      on public.aulas(turma_id);
create index if not exists idx_presencas_aluno  on public.presencas(aluno_id);
create index if not exists idx_tentativas_user  on public.tentativas_codigo(user_id, criado_em);
create index if not exists idx_auditoria_turma  on public.auditoria(turma_id, criado_em desc);

-- ---------------------------------------------------------------------
-- VALIDAÇÕES (tamanhos e formatos) — a base de dados é a última barreira
-- ---------------------------------------------------------------------
alter table public.profiles drop constraint if exists profiles_name_len;
alter table public.profiles add constraint profiles_name_len check (char_length(name) between 2 and 120);
alter table public.profiles drop constraint if exists profiles_matricula_len;
alter table public.profiles add constraint profiles_matricula_len check (matricula is null or char_length(matricula) <= 30);

alter table public.turmas drop constraint if exists turmas_name_len;
alter table public.turmas add constraint turmas_name_len check (char_length(turma_name) between 1 and 40);
alter table public.turmas drop constraint if exists turmas_subject_len;
alter table public.turmas add constraint turmas_subject_len check (char_length(subject) between 1 and 80);
alter table public.turmas drop constraint if exists turmas_shift_len;
alter table public.turmas add constraint turmas_shift_len check (char_length(shift) <= 80);
alter table public.turmas drop constraint if exists turmas_code_fmt;
alter table public.turmas add constraint turmas_code_fmt check (code ~ '^[A-Z0-9-]{4,20}$');

alter table public.alunos drop constraint if exists alunos_nome_len;
alter table public.alunos add constraint alunos_nome_len check (char_length(nome) between 2 and 120);
alter table public.alunos drop constraint if exists alunos_matricula_len;
alter table public.alunos add constraint alunos_matricula_len check (char_length(matricula) between 1 and 30);
alter table public.alunos drop constraint if exists alunos_email_len;
alter table public.alunos add constraint alunos_email_len check (email is null or char_length(email) <= 160);

-- Código de convite para criar contas de PROFESSOR (gerado aleatoriamente na 1ª execução).
-- Ver:    select valor from public.config where chave = 'teacher_invite_code';
-- Mudar:  update public.config set valor = 'NOVO-CODIGO' where chave = 'teacher_invite_code';
insert into public.config (chave, valor)
values ('teacher_invite_code', upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)))
on conflict (chave) do nothing;

-- ---------------------------------------------------------------------
-- NOVOS UTILIZADORES: valida o convite de professor e cria o perfil
-- ---------------------------------------------------------------------
create or replace function public.validate_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_real text;
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if v_meta->>'role' = 'teacher' then
    select valor into v_real from public.config where chave = 'teacher_invite_code';
    if v_real is null or upper(trim(coalesce(v_meta->>'invite', ''))) <> v_real then
      raise exception 'CONVITE_INVALIDO';
    end if;
  end if;
  -- o código de convite nunca fica guardado no utilizador
  new.raw_user_meta_data := v_meta - 'invite';
  return new;
end;
$$;

drop trigger if exists before_user_created on auth.users;
create trigger before_user_created
  before insert on auth.users
  for each row execute function public.validate_new_user();

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, role, name, email, matricula)
  values (
    new.id,
    case when new.raw_user_meta_data->>'role' = 'teacher'
         then 'teacher'::public.app_role else 'student'::public.app_role end,
    left(coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), split_part(new.email, '@', 1)), 120),
    new.email,
    left(nullif(trim(new.raw_user_meta_data->>'matricula'), ''), 30)
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- AUDITORIA automática das presenças alteradas
-- ---------------------------------------------------------------------
create or replace function public.audit_presenca()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_turma uuid; v_data date; v_nome text;
begin
  if old.estado is distinct from new.estado then
    select turma_id, data into v_turma, v_data from aulas where id = new.aula_id;
    select nome into v_nome from alunos where id = new.aluno_id;
    insert into auditoria (turma_id, aula_id, aluno_id, aluno_nome, data, estado_anterior, estado_novo, alterado_por)
    values (v_turma, new.aula_id, new.aluno_id, coalesce(v_nome, '—'), v_data, old.estado, new.estado, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists trg_audit_presenca on public.presencas;
create trigger trg_audit_presenca
  after update on public.presencas
  for each row execute function public.audit_presenca();

-- ---------------------------------------------------------------------
-- FUNÇÕES AUXILIARES DAS POLÍTICAS RLS
-- ---------------------------------------------------------------------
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
    select 1 from matriculas m join alunos a on a.id = m.aluno_id
    where m.turma_id = t and a.user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.turmas           enable row level security;
alter table public.alunos           enable row level security;
alter table public.matriculas       enable row level security;
alter table public.aulas            enable row level security;
alter table public.presencas        enable row level security;
alter table public.config           enable row level security;
alter table public.tentativas_codigo enable row level security;
alter table public.auditoria        enable row level security;
-- config e tentativas_codigo: sem políticas = inacessíveis pela API.

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select using (id = auth.uid());

drop policy if exists "turmas_teacher_all" on public.turmas;
create policy "turmas_teacher_all" on public.turmas for all
  using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid() and public.is_teacher());

drop policy if exists "turmas_student_select" on public.turmas;
create policy "turmas_student_select" on public.turmas for select using (public.in_turma(id));

drop policy if exists "alunos_teacher_select" on public.alunos;
create policy "alunos_teacher_select" on public.alunos for select using (
  created_by = auth.uid()
  or exists (select 1 from public.matriculas m where m.aluno_id = alunos.id and public.owns_turma(m.turma_id))
);

drop policy if exists "alunos_student_select" on public.alunos;
create policy "alunos_student_select" on public.alunos for select using (user_id = auth.uid());

drop policy if exists "matriculas_teacher_all" on public.matriculas;
create policy "matriculas_teacher_all" on public.matriculas for all
  using (public.owns_turma(turma_id)) with check (public.owns_turma(turma_id));

drop policy if exists "matriculas_student_select" on public.matriculas;
create policy "matriculas_student_select" on public.matriculas for select using (aluno_id = public.my_aluno_id());

drop policy if exists "aulas_teacher_all" on public.aulas;
create policy "aulas_teacher_all" on public.aulas for all
  using (public.owns_turma(turma_id)) with check (public.owns_turma(turma_id));

drop policy if exists "aulas_student_select" on public.aulas;
create policy "aulas_student_select" on public.aulas for select using (public.in_turma(turma_id));

drop policy if exists "presencas_teacher_all" on public.presencas;
create policy "presencas_teacher_all" on public.presencas for all
  using (exists (select 1 from public.aulas a where a.id = aula_id and public.owns_turma(a.turma_id)))
  with check (exists (select 1 from public.aulas a where a.id = aula_id and public.owns_turma(a.turma_id)));

drop policy if exists "presencas_student_select" on public.presencas;
create policy "presencas_student_select" on public.presencas for select using (aluno_id = public.my_aluno_id());

drop policy if exists "auditoria_teacher_select" on public.auditoria;
create policy "auditoria_teacher_select" on public.auditoria for select using (public.owns_turma(turma_id));

-- ---------------------------------------------------------------------
-- FUNÇÕES CHAMADAS PELA APLICAÇÃO (RPC)
-- ---------------------------------------------------------------------
drop function if exists public.codigo_valido(text); -- removida: permitia adivinhar códigos

-- Aluno entra numa turma pelo código. Devolve {erro} ou os dados da inscrição.
create or replace function public.join_turma(p_code text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_uid uuid := auth.uid();
  v_prof profiles%rowtype;
  v_turma turmas%rowtype;
  v_aluno uuid;
  v_ja boolean := false;
  v_roll int;
  v_fail int;
begin
  if v_uid is null then raise exception 'SEM_PERMISSAO'; end if;

  select * into v_prof from profiles where id = v_uid;
  if not found or v_prof.role <> 'student' then raise exception 'APENAS_ALUNOS'; end if;

  delete from tentativas_codigo where criado_em < now() - interval '1 day';
  select count(*) into v_fail from tentativas_codigo
   where user_id = v_uid and criado_em > now() - interval '10 minutes';
  if v_fail >= 5 then return jsonb_build_object('erro', 'MUITAS_TENTATIVAS'); end if;

  select * into v_turma from turmas where upper(code) = upper(trim(p_code));
  if not found then
    insert into tentativas_codigo (user_id) values (v_uid);
    return jsonb_build_object('erro', 'CODIGO_INVALIDO');
  end if;

  select id into v_aluno from alunos where user_id = v_uid;

  if v_aluno is null then
    -- Só liga a um registo manual se o nº de processo E o nome coincidirem
    if v_prof.matricula is not null then
      update alunos set user_id = v_uid
       where matricula = v_prof.matricula
         and user_id is null
         and extensions.unaccent(lower(trim(nome))) = extensions.unaccent(lower(trim(v_prof.name)))
       returning id into v_aluno;
    end if;

    if v_aluno is null then
      begin
        insert into alunos (user_id, nome, matricula, email)
        values (v_uid, v_prof.name,
                coalesce(v_prof.matricula, 'PROC-' || floor(1000 + random() * 9000)::int),
                v_prof.email)
        returning id into v_aluno;
      exception when unique_violation then
        raise exception 'MATRICULA_EM_USO';
      end;
    end if;
  end if;

  select exists (select 1 from matriculas where turma_id = v_turma.id and aluno_id = v_aluno) into v_ja;

  if not v_ja and not v_turma.aberta then
    return jsonb_build_object('erro', 'TURMA_FECHADA');
  end if;

  if not v_ja then
    insert into matriculas (turma_id, aluno_id) values (v_turma.id, v_aluno);
  end if;

  select x.r into v_roll from (
    select a.id, row_number() over (order by extensions.unaccent(lower(a.nome)) collate "C", a.matricula) as r
      from matriculas m join alunos a on a.id = m.aluno_id
     where m.turma_id = v_turma.id
  ) x where x.id = v_aluno;

  return jsonb_build_object(
    'turma_id', v_turma.id, 'grade', v_turma.grade, 'turma_name', v_turma.turma_name,
    'roll', v_roll, 'ja_inscrito', v_ja
  );
end;
$$;

-- Professor inscreve um aluno manualmente
create or replace function public.add_aluno_to_turma(
  p_turma uuid, p_nome text, p_matricula text, p_email text default null
)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_aluno uuid;
  v_ja boolean;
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

  select exists (select 1 from matriculas where turma_id = p_turma and aluno_id = v_aluno) into v_ja;
  if not v_ja then
    insert into matriculas (turma_id, aluno_id) values (p_turma, v_aluno);
  end if;
  return jsonb_build_object('aluno_id', v_aluno, 'ja_inscrito', v_ja);
end;
$$;

-- Guarda a chamada do dia (cria ou atualiza) de forma atómica
create or replace function public.salvar_chamada(p_turma uuid, p_data date, p_registos jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_aula uuid;
begin
  if not exists (select 1 from turmas where id = p_turma and teacher_id = auth.uid()) then
    raise exception 'SEM_PERMISSAO';
  end if;
  if p_data is null or p_data > current_date + 1 or p_data < current_date - 730 then
    raise exception 'DATA_INVALIDA';
  end if;
  if jsonb_typeof(p_registos) <> 'array' or jsonb_array_length(p_registos) > 300 then
    raise exception 'DADOS_INVALIDOS';
  end if;

  insert into aulas (turma_id, data) values (p_turma, p_data)
  on conflict (turma_id, data) do update set data = excluded.data
  returning id into v_aula;

  insert into presencas (aula_id, aluno_id, estado)
  select v_aula, (r->>'aluno_id')::uuid, (r->>'estado')::presenca_estado
    from jsonb_array_elements(p_registos) r
   where exists (select 1 from matriculas m where m.turma_id = p_turma and m.aluno_id = (r->>'aluno_id')::uuid)
  on conflict (aula_id, aluno_id) do update set estado = excluded.estado;

  return v_aula;
end;
$$;

-- Todas as chamadas de uma turma (um único JSON: sem limite de linhas da API)
create or replace function public.turma_registos(p_turma uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from turmas where id = p_turma and teacher_id = auth.uid()) then
    raise exception 'SEM_PERMISSAO';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', au.id, 'data', au.data,
             'registos', coalesce((select jsonb_object_agg(p.aluno_id, p.estado) from presencas p where p.aula_id = au.id), '{}'::jsonb)
           ) order by au.data desc)
      from aulas au where au.turma_id = p_turma
  ), '[]'::jsonb);
end;
$$;

-- Resumo de presenças/faltas por aluno em todas as turmas do professor
create or replace function public.resumo_risco()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x), '[]'::jsonb) from (
    select tu.id as turma_id, a.id as aluno_id, a.nome, a.matricula,
           count(*) filter (where p.estado = 'P') as p,
           count(*) filter (where p.estado = 'F') as f,
           count(*) filter (where p.estado = 'J') as j
      from turmas tu
      join matriculas m on m.turma_id = tu.id
      join alunos a on a.id = m.aluno_id
      left join aulas au on au.turma_id = tu.id
      left join presencas p on p.aula_id = au.id and p.aluno_id = a.id
     where tu.teacher_id = auth.uid()
     group by tu.id, a.id, a.nome, a.matricula
  ) x;
$$;

-- Painel do aluno
create or replace function public.student_overview()
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select coalesce(jsonb_agg(t order by t.grade, t.turma_name), '[]'::jsonb)
  from (
    select tu.id, tu.grade, tu.turma_name, tu.subject, tu.shift,
      pr.name as teacher_name,
      (select x.r from (
         select m2.aluno_id,
                row_number() over (order by extensions.unaccent(lower(a2.nome)) collate "C", a2.matricula) as r
           from matriculas m2 join alunos a2 on a2.id = m2.aluno_id
          where m2.turma_id = tu.id
       ) x where x.aluno_id = me.id) as roll,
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

-- ---------------------------------------------------------------------
-- TEMPO REAL (Realtime): atualizações automáticas no ecrã
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['turmas', 'matriculas', 'presencas'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- PERMISSÕES MÍNIMAS (defesa em profundidade, além do RLS)
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on public.config, public.tentativas_codigo from authenticated;
revoke insert, update, delete on public.profiles, public.alunos, public.auditoria from authenticated;
revoke insert, update, delete on public.aulas, public.presencas from authenticated;
revoke insert, update on public.matriculas from authenticated;

revoke execute on all functions in schema public from public, anon;
grant execute on function public.is_teacher(), public.owns_turma(uuid),
                          public.my_aluno_id(), public.in_turma(uuid) to authenticated;
grant execute on function public.join_turma(text),
                          public.add_aluno_to_turma(uuid, text, text, text),
                          public.salvar_chamada(uuid, date, jsonb),
                          public.turma_registos(uuid),
                          public.resumo_risco(),
                          public.student_overview() to authenticated;
