-- =============================================================================
-- BALISE — Migration 2 : arbitrages PO de l'itération 1 + besoins Auth
-- Date : 2026-11-12
--
--  1. Suppression de compte d'un owner : transfert de propriété au participant
--     accepté le plus ancien, sinon clôture du projet (plus de cascade).
--  2. RPC delete_my_account() : suppression de compte en libre-service.
--  3. RPC is_username_available() : vérification du pseudo AVANT inscription
--     (appelable par anon, ne divulgue rien d'autre qu'un booléen).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1.a projects.owner_id : plus de cascade. NULL = projet clos sans propriétaire.
-- -----------------------------------------------------------------------------
alter table public.projects alter column owner_id drop not null;
alter table public.projects drop constraint projects_owner_id_fkey;
alter table public.projects
    add constraint projects_owner_id_fkey foreign key (owner_id)
    references public.profiles (id) on delete set null;

comment on column public.projects.owner_id is
    'Propriétaire courant. NULL uniquement pour un projet clos dont le créateur a supprimé son compte sans co-équipier.';

-- -----------------------------------------------------------------------------
-- 1.b Bypass contrôlé des garde-fous pour les opérations système
--     (variable de transaction, positionnable uniquement par du code serveur).
-- -----------------------------------------------------------------------------
create or replace function public.system_bypass_active()
returns boolean language sql stable set search_path = '' as $$
    select coalesce(current_setting('balise.system_op', true), '') = 'on';
$$;

-- Le garde-fou participants doit laisser passer le transfert de propriété.
create or replace function public.project_members_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    v_uid uuid := (select auth.uid());
    v_is_orga boolean;
begin
    if v_uid is null or public.system_bypass_active() then return new; end if;
    v_is_orga := public.is_project_organizer(new.project_id);

    if new.project_id <> old.project_id or new.user_id <> old.user_id then
        raise exception 'project_id / user_id immuables';
    end if;

    if (new.role = 'owner') <> (old.role = 'owner') then
        raise exception 'Le rôle owner ne peut être ni attribué ni retiré ici';
    end if;
    if new.role <> old.role and not v_is_orga then
        raise exception 'Seul un organisateur peut changer un rôle';
    end if;

    if new.status <> old.status or new.max_carry_weight_g is distinct from old.max_carry_weight_g then
        if v_uid <> old.user_id then
            raise exception 'Seul le participant concerné peut modifier son statut ou sa capacité';
        end if;
        if old.role = 'owner' and new.status <> 'accepted' then
            raise exception 'Le propriétaire ne peut pas quitter son projet';
        end if;
        if new.status = 'accepted' and old.status <> 'accepted' then
            new.joined_at := now();
        end if;
    end if;

    if new.status in ('left', 'declined') and old.status = 'accepted' then
        delete from public.project_item_assignments where project_id = new.project_id and carried_by = new.user_id;
        update public.project_items set provided_by = null
            where project_id = new.project_id and provided_by = new.user_id;
    end if;
    return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1.c Avant suppression d'un profil : transfert ou clôture de ses projets.
--     Se déclenche aussi lors d'une suppression via auth.users (cascade).
-- -----------------------------------------------------------------------------
create or replace function public.handle_profile_deletion()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    v_project record;
    v_heir    uuid;
begin
    perform set_config('balise.system_op', 'on', true);

    for v_project in
        select p.id, p.status, p.end_date from public.projects p where p.owner_id = old.id
    loop
        -- Héritier : participant ACCEPTÉ le plus ancien (date d'arrivée, puis date d'invitation).
        select pm.user_id into v_heir
        from public.project_members pm
        where pm.project_id = v_project.id
          and pm.user_id <> old.id
          and pm.status = 'accepted'
        order by pm.joined_at asc nulls last, pm.created_at asc
        limit 1;

        if v_heir is not null then
            -- L'ancien owner redevient simple membre (sa ligne sera supprimée par cascade),
            -- ce qui libère l'index unique "un seul owner par projet".
            update public.project_members set role = 'member'
                where project_id = v_project.id and user_id = old.id;
            update public.project_members set role = 'owner'
                where project_id = v_project.id and user_id = v_heir;
            update public.projects set owner_id = v_heir where id = v_project.id;
        else
            -- Seul (ou seulement des invités en attente) : on clôt le projet.
            update public.projects
               set status = case
                               when v_project.status in ('completed', 'cancelled') then v_project.status
                               when v_project.end_date < current_date then 'completed'::public.project_status
                               else 'cancelled'::public.project_status
                            end
             where id = v_project.id;
            -- Les invitations en suspens n'ont plus d'objet.
            delete from public.project_members
             where project_id = v_project.id and user_id <> old.id and status = 'invited';
        end if;
    end loop;

    perform set_config('balise.system_op', 'off', true);
    return old;
end;
$$;

create trigger trg_handle_profile_deletion
    before delete on public.profiles
    for each row execute function public.handle_profile_deletion();


-- -----------------------------------------------------------------------------
-- 2. Suppression de compte en libre-service (exigence RGPD / stores).
-- -----------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
declare
    v_uid uuid := (select auth.uid());
begin
    if v_uid is null then
        raise exception 'Authentification requise';
    end if;
    delete from auth.users where id = v_uid;   -- cascade → profiles → trigger de transfert
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant  execute on function public.delete_my_account() to authenticated;


-- -----------------------------------------------------------------------------
-- 3. Disponibilité d'un pseudo (écran d'inscription, utilisateur non connecté).
-- -----------------------------------------------------------------------------
create or replace function public.is_username_available(p_username text)
returns boolean language sql stable security definer set search_path = '' as $$
    select lower(p_username) ~ '^[a-z0-9_.]{3,30}$'
       and not exists (select 1 from public.profiles where username = lower(p_username));
$$;

revoke execute on function public.is_username_available(text) from public;
grant  execute on function public.is_username_available(text) to anon, authenticated;

-- Fonctions système non exposées à l'API.
revoke execute on function public.handle_profile_deletion() from public, anon, authenticated;
revoke execute on function public.system_bypass_active() from anon;
