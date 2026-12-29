-- Base para sincronizar "Mis inversiones". Pegar una sola vez en Supabase: SQL Editor > New query > Run.
create table public.registros (
  usuario uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (char_length(id) between 3 and 80),
  datos jsonb,                                   -- null = eliminado
  actualizado timestamptz not null default now(),
  primary key (usuario, id)
);
create index registros_cambios on public.registros (usuario, actualizado);

-- La hora la pone siempre el servidor, no el dispositivo
create function public.marcar_hora() returns trigger language plpgsql set search_path = '' as $$
begin new.actualizado := clock_timestamp(); return new; end $$;
create trigger registros_hora before insert or update on public.registros for each row execute function public.marcar_hora();
revoke execute on function public.marcar_hora() from public, anon, authenticated;

-- Cada usuario ve y modifica solo sus filas. Sin iniciar sesión no se ve nada.
alter table public.registros enable row level security;
revoke all on public.registros from anon, authenticated;
grant select, insert, update on public.registros to authenticated;
create policy "leer lo propio" on public.registros for select to authenticated using ((select auth.uid()) = usuario);
create policy "crear lo propio" on public.registros for insert to authenticated with check ((select auth.uid()) = usuario);
create policy "cambiar lo propio" on public.registros for update to authenticated using ((select auth.uid()) = usuario) with check ((select auth.uid()) = usuario);
