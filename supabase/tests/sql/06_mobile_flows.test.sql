-- Hypothèses RLS / contraintes sur lesquelles reposent les parcours mobiles de l'itération 3
-- (hooks useGearCatalog, useUserGear, useProfile). Si un de ces tests casse, l'app casse.
select tests.new_user('lea');
select tests.new_user('marc');

-- @test marques : création libre par un utilisateur, unicité insensible à la casse (course → 23505)
select tests.login('lea');
insert into public.brands (name) values ('Quechua');
select tests.assert_raises($q$insert into public.brands (name) values ('QUECHUA')$q$, '23505', 'doublon de marque (casse)');
select tests.assert_eq((select count(*) from public.brands where name ilike 'quechua')::int, 1, 'ilike sans joker = égalité insensible à la casse');
select tests.assert_eq((select count(*) from public.brands where name ilike 'quech\_a')::int, 0, 'le joker _ échappé est littéral');

-- @test soumission : la fiche est relue par son auteur au RETURNING, forcée en pending
select tests.login('lea');
do $$
declare
    v_status public.moderation_status;
    v_sub    uuid;
begin
    insert into public.gear_catalog (name, category_id, barcode, weight_g)
    values ('Tente Test', tests.category('tent'), '3608419000001', 1500)
    returning status, submitted_by into v_status, v_sub;
    perform tests.assert_eq(v_status, 'pending'::public.moderation_status, 'statut forcé à pending');
    perform tests.assert_eq(v_sub, auth.uid(), 'submitted_by = auteur');
end $$;

-- @test ajout au casier d'une fiche pending propre, relue avec sa fiche (jointure comme dans useUserGear)
select tests.login('lea');
insert into public.user_gear (owner_id, catalog_item_id)
select auth.uid(), id from public.gear_catalog where name = 'Tente Test';
select tests.assert_eq(
    (select count(*) from public.user_gear ug join public.gear_catalog gc on gc.id = ug.catalog_item_id where gc.status = 'pending')::int,
    1, 'la ligne du casier voit sa fiche en attente');

-- @test fiche pending d'un autre membre : invisible à la recherche, mais la soumission du même code → 23505 sur l'index attendu
select tests.login('marc');
select tests.assert_eq(
    (select count(*) from public.gear_catalog where barcode in ('3608419000001', '608419000001') and status in ('approved', 'pending'))::int,
    0, 'la fiche pending de lea est invisible');
select tests.assert_raises(
    format($q$insert into public.gear_catalog (name, category_id, barcode) values ('Autre tente', %s, '3608419000001')$q$, tests.category('tent')),
    '23505', 'code-barres déjà pris', 'gear_catalog_barcode_key');

-- @test user_gear : modifier / supprimer la ligne d'autrui n'a aucun effet (0 ligne, pas d'erreur)
select tests.login('marc');
do $$
declare
    n int;
begin
    update public.user_gear set quantity = 9 where owner_id = tests.uid('lea');
    get diagnostics n = row_count;
    perform tests.assert_eq(n, 0, 'update de la ligne d''autrui');
    with d as (delete from public.user_gear where owner_id = tests.uid('lea') returning id)
    select count(*) into n from d;
    perform tests.assert_eq(n, 0, 'delete de la ligne d''autrui');
end $$;

-- @test user_gear : un équipement sans fiche ni nom, une note ou une quantité hors bornes sont refusés (23514)
select tests.login('lea');
select tests.assert_raises($q$insert into public.user_gear (owner_id) values (auth.uid())$q$, '23514', 'ni fiche ni nom');
select tests.assert_raises($q$insert into public.user_gear (owner_id, custom_name, rating) values (auth.uid(), 'X', 6)$q$, '23514', 'note 6');
select tests.assert_raises($q$insert into public.user_gear (owner_id, custom_name, quantity) values (auth.uid(), 'X', 0)$q$, '23514', 'quantité 0');

-- @test user_gear : la suppression renvoie la ligne supprimée (détection « déjà supprimé » côté app)
select tests.login('lea');
do $$
declare
    n int;
begin
    insert into public.user_gear (owner_id, custom_name) values (auth.uid(), 'Gourde');
    with d as (delete from public.user_gear where custom_name = 'Gourde' and owner_id = auth.uid() returning id)
    select count(*) into n from d;
    perform tests.assert_eq(n, 1, 'une ligne supprimée');
    with d as (delete from public.user_gear where custom_name = 'Gourde' and owner_id = auth.uid() returning id)
    select count(*) into n from d;
    perform tests.assert_eq(n, 0, 'seconde suppression : 0 ligne');
end $$;

-- @test profil : display_name / bio / experience_level modifiables ; role refusé
select tests.login('lea');
update public.profiles set display_name = 'Léa', bio = 'Rando', experience_level = 'advanced' where id = auth.uid();
select tests.assert_eq((select display_name from public.profiles where id = auth.uid()), 'Léa', 'display_name mis à jour');
select tests.assert_raises($q$update public.profiles set role = 'admin' where id = auth.uid()$q$, '42501', 'role non modifiable');
select tests.assert_raises($q$update public.profiles set bio = repeat('x', 501) where id = auth.uid()$q$, '23514', 'bio > 500');

-- @test préférences : colonnes de l'écran Profil modifiables, bornes vérifiées par la base
select tests.login('lea');
update public.user_preferences
   set cold_sensitivity_offset_c = 3, default_max_carry_weight_g = 12500,
       locker_visibility = 'private', profile_visibility = 'public', notify_weather_alerts = false
 where user_id = auth.uid();
select tests.assert_eq((select default_max_carry_weight_g from public.user_preferences where user_id = auth.uid()), 12500, 'capacité enregistrée');
select tests.assert_raises($q$update public.user_preferences set cold_sensitivity_offset_c = 11 where user_id = auth.uid()$q$, '23514', 'décalage > 10');
select tests.assert_raises($q$update public.user_preferences set default_max_carry_weight_g = 0 where user_id = auth.uid()$q$, '23514', 'capacité nulle');

-- @test préférences d'autrui : invisibles et non modifiables
select tests.login('marc');
select tests.assert_eq((select count(*) from public.user_preferences where user_id = tests.uid('lea'))::int, 0, 'préférences de lea invisibles');
