-- Abbild der Storage-Tabellen, die supabase/schema.sql anspricht
-- (Definitionen aus supabase/storage, migrations/tenant 0002, 0008, 0013, 0014).
-- Nur die Struktur: So lässt sich prüfen, ob Bucket und Regeln fehlerfrei
-- angelegt werden. Der Storage-Dienst selbst (Hochladen, signierte URLs) läuft
-- in dieser lokalen Umgebung nicht.

create table if not exists storage.buckets (
  id                  text primary key,
  name                text not null,
  owner               uuid,
  created_at          timestamptz default now(),
  updated_at          timestamptz default now(),
  public              boolean default false,
  file_size_limit     bigint,
  allowed_mime_types  text[]
);
create unique index if not exists bname on storage.buckets using btree (name);

create table if not exists storage.objects (
  id                uuid primary key default gen_random_uuid(),
  bucket_id         text references storage.buckets (id),
  name              text,
  owner             uuid,
  owner_id          text,
  created_at        timestamptz default now(),
  updated_at        timestamptz default now(),
  last_accessed_at  timestamptz default now(),
  metadata          jsonb
);
create unique index if not exists bucketid_objname on storage.objects using btree (bucket_id, name);

alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;

create or replace function storage.foldername(name text)
returns text[]
language plpgsql
as $function$
declare
  _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end
$function$;

grant all on all tables in schema storage to postgres, anon, authenticated, service_role;
grant execute on all functions in schema storage to postgres, anon, authenticated, service_role;
