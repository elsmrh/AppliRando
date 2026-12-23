-- =============================================================================
-- BALISE — Shim de compatibilité Supabase pour PGlite (tests uniquement)
--
-- Recrée le strict minimum de l'environnement Supabase dont dépendent les
-- migrations : rôles API, schémas `extensions` et `auth`, `auth.users`,
-- `auth.uid()` / `auth.role()` / `auth.jwt()`, privilèges par défaut du schéma
-- public et publication `supabase_realtime`.
-- NE PAS appliquer sur un vrai projet Supabase.
-- =============================================================================

-- Rôles API (PostgREST bascule sur l'un d'eux via SET ROLE selon le JWT).
create role anon          nologin noinherit;
create role authenticated nologin noinherit;
create role service_role  nologin noinherit bypassrls;

-- Schéma des extensions (comme Supabase : pg_trgm, etc. y sont installées).
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated, service_role;

-- Schéma public : usage + privilèges par défaut identiques à Supabase.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables    in schema public to anon, authenticated, service_role;
grant all on all functions in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Schéma auth (version très réduite de GoTrue)
-- -----------------------------------------------------------------------------
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
    id                  uuid primary key default gen_random_uuid(),
    instance_id         uuid,
    aud                 varchar(255) default 'authenticated',
    role                varchar(255) default 'authenticated',
    email               varchar(255) unique,
    encrypted_password  varchar(255),
    email_confirmed_at  timestamptz,
    phone               text unique,
    raw_app_meta_data   jsonb default '{}'::jsonb,
    raw_user_meta_data  jsonb default '{}'::jsonb,
    is_anonymous        boolean not null default false,
    last_sign_in_at     timestamptz,
    created_at          timestamptz default now(),
    updated_at          timestamptz default now(),
    deleted_at          timestamptz
);
grant select on auth.users to service_role;

-- Identifiant de l'utilisateur courant : `request.jwt.claim.sub` (ancien format)
-- ou `request.jwt.claims` ->> 'sub' (format PostgREST ≥ 9), comme Supabase.
create or replace function auth.uid()
returns uuid language sql stable as $$
    select coalesce(
        nullif(current_setting('request.jwt.claim.sub', true), ''),
        (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    )::uuid;
$$;

create or replace function auth.role()
returns text language sql stable as $$
    select coalesce(
        nullif(current_setting('request.jwt.claim.role', true), ''),
        (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
    )::text;
$$;

create or replace function auth.jwt()
returns jsonb language sql stable as $$
    select coalesce(
        nullif(current_setting('request.jwt.claim', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')
    )::jsonb;
$$;

grant execute on function auth.uid(), auth.role(), auth.jwt() to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Realtime : la publication existe toujours sur Supabase.
-- -----------------------------------------------------------------------------
create publication supabase_realtime;
