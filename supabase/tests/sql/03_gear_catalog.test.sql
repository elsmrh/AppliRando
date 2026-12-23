-- Catalogue communautaire : soumission, modération, visibilité, notes, fusion.
select tests.new_user('alice');
select tests.new_user('bob');
select tests.new_user('modo');
select tests.set_app_role('modo', 'moderator');

-- @test une soumission utilisateur est forcée en pending avec submitted_by = auteur
select tests.login('alice');
do $$
declare
    v_id uuid;
begin
    insert into public.gear_catalog (name, category_id, status, submitted_by, rating_avg, rating_count, barcode, weight_g)
    values ('Tente Alpha 2', tests.category('tent'), 'approved', tests.uid('bob'), 5, 99, '3700000000017', 1450)
    returning id into v_id;
    perform tests.assert_eq((select status from public.gear_catalog where id = v_id), 'pending'::public.moderation_status, 'statut forcé');
    perform tests.assert_eq((select submitted_by from public.gear_catalog where id = v_id), auth.uid(), 'submitted_by forcé');
    perform tests.assert((select rating_avg is null and rating_count = 0 from public.gear_catalog where id = v_id), 'agrégats remis à zéro');
end $$;

-- @test l'auteur ne peut pas approuver sa propre fiche (statut conservé)
select tests.login('alice');
do $$
begin
    update public.gear_catalog set status = 'approved', name = 'Tente Alpha 2P' where name = 'Tente Alpha 2';
    perform tests.assert_eq((select status from public.gear_catalog where name = 'Tente Alpha 2P'),
        'pending'::public.moderation_status, 'statut toujours pending (le reste est modifiable)');
end $$;

-- @test une fiche non approuvée est invisible des autres utilisateurs
select tests.login('bob');
do $$
begin
    perform tests.assert_eq((select count(*) from public.gear_catalog where name = 'Tente Alpha 2P')::int, 0, 'bob ne voit pas la fiche pending');
    update public.gear_catalog set name = 'vandalisme' where name = 'Tente Alpha 2P';
end $$;
select tests.logout();
select tests.assert_eq((select count(*) from public.gear_catalog where name = 'Tente Alpha 2P')::int, 1, 'bob n''a pas pu modifier');

-- @test un modérateur voit et approuve ; moderated_by / moderated_at renseignés
select tests.login('modo');
do $$
begin
    perform tests.assert_eq((select count(*) from public.gear_catalog where status = 'pending')::int, 1, 'file de modération');
    update public.gear_catalog set status = 'approved' where name = 'Tente Alpha 2P';
    perform tests.assert((select status = 'approved' and moderated_by = auth.uid() and moderated_at is not null
                            from public.gear_catalog where name = 'Tente Alpha 2P'), 'approuvée par modo');
end $$;
select tests.login('bob');
select tests.assert_eq((select count(*) from public.gear_catalog where name = 'Tente Alpha 2P')::int, 1, 'fiche approuvée visible de tous');

-- @test une fois approuvée, l'auteur ne peut plus la modifier
select tests.login('alice');
update public.gear_catalog set weight_g = 1 where name = 'Tente Alpha 2P';
select tests.assert_eq((select weight_g from public.gear_catalog where name = 'Tente Alpha 2P'), 1450, 'poids inchangé');

-- @test rating_avg / rating_count recalculés depuis les notes des casiers (bypass interne du garde-fou)
select tests.login('alice');
insert into public.user_gear (owner_id, catalog_item_id, rating)
select auth.uid(), id, 4 from public.gear_catalog where name = 'Tente Alpha 2P';
select tests.login('bob');
insert into public.user_gear (owner_id, catalog_item_id, rating)
select auth.uid(), id, 5 from public.gear_catalog where name = 'Tente Alpha 2P';
do $$
begin
    perform tests.assert((select rating_avg = 4.50 and rating_count = 2 from public.gear_catalog where name = 'Tente Alpha 2P'),
        'moyenne 4.5 sur 2 notes');
    update public.user_gear set rating = 1 where owner_id = auth.uid();
    perform tests.assert((select rating_avg = 2.50 and rating_count = 2 from public.gear_catalog where name = 'Tente Alpha 2P'),
        'moyenne recalculée après modification');
    delete from public.user_gear where owner_id = auth.uid();
    perform tests.assert((select rating_avg = 4.00 and rating_count = 1 from public.gear_catalog where name = 'Tente Alpha 2P'),
        'moyenne recalculée après suppression');
end $$;

-- @test un utilisateur ne peut pas modifier les agrégats directement (même sur sa fiche pending)
select tests.login('alice');
do $$
declare
    v_id uuid;
begin
    insert into public.gear_catalog (name, category_id) values ('Réchaud Beta', tests.category('stove')) returning id into v_id;
    update public.gear_catalog set rating_avg = 5, rating_count = 1000 where id = v_id;
    perform tests.assert((select rating_avg is null and rating_count = 0 from public.gear_catalog where id = v_id), 'agrégats protégés');
end $$;

-- @test un utilisateur ne peut pas supprimer une fiche du catalogue
select tests.login('alice');
do $$
begin
    delete from public.gear_catalog where name = 'Tente Alpha 2P';
end $$;
select tests.logout();
select tests.assert_eq((select count(*) from public.gear_catalog where name = 'Tente Alpha 2P')::int, 1, 'suppression refusée');

-- @test code-barres unique parmi les fiches vivantes
select tests.login('bob');
select tests.assert_raises($q$insert into public.gear_catalog (name, category_id, barcode) values ('Copie', 1, '3700000000017')$q$,
    '23505', 'doublon de code-barres');

-- @test fusion de doublons : les casiers et checklists sont repointés
select tests.login('bob');
insert into public.gear_catalog (name, category_id) values ('Tente alpha deux', tests.category('tent'));
insert into public.user_gear (owner_id, catalog_item_id, rating)
select auth.uid(), id, 3 from public.gear_catalog where name = 'Tente alpha deux';
select tests.login('modo');
update public.gear_catalog set status = 'merged',
       merged_into_id = (select id from public.gear_catalog where name = 'Tente Alpha 2P')
 where name = 'Tente alpha deux';
-- Vérifications en superutilisateur : le modérateur ne voit pas les casiers privés (RLS).
select tests.logout();
do $$
declare
    v_keep uuid := (select id from public.gear_catalog where name = 'Tente Alpha 2P');
    v_dup  uuid := (select id from public.gear_catalog where name = 'Tente alpha deux');
begin
    perform tests.assert_eq((select status from public.gear_catalog where id = v_dup), 'merged'::public.moderation_status, 'doublon fusionné');
    perform tests.assert_eq((select count(*) from public.user_gear where catalog_item_id = v_dup)::int, 0, 'plus aucun casier sur le doublon');
    perform tests.assert_eq((select count(*) from public.user_gear where catalog_item_id = v_keep)::int, 2, 'casiers repointés');
    perform tests.assert((select rating_count = 2 and rating_avg = 3.50 from public.gear_catalog where id = v_keep), 'notes fusionnées');
    perform tests.assert((select rating_count = 0 from public.gear_catalog where id = v_dup), 'doublon sans note');
end $$;

-- @test un modérateur ne peut pas fusionner sans cible (contrainte merged_consistency)
select tests.login('modo');
select tests.assert_raises($q$update public.gear_catalog set status = 'merged' where name = 'Réchaud Beta'$q$, '23514', 'fusion sans cible');

-- @test signalements : un par utilisateur ouvert, visible du seul auteur et des modérateurs
select tests.login('bob');
do $$
declare
    v_item uuid := (select id from public.gear_catalog where name = 'Tente Alpha 2P');
begin
    insert into public.gear_catalog_reports (catalog_item_id, reporter_id, reason, details)
    values (v_item, auth.uid(), 'incorrect_data', 'Poids faux');
    perform tests.assert_raises(format($q$insert into public.gear_catalog_reports (catalog_item_id, reporter_id, reason) values (%L, auth.uid(), 'spam')$q$, v_item),
        '23505', 'un seul signalement ouvert');
    perform tests.assert_raises(format($q$insert into public.gear_catalog_reports (catalog_item_id, reporter_id, reason) values (%L, auth.uid(), 'duplicate')$q$, v_item),
        null, 'doublon sans cible');
end $$;
select tests.login('alice');
select tests.assert_eq((select count(*) from public.gear_catalog_reports)::int, 0, 'alice ne voit pas le signalement de bob');
select tests.login('modo');
select tests.assert_eq((select count(*) from public.gear_catalog_reports)::int, 1, 'le modérateur voit le signalement');

-- @test recherche floue pg_trgm opérationnelle (schéma extensions)
select tests.login('bob');
select tests.assert((select count(*) from public.gear_catalog where extensions.similarity(name, 'tente alfa') > 0.2) >= 1, 'similarité trigramme');
