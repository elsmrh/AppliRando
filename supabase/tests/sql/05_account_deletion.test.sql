-- Arbitrages PO (itération 1) : suppression de compte d'un organisateur.
--  - transfert de propriété au participant ACCEPTÉ le plus ancien ;
--  - clôture du projet s'il était seul (cancelled si futur, completed si passé) ;
--  - RPC delete_my_account() et is_username_available().
select tests.new_user('alex');     -- organisateur qui supprimera son compte
select tests.new_user('bea');      -- acceptée en 2e
select tests.new_user('chloe');    -- acceptée en 1re → héritière
select tests.new_user('dan');      -- seulement invité
select tests.new_user('eve');
select tests.make_friends('alex', 'bea');
select tests.make_friends('alex', 'chloe');
select tests.make_friends('alex', 'dan');
select tests.make_friends('alex', 'eve');

-- Projets d'alex (créés en superutilisateur pour maîtriser les dates d'arrivée).
insert into public.projects (owner_id, title, start_date, end_date) values
    (tests.uid('alex'), 'Groupe GR20',    current_date + 20, current_date + 30),
    (tests.uid('alex'), 'Solo futur',     current_date + 10, current_date + 11),
    (tests.uid('alex'), 'Solo passé',     current_date - 30, current_date - 28),
    (tests.uid('alex'), 'Invités seuls',  current_date + 5,  current_date + 6);

insert into public.project_members (project_id, user_id, role, status, invited_by, joined_at)
select p.id, tests.uid(v.u), v.r::public.project_role, v.s::public.member_status, tests.uid('alex'), v.j::timestamptz
from (values
    ('Groupe GR20',   'bea',   'organizer', 'accepted', '2026-02-01'),
    ('Groupe GR20',   'chloe', 'member',    'accepted', '2026-01-15'),
    ('Groupe GR20',   'dan',   'member',    'invited',  null),
    ('Invités seuls', 'eve',   'member',    'invited',  null)
) as v(t, u, r, s, j)
join public.projects p on p.title = v.t;

-- Matériel : un objet perso d'alex et une affectation d'alex dans le sac commun.
insert into public.project_items (project_id, scope, personal_for, name, unit_weight_g)
select id, 'personal', tests.uid('alex'), 'Duvet alex', 900 from public.projects where title = 'Groupe GR20';
insert into public.project_items (project_id, scope, name, unit_weight_g, quantity)
select id, 'shared', 'Rations GR20', 400, 3 from public.projects where title = 'Groupe GR20';
insert into public.project_item_assignments (project_id, item_id, carried_by, quantity)
select project_id, id, tests.uid('alex'), 2 from public.project_items where name = 'Rations GR20';
insert into public.project_item_assignments (project_id, item_id, carried_by, quantity)
select project_id, id, tests.uid('chloe'), 1 from public.project_items where name = 'Rations GR20';

-- Suppression du compte d'alex (comme le ferait GoTrue / la console admin).
delete from auth.users where id = tests.uid('alex');

-- @test le profil d'alex est supprimé, ses projets ne le sont pas
select tests.assert_eq((select count(*) from public.profiles where username = 'alex')::int, 0, 'profil supprimé');
select tests.assert_eq((select count(*) from public.projects where title in ('Groupe GR20', 'Solo futur', 'Solo passé', 'Invités seuls'))::int,
    4, 'aucun projet supprimé en cascade');

-- @test propriété transférée au participant accepté le plus ancien (chloe, pas bea)
do $$
declare
    v_p uuid := (select id from public.projects where title = 'Groupe GR20');
begin
    perform tests.assert_eq((select owner_id from public.projects where id = v_p), tests.uid('chloe'), 'owner_id = chloe');
    perform tests.assert_eq((select role from public.project_members where project_id = v_p and user_id = tests.uid('chloe')),
        'owner'::public.project_role, 'chloe a le rôle owner');
    perform tests.assert_eq((select role from public.project_members where project_id = v_p and user_id = tests.uid('bea')),
        'organizer'::public.project_role, 'bea reste organisatrice');
    perform tests.assert_eq((select count(*) from public.project_members where project_id = v_p and role = 'owner')::int, 1, 'un seul owner');
    perform tests.assert_eq((select status from public.projects where id = v_p), 'planned'::public.project_status, 'projet toujours actif');
    perform tests.assert_eq((select count(*) from public.project_members where project_id = v_p and user_id = tests.uid('dan'))::int,
        1, 'l''invitation de dan est conservée (le projet continue)');
end $$;

-- @test les affaires d'alex quittent le projet, le reste du sac commun est intact
do $$
begin
    perform tests.assert_eq((select count(*) from public.project_items where name = 'Duvet alex')::int, 0, 'objet perso supprimé');
    perform tests.assert_eq((select unassigned_quantity from public.project_shared_items_status where name = 'Rations GR20'),
        2, '2 rations à réattribuer');
    perform tests.assert_eq((select count(*) from public.project_item_assignments a
                             join public.project_items i on i.id = a.item_id where i.name = 'Rations GR20')::int,
        1, 'l''affectation de chloe subsiste');
end $$;

-- @test la nouvelle propriétaire administre le projet
select tests.login('chloe');
update public.projects set description = 'Repris par chloe' where title = 'Groupe GR20';
select tests.logout();
select tests.assert_eq((select description from public.projects where title = 'Groupe GR20'), 'Repris par chloe', 'chloe peut éditer');

-- @test projet solo futur → cancelled, sans propriétaire
select tests.assert((select status = 'cancelled' and owner_id is null from public.projects where title = 'Solo futur'), 'solo futur clos (cancelled)');

-- @test projet solo passé → completed, sans propriétaire
select tests.assert((select status = 'completed' and owner_id is null from public.projects where title = 'Solo passé'), 'solo passé clos (completed)');

-- @test projet sans membre accepté → clos et invitations en suspens supprimées
do $$
declare
    v_p uuid := (select id from public.projects where title = 'Invités seuls');
begin
    perform tests.assert_eq((select status from public.projects where id = v_p), 'cancelled'::public.project_status, 'clos');
    perform tests.assert_eq((select count(*) from public.project_members where project_id = v_p)::int, 0, 'invitation d''eve supprimée');
end $$;

-- @test un projet déjà annulé conserve son statut
select tests.new_user('fred');
insert into public.projects (owner_id, title, start_date, end_date, status)
values (tests.uid('fred'), 'Déjà annulé', current_date - 10, current_date - 9, 'cancelled');
delete from auth.users where id = tests.uid('fred');
select tests.assert_eq((select status from public.projects where title = 'Déjà annulé'), 'cancelled'::public.project_status, 'statut conservé');

-- @test le bypass système n'est plus actif après la suppression
select tests.assert(not public.system_bypass_active(), 'balise.system_op remis à off');

-- @test delete_my_account() : un utilisateur supprime son propre compte
select tests.login('bea');
select public.delete_my_account();
select tests.logout();
select tests.assert_eq((select count(*) from auth.users where email = 'bea@test.local')::int, 0, 'compte auth supprimé');
select tests.assert_eq((select count(*) from public.profiles where username = 'bea')::int, 0, 'profil supprimé');

-- @test delete_my_account() refusé à anon
select tests.login_anon();
select tests.assert_raises('select public.delete_my_account()', '42501', 'anon ne peut pas supprimer de compte');

-- @test is_username_available : libre, pris, invalide (insensible à la casse)
select tests.login_anon();
select tests.assert(public.is_username_available('nouveau_rando'), 'pseudo libre');
select tests.assert(not public.is_username_available('chloe'), 'pseudo pris');
select tests.assert(not public.is_username_available('CHLOE'), 'pseudo pris (casse)');
select tests.assert(not public.is_username_available('ab'), 'pseudo trop court');
select tests.assert(not public.is_username_available('pas valide!'), 'caractères interdits');
