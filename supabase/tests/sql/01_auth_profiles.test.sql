-- Inscription, profils, préférences, droits par colonne, RPC d'authentification.
select tests.new_user('alice');
select tests.new_user('bob');

-- @test l'inscription crée le profil et les préférences par défaut
do $$
declare
    v_id uuid := tests.create_user('claire@test.local',
        '{"username": "Claire_70", "display_name": "Claire D.", "avatar_url": "https://x/a.png"}');
    p public.profiles;
    up public.user_preferences;
begin
    select * into p from public.profiles where id = v_id;
    perform tests.assert(p.id is not null, 'profil créé');
    perform tests.assert_eq(p.username, 'claire_70', 'pseudo mis en minuscules');
    perform tests.assert_eq(p.display_name, 'Claire D.', 'display_name repris des métadonnées');
    perform tests.assert_eq(p.avatar_url, 'https://x/a.png', 'avatar repris des métadonnées');
    perform tests.assert_eq(p.role, 'user'::public.app_role, 'rôle par défaut = user');
    select * into up from public.user_preferences where user_id = v_id;
    perform tests.assert(up.user_id is not null, 'préférences créées');
    perform tests.assert_eq(up.locale, 'fr-FR', 'locale par défaut');
    perform tests.assert_eq(up.locker_visibility, 'friends'::public.visibility, 'casier visible des amis par défaut');
end $$;

-- @test pseudo invalide → repli sur rando_xxxxxxxxxx
do $$
declare
    v_id uuid := tests.create_user('bad@test.local', '{"username": "a!"}');
begin
    perform tests.assert_eq((select username from public.profiles where id = v_id),
        'rando_' || substr(replace(v_id::text, '-', ''), 1, 10), 'pseudo de repli');
end $$;

-- @test pseudo absent → repli sur rando_xxxxxxxxxx
do $$
declare
    v_id uuid := tests.create_user('none@test.local', null);
begin
    perform tests.assert((select username from public.profiles where id = v_id) ~ '^rando_[0-9a-f]{10}$', 'pseudo de repli');
end $$;

-- @test pseudo déjà pris (casse différente) → repli, pas d'erreur d'inscription
do $$
declare
    v_id uuid := tests.create_user('alice2@test.local', '{"username": "ALICE"}');
begin
    perform tests.assert((select username from public.profiles where id = v_id) like 'rando\_%', 'pseudo de repli');
    perform tests.assert_eq((select count(*) from public.profiles where username = 'alice')::int, 1, 'alice reste unique');
end $$;

-- @test un utilisateur modifie son profil mais pas sa colonne role
select tests.login('alice');
do $$
begin
    perform tests.assert_ok($q$ update public.profiles set bio = 'Randonneuse', display_name = 'Alice' where id = auth.uid() $q$,
        'mise à jour des colonnes autorisées');
    perform tests.assert_eq((select bio from public.profiles where id = auth.uid()), 'Randonneuse', 'bio modifiée');
    perform tests.assert_raises($q$ update public.profiles set role = 'admin' where id = auth.uid() $q$,
        '42501', 'auto-promotion modérateur interdite');
end $$;

-- @test un utilisateur ne peut pas modifier le profil d'un autre
select tests.login('alice');
do $$
begin
    update public.profiles set bio = 'piraté' where id = tests.uid('bob');
    perform tests.assert((select bio from public.profiles where id = tests.uid('bob')) is null, 'profil de bob intact');
end $$;

-- @test les préférences sont strictement privées
select tests.login('alice');
do $$
begin
    perform tests.assert_eq((select count(*) from public.user_preferences)::int, 1, 'alice ne voit que ses préférences');
    update public.user_preferences set cold_sensitivity_offset_c = 3 where user_id = tests.uid('bob');
    update public.user_preferences set cold_sensitivity_offset_c = 2 where user_id = auth.uid();
end $$;
select tests.logout();
do $$
begin
    perform tests.assert_eq((select cold_sensitivity_offset_c from public.user_preferences where user_id = tests.uid('bob')), 0::smallint, 'préférences de bob intactes');
    perform tests.assert_eq((select cold_sensitivity_offset_c from public.user_preferences where user_id = tests.uid('alice')), 2::smallint, 'préférences d''alice modifiées');
end $$;

-- @test anon ne peut lire aucune table métier
select tests.login_anon();
do $$
begin
    perform tests.assert_raises('select * from public.profiles', '42501', 'anon ne lit pas profiles');
    perform tests.assert_raises('select * from public.gear_catalog', '42501', 'anon ne lit pas gear_catalog');
    perform tests.assert_raises('select * from public.project_member_loads', '42501', 'anon ne lit pas les vues');
end $$;

-- @test anon ne peut pas appeler les helpers RLS (are_friends, is_moderator…)
select tests.login_anon();
do $$
begin
    perform tests.assert_raises(format('select public.are_friends(%L, %L)', tests.uid('alice'), tests.uid('bob')),
        '42501', 'anon ne sonde pas le graphe d''amis');
    perform tests.assert_raises('select public.is_moderator()', '42501', 'anon n''appelle pas is_moderator');
    perform tests.assert_raises('select public.delete_my_account()', '42501', 'anon n''appelle pas delete_my_account');
end $$;

-- @test is_username_available appelable par anon
select tests.login_anon();
do $$
begin
    perform tests.assert_eq(public.is_username_available('alice'), false, 'pseudo pris');
    perform tests.assert_eq(public.is_username_available('ALICE'), false, 'pseudo pris (casse)');
    perform tests.assert_eq(public.is_username_available('nouveau_rando'), true, 'pseudo libre');
    perform tests.assert_eq(public.is_username_available('ab'), false, 'pseudo trop court');
    perform tests.assert_eq(public.is_username_available('avec espace'), false, 'caractères interdits');
end $$;

-- @test auth.uid() lit aussi l'ancien claim request.jwt.claim.sub
do $$
begin
    perform set_config('request.jwt.claims', '', true);
    perform set_config('request.jwt.claim.sub', tests.uid('bob')::text, true);
    perform tests.assert_eq(auth.uid(), tests.uid('bob'), 'claim.sub');
end $$;
