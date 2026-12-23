-- Zalijepiti cijelo u Supabase SQL Editor i pokrenuti (smije se pokrenuti više puta).
-- Zatim: Project Settings > Data API > Exposed schemas > dodati "cuteshopping".
create schema if not exists cuteshopping;

create table if not exists cuteshopping.lists(
  code text primary key check (code ~ '^[A-Z0-9]{8}$'),
  created_at timestamptz not null default now()
);
create table if not exists cuteshopping.entries(
  code text not null references cuteshopping.lists on delete cascade,
  key text not null check (length(key) <= 120),
  value jsonb not null check (pg_column_size(value) <= 300),
  seq bigint generated always as identity,
  primary key (code, key)
);
-- RLS bez ijedne politike: tablicama se ne može izravno, samo kroz funkcije ispod (uz poznat kod)
alter table cuteshopping.lists enable row level security;
alter table cuteshopping.entries enable row level security;

create or replace function cuteshopping.create_list(p_code text) returns void
language sql security definer set search_path = '' as
$$ insert into cuteshopping.lists(code) values (p_code) $$;

-- primijeni izmjene [[ključ, vrijednost|null], ...] i vrati cijelu listu; null = kod ne postoji
create or replace function cuteshopping.sync(p_code text, p_ops jsonb default '[]') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare op jsonb;
begin
  if not exists (select 1 from cuteshopping.lists l where l.code = p_code) then return null; end if;
  if jsonb_array_length(p_ops) > 1000 then raise exception 'too many changes'; end if;
  for op in select * from jsonb_array_elements(p_ops) loop
    if op->1 = 'null'::jsonb then
      delete from cuteshopping.entries e where e.code = p_code and e.key = op->>0;
    else
      insert into cuteshopping.entries(code, key, value) values (p_code, op->>0, op->1)
      on conflict (code, key) do update set value = excluded.value;
    end if;
  end loop;
  if (select count(*) from cuteshopping.entries e where e.code = p_code) > 2000 then
    raise exception 'list too large';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_array(e.key, e.value) order by e.seq), '[]')
          from cuteshopping.entries e where e.code = p_code);
end $$;

revoke all on all functions in schema cuteshopping from public;
grant usage on schema cuteshopping to anon, authenticated;
grant execute on all functions in schema cuteshopping to anon, authenticated;
notify pgrst, 'reload schema';
