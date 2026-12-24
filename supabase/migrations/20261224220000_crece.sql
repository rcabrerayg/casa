-- «Crece»: citas, lo que va aprendiendo y primeras veces.

-- Semanas que se adelantó (0 = a término, null = sin decir). Con 4 o más, los hitos van por edad corregida hasta los 2 años.
alter table public.people
  add column semanas_antes smallint check (semanas_antes between 0 and 18);

-- Citas con fecha. Vale para el bebé y, más adelante, para la ITV y demás (person_id null).
create table public.citas (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households (id) on delete cascade,
  person_id    uuid references public.people (id) on delete cascade,
  clave        text check (char_length(clave) between 1 and 40), -- la del calendario sugerido; null = apuntada a mano
  titulo       text not null check (char_length(titulo) between 1 and 120),
  fecha        date not null,
  hora         time,
  nota         text check (char_length(nota) <= 300),
  hecha        boolean not null default false,
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  unique (person_id, clave)
);
create index citas_household_fecha_idx on public.citas (household_id, fecha);
create index citas_pendientes_idx on public.citas (fecha) where not hecha;

-- Una fila por hito tocado. Sin fila = nadie ha dicho nada (nunca «no lo hace»).
create table public.bebe_hitos (
  person_id    uuid not null references public.people (id) on delete cascade,
  clave        text not null check (char_length(clave) between 1 and 40),
  household_id uuid not null default public.my_household() references public.households (id) on delete cascade,
  visto_el     date,
  comentar     boolean not null default false,
  updated_at   timestamptz not null default now(),
  primary key (person_id, clave)
);
create index bebe_hitos_household_idx on public.bebe_hitos (household_id);

create table public.primeras_veces (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household() references public.households (id) on delete cascade,
  person_id    uuid not null references public.people (id) on delete cascade,
  fecha        date not null,
  texto        text not null check (char_length(texto) between 1 and 300),
  created_by   uuid default auth.uid() references auth.users (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index primeras_veces_person_idx on public.primeras_veces (person_id, fecha desc);
create index primeras_veces_household_idx on public.primeras_veces (household_id);

-- Permisos: solo la gente del hogar, y la persona tiene que ser del mismo hogar.
do $$
declare t text;
begin
  foreach t in array array['citas', 'bebe_hitos', 'primeras_veces'] loop
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (household_id = (select public.my_household()))', t || '_select', t);
    execute format('create policy %I on public.%I for delete to authenticated using (household_id = (select public.my_household()))', t || '_delete', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (household_id = (select public.my_household()) and (person_id is null or public.person_in_my_household(person_id)))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (household_id = (select public.my_household())) with check (household_id = (select public.my_household()) and (person_id is null or public.person_in_my_household(person_id)))', t || '_update', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end $$;

-- Aviso de citas: uno, la tarde anterior.
alter table public.members add column aviso_citas boolean not null default true;
alter table public.avisos_enviados drop constraint if exists avisos_enviados_tipo_check;
alter table public.avisos_enviados add constraint avisos_enviados_tipo_check check (tipo in ('toma', 'saca', 'comida', 'cita'));
