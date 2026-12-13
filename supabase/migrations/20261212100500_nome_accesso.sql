-- Nome con cui la persona entra (nome utente, oppure email per chi ne usa una vera),
-- così la pagina "Utenti" lo può mostrare senza leggere auth.users.
alter table public.profili add column accesso text;

create or replace function private.accesso_da_email(email text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when email like '%@utenti.softcomfort.invalid' then split_part(email, '@', 1)
    else email
  end
$$;

update public.profili p
   set accesso = private.accesso_da_email(u.email)
  from auth.users u
 where u.id = p.id;

create or replace function private.nuovo_utente()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profili (id, nome, accesso)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'nome'), ''), new.email, 'Nuovo utente'),
    private.accesso_da_email(new.email)
  );
  return new;
end;
$$;

revoke execute on function private.accesso_da_email(text) from public, anon, authenticated;
