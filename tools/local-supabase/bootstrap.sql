-- Rollen und Rechte wie in einem Supabase-Projekt.
-- Vorlage: supabase/postgres, migrations/db/init-scripts (gekürzt auf das,
-- was Auth, PostgREST und Storage brauchen). Läuft einmal auf einem frischen Cluster.

create role supabase_admin login superuser createdb createrole replication bypassrls password 'postgres';

create schema if not exists extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- API-Rollen
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create role authenticator noinherit login password 'postgres';
grant anon, authenticated, service_role to authenticator;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema extensions to anon, authenticated, service_role;

-- Wie bei Supabase: Was in "public" angelegt wird, ist zunächst für alle
-- API-Rollen freigegeben. schema.sql muss das selbst einschränken.
alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;

alter role anon set statement_timeout = '3s';
alter role authenticated set statement_timeout = '8s';
alter role postgres set search_path to public, extensions;

-- Auth (GoTrue legt seine Tabellen selbst an)
create role supabase_auth_admin noinherit createrole login noreplication password 'postgres';
create schema if not exists auth authorization supabase_auth_admin;
grant usage on schema auth to anon, authenticated, service_role, postgres;
alter role supabase_auth_admin set search_path = 'auth';

-- Storage (die Storage-API legt ihre Tabellen selbst an)
create role supabase_storage_admin noinherit createrole login noreplication password 'postgres';
create schema if not exists storage authorization supabase_storage_admin;
grant usage on schema storage to anon, authenticated, service_role, postgres;
alter role supabase_storage_admin set search_path = 'storage';
grant create on database postgres to supabase_storage_admin;
grant authenticated, anon, service_role to supabase_storage_admin;

create role dashboard_user nosuperuser createdb createrole replication;
