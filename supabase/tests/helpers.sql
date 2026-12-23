-- =============================================================================
-- BALISE — Utilitaires de test (schéma `tests`), chargés APRÈS le seed,
-- uniquement dans les bases de test PGlite.
-- =============================================================================
create schema tests;
grant usage on schema tests to anon, authenticated, service_role;
alter default privileges in schema tests grant execute on functions to anon, authenticated, service_role;

-- Assertions ------------------------------------------------------------------
create function tests.assert(cond boolean, msg text)
returns void language plpgsql as $$
begin
    if cond is not true then
        raise exception 'ASSERTION ÉCHOUÉE : %', msg;
    end if;
end;
$$;

create function tests.assert_eq(actual anyelement, expected anyelement, msg text)
returns void language plpgsql as $$
begin
    if actual is distinct from expected then
        raise exception 'ASSERTION ÉCHOUÉE : % (obtenu « % », attendu « % »)', msg, actual, expected;
    end if;
end;
$$;

-- Exécute `sql` avec le rôle courant et exige une erreur (SQLSTATE optionnel,
-- fragment de message optionnel).
create function tests.assert_raises(sql text, expected_state text, msg text, expected_message text default null)
returns void language plpgsql as $$
declare
    v_state text;
    v_msg   text;
begin
    begin
        execute sql;
    exception when others then
        get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
        if expected_state is not null and v_state <> expected_state then
            raise exception 'ASSERTION ÉCHOUÉE : % — SQLSTATE attendu %, obtenu % (%)', msg, expected_state, v_state, v_msg;
        end if;
        if expected_message is not null and position(expected_message in v_msg) = 0 then
            raise exception 'ASSERTION ÉCHOUÉE : % — message attendu contenant « % », obtenu « % »', msg, expected_message, v_msg;
        end if;
        return;
    end;
    raise exception 'ASSERTION ÉCHOUÉE : % — aucune erreur levée', msg;
end;
$$;

create function tests.assert_ok(sql text, msg text)
returns void language plpgsql as $$
declare
    v_msg text;
begin
    execute sql;
exception when others then
    get stacked diagnostics v_msg = message_text;
    raise exception 'ASSERTION ÉCHOUÉE : % — erreur inattendue : %', msg, v_msg;
end;
$$;

-- Utilisateurs ----------------------------------------------------------------
-- Simule une inscription GoTrue (insertion dans auth.users → trigger handle_new_user).
create function tests.create_user(p_email text, p_meta jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
    v_id uuid;
begin
    insert into auth.users (email, raw_user_meta_data, email_confirmed_at)
    values (p_email, coalesce(p_meta, '{}'::jsonb), now())
    returning id into v_id;
    return v_id;
end;
$$;

-- Raccourci : crée l'utilisateur dont le pseudo vaut `p_username`.
create function tests.new_user(p_username text)
returns uuid language sql security definer set search_path = '' as $$
    select tests.create_user(p_username || '@test.local', jsonb_build_object('username', p_username));
$$;

create function tests.uid(p_username text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
    v_id uuid;
begin
    select id into v_id from public.profiles where username = p_username;
    if v_id is null then
        raise exception 'Utilisateur de test inconnu : %', p_username;
    end if;
    return v_id;
end;
$$;

-- Usurpation d'identité (équivalent de ce que fait PostgREST avec le JWT).
create function tests.login(p_username text)
returns void language plpgsql as $$
declare
    v_id uuid := tests.uid(p_username);
begin
    perform set_config('request.jwt.claims',
        json_build_object('sub', v_id, 'role', 'authenticated')::text, false);
    perform set_config('request.jwt.claim.sub', v_id::text, false);
    perform set_config('role', 'authenticated', false);
end;
$$;

create function tests.login_anon()
returns void language plpgsql as $$
begin
    perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, false);
    perform set_config('request.jwt.claim.sub', '', false);
    perform set_config('role', 'anon', false);
end;
$$;

create function tests.logout()
returns void language plpgsql as $$
begin
    perform set_config('request.jwt.claims', '', false);
    perform set_config('request.jwt.claim.sub', '', false);
    reset role;
end;
$$;

-- Raccourcis de mise en place (à appeler en superutilisateur) -----------------
create function tests.make_friends(a text, b text)
returns void language sql as $$
    insert into public.friendships (requester_id, addressee_id, status, responded_at)
    values (tests.uid(a), tests.uid(b), 'accepted', now());
$$;

create function tests.set_app_role(p_username text, p_role public.app_role)
returns void language sql as $$
    update public.profiles set role = p_role where id = tests.uid(p_username);
$$;

create function tests.category(p_slug text)
returns integer language sql stable security definer set search_path = '' as $$
    select id from public.categories where slug = p_slug;
$$;
