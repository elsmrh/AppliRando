-- Projets : membres, invitations, checklist, répartition du sac commun, vues, RLS.
select tests.new_user('olivia');   -- organisatrice
select tests.new_user('paul');
select tests.new_user('quentin');
select tests.new_user('rose');
select tests.new_user('tom');      -- ami invité qui n'acceptera pas
select tests.new_user('sam');      -- inconnu (ni ami, ni membre)
select tests.make_friends('olivia', 'paul');
select tests.make_friends('olivia', 'quentin');
select tests.make_friends('rose', 'olivia');
select tests.make_friends('olivia', 'tom');
select tests.make_friends('paul', 'sam');
update public.user_preferences set default_max_carry_weight_g = 12000 where user_id = tests.uid('olivia');

-- @test le créateur devient automatiquement owner / accepted
select tests.login('olivia');
do $$
declare
    v_p uuid;
    m public.project_members;
begin
    insert into public.projects (owner_id, title, start_date, end_date)
    values (auth.uid(), 'Tour du Queyras', current_date + 30, current_date + 33)
    returning id into v_p;
    select * into m from public.project_members where project_id = v_p;
    perform tests.assert_eq(m.user_id, auth.uid(), 'membre = créateur');
    perform tests.assert_eq(m.role, 'owner'::public.project_role, 'rôle owner');
    perform tests.assert_eq(m.status, 'accepted'::public.member_status, 'statut accepted');
    perform tests.assert(m.joined_at is not null, 'joined_at renseigné');
    perform tests.assert_eq(m.max_carry_weight_g, 12000, 'capacité par défaut reprise des préférences');
end $$;

-- @test on ne peut pas créer un projet au nom d'un autre
select tests.login('paul');
select tests.assert_raises(format($q$insert into public.projects (owner_id, title, start_date, end_date) values (%L, 'x', current_date, current_date)$q$,
    tests.uid('olivia')), '42501', 'owner_id usurpé');

-- @test on ne peut inviter que ses amis
select tests.login('olivia');
do $$
declare
    v_p uuid := (select id from public.projects where title = 'Tour du Queyras');
begin
    insert into public.project_members (project_id, user_id, invited_by)
    select v_p, tests.uid(u), auth.uid() from unnest(array['paul', 'quentin', 'rose', 'tom']) u;
    perform tests.assert_eq((select count(*) from public.project_members where project_id = v_p and status = 'invited')::int, 4, '4 invitations');
    perform tests.assert_raises(format('insert into public.project_members (project_id, user_id, invited_by) values (%L, %L, auth.uid())',
        v_p, tests.uid('sam')), '42501', 'invitation d''un non-ami');
    perform tests.assert_raises(format($q$insert into public.project_members (project_id, user_id, invited_by, role) values (%L, %L, auth.uid(), 'owner')$q$,
        v_p, tests.uid('sam')), '42501', 'invitation en tant que owner');
end $$;

-- @test un invité voit le projet mais ne peut rien ajouter avant d'accepter
select tests.login('paul');
do $$
declare
    v_p uuid := (select id from public.projects where title = 'Tour du Queyras');
begin
    perform tests.assert(v_p is not null, 'l''invité voit le projet');
    perform tests.assert_raises(format($q$insert into public.project_items (project_id, scope, name) values (%L, 'shared', 'Gourde')$q$, v_p),
        '42501', 'item ajouté par un invité');
    perform tests.assert_raises(format($q$insert into public.project_members (project_id, user_id, invited_by) values (%L, %L, auth.uid())$q$,
        v_p, tests.uid('sam')), '42501', 'un simple invité n''invite pas');
end $$;

-- @test un invité ne peut pas accepter à la place d'un autre
-- La RLS rend la ligne d'autrui invisible en écriture : l'UPDATE ne touche aucune ligne.
select tests.login('paul');
update public.project_members set status = 'accepted' where user_id = tests.uid('quentin');
select tests.logout();
select tests.assert_eq((select status from public.project_members where user_id = tests.uid('quentin')),
    'invited'::public.member_status, 'acceptation pour autrui sans effet');

-- @test accepter une invitation renseigne joined_at
select tests.login('paul');
update public.project_members set status = 'accepted' where user_id = auth.uid();
select tests.login('quentin');
update public.project_members set status = 'accepted' where user_id = auth.uid();
select tests.login('rose');
update public.project_members set status = 'accepted', max_carry_weight_g = 8000 where user_id = auth.uid();
select tests.logout();
select tests.assert_eq((select count(*) from public.project_members where status = 'accepted' and joined_at is not null)::int, 4, '4 membres acceptés');

-- @test un membre ne peut pas falsifier sa date d'arrivée ni invited_by (héritage de propriété)
select tests.login('quentin');
select tests.assert_raises($q$update public.project_members set joined_at = '2000-01-01' where user_id = auth.uid()$q$,
    '42501', 'falsification de joined_at');
select tests.assert_raises($q$update public.project_members set invited_by = auth.uid() where user_id = auth.uid()$q$,
    '42501', 'falsification de invited_by');
select tests.logout();
select tests.assert((select joined_at > '2001-01-01' and invited_by = tests.uid('olivia') from public.project_members where user_id = tests.uid('quentin')),
    'joined_at / invited_by inchangés');

-- @test le propriétaire ne peut pas quitter son projet ni perdre son rôle
select tests.login('olivia');
do $$
begin
    perform tests.assert_raises($q$update public.project_members set status = 'left' where user_id = auth.uid()$q$,
        'P0001', 'owner qui quitte', 'propriétaire');
    perform tests.assert_raises($q$update public.project_members set role = 'member' where user_id = auth.uid()$q$,
        'P0001', 'owner rétrogradé', 'owner');
    perform tests.assert_raises(format($q$update public.project_members set role = 'owner' where user_id = %L$q$, tests.uid('paul')),
        'P0001', 'second owner', 'owner');
end $$;

-- @test un simple membre ne change pas les rôles ; l'organisateur oui
select tests.login('paul');
select tests.assert_raises(format($q$update public.project_members set role = 'organizer' where user_id = %L$q$, tests.uid('paul')),
    'P0001', 'auto-promotion', 'organisateur');
select tests.login('olivia');
update public.project_members set role = 'organizer' where user_id = tests.uid('quentin');
select tests.assert_eq((select role from public.project_members where user_id = tests.uid('quentin')), 'organizer'::public.project_role, 'quentin organisateur');

-- @test un organisateur ne peut pas s'approprier le projet (owner_id)
select tests.login('quentin');
do $$
begin
    perform tests.assert_raises($q$update public.projects set owner_id = auth.uid() where title = 'Tour du Queyras'$q$,
        '42501', 'appropriation de owner_id');
    update public.projects set description = 'Boucle 4 jours' where title = 'Tour du Queyras';
    perform tests.assert_eq((select description from public.projects where title = 'Tour du Queyras'), 'Boucle 4 jours', 'l''organisateur édite le projet');
end $$;

-- @test un simple membre ne peut pas modifier le projet
select tests.login('paul');
update public.projects set title = 'Hack' where title = 'Tour du Queyras';
select tests.assert_eq((select count(*) from public.projects where title = 'Tour du Queyras')::int, 1, 'titre inchangé');

-- @test objets personnels : uniquement pour soi
select tests.login('paul');
do $$
declare
    v_p uuid := (select id from public.projects where title = 'Tour du Queyras');
begin
    insert into public.project_items (project_id, scope, personal_for, name, unit_weight_g, quantity)
    values (v_p, 'personal', auth.uid(), 'Chaussettes', 300, 2);
    perform tests.assert_raises(format($q$insert into public.project_items (project_id, scope, personal_for, name) values (%L, 'personal', %L, 'Bonnet')$q$,
        v_p, tests.uid('rose')), '42501', 'objet perso pour autrui');
    perform tests.assert_raises(format($q$insert into public.project_items (project_id, scope, name) values (%L, 'personal', 'Sans titulaire')$q$, v_p),
        null, 'objet perso sans titulaire');
end $$;

-- @test objet issu du casier : snapshot nom / poids / catégorie, uniquement son propre matériel
select tests.login('rose');
insert into public.user_gear (owner_id, custom_name, weight_g, category_id) values (auth.uid(), 'Frontale Petzl', 90, tests.category('headlamp'));
select tests.login('paul');
insert into public.user_gear (owner_id, custom_name, weight_g) values (auth.uid(), 'Réchaud Paul', 250);
do $$
declare
    v_p uuid := (select id from public.projects where title = 'Tour du Queyras');
    v_gear uuid := (select id from public.user_gear where custom_name = 'Réchaud Paul');
    v_rose_gear uuid;
    i public.project_items;
begin
    insert into public.project_items (project_id, scope, user_gear_id, name)
    values (v_p, 'shared', v_gear, 'Réchaud Paul') returning * into i;
    perform tests.assert((i.unit_weight_g = 250 and i.provided_by = auth.uid() and i.added_by = auth.uid()), 'snapshot + provided_by');
    -- rose est co-équipière : son casier est visible…
    select id into v_rose_gear from public.user_gear where custom_name = 'Frontale Petzl';
    perform tests.assert(v_rose_gear is not null, 'casier d''un co-équipier visible');
    -- … mais paul ne peut pas l'apporter à sa place
    perform tests.assert_raises(format($q$insert into public.project_items (project_id, scope, user_gear_id, name) values (%L, 'shared', %L, 'x')$q$,
        v_p, v_rose_gear), 'P0001', 'matériel d''autrui', 'propre matériel');
end $$;

-- @test répartition : 6 rations = 2 + 2 + 2, une 4e affectation est refusée
select tests.login('olivia');
do $$
declare
    v_p uuid := (select id from public.projects where title = 'Tour du Queyras');
    v_item uuid;
begin
    insert into public.project_items (project_id, scope, name, unit_weight_g, quantity)
    values (v_p, 'shared', 'Rations', 500, 6) returning id into v_item;
    insert into public.project_item_assignments (project_id, item_id, carried_by, quantity) values
        (v_p, v_item, tests.uid('paul'), 2),
        (v_p, v_item, tests.uid('quentin'), 2),
        (v_p, v_item, tests.uid('rose'), 2);
    perform tests.assert_eq((select unassigned_quantity from public.project_shared_items_status where item_id = v_item), 0, 'tout est réparti');
    perform tests.assert_raises(format('insert into public.project_item_assignments (project_id, item_id, carried_by, quantity) values (%L, %L, auth.uid(), 1)',
        v_p, v_item), 'P0001', '4e affectation', 'supérieure');
    perform tests.assert_raises(format('update public.project_item_assignments set quantity = 3 where item_id = %L and carried_by = %L',
        v_item, tests.uid('paul')), 'P0001', 'augmentation au-delà du stock', 'supérieure');
end $$;

-- @test le porteur doit être un participant ayant accepté
select tests.login('olivia');
do $$
declare
    v_p uuid := (select id from public.projects where title = 'Tour du Queyras');
    v_item uuid;
begin
    insert into public.project_items (project_id, scope, name, unit_weight_g, quantity)
    values (v_p, 'shared', 'Tente 3P', 2000, 1) returning id into v_item;
    perform tests.assert_raises(format('insert into public.project_item_assignments (project_id, item_id, carried_by) values (%L, %L, %L)',
        v_p, v_item, tests.uid('tom')), 'P0001', 'porteur invité non accepté', 'Le porteur');
    perform tests.assert_raises(format('insert into public.project_item_assignments (project_id, item_id, carried_by) values (%L, %L, %L)',
        v_p, v_item, tests.uid('sam')), 'P0001', 'porteur non membre', 'Le porteur');
    insert into public.project_item_assignments (project_id, item_id, carried_by) values (v_p, v_item, auth.uid());
end $$;

-- @test on ne répartit que le sac commun
select tests.login('paul');
select tests.assert_raises(format('insert into public.project_item_assignments (project_id, item_id, carried_by) select project_id, id, auth.uid() from public.project_items where name = %L',
    'Chaussettes'), 'P0001', 'affectation d''un objet perso', 'sac commun');

-- @test un simple membre se porte volontaire mais n'affecte pas les autres
select tests.login('paul');
do $$
declare
    v_item uuid := (select id from public.project_items where name = 'Réchaud Paul');
begin
    perform tests.assert_raises(format('insert into public.project_item_assignments (project_id, item_id, carried_by) select project_id, id, %L from public.project_items where id = %L',
        tests.uid('rose'), v_item), '42501', 'affectation imposée à autrui');
    insert into public.project_item_assignments (project_id, item_id, carried_by)
    select project_id, id, auth.uid() from public.project_items where id = v_item;
end $$;

-- @test vue project_member_loads : perso + part du commun
select tests.login('paul');
do $$
declare
    l record;
begin
    select * into l from public.project_member_loads where user_id = auth.uid();
    perform tests.assert_eq(l.personal_weight_g, 600::bigint, 'perso : 2 × 300 g');
    perform tests.assert_eq(l.shared_weight_g, 1250::bigint, 'commun : 2 × 500 g + réchaud 250 g');
    perform tests.assert_eq(l.total_weight_g, 1850::bigint, 'total');
    select * into l from public.project_member_loads where user_id = tests.uid('olivia');
    perform tests.assert((l.shared_weight_g = 2000 and l.personal_weight_g = 0 and l.max_carry_weight_g = 12000), 'charge olivia');
    select * into l from public.project_member_loads where user_id = tests.uid('rose');
    perform tests.assert((l.total_weight_g = 1000 and l.max_carry_weight_g = 8000), 'charge rose');
    perform tests.assert_eq((select count(*) from public.project_member_loads)::int, 4, 'seuls les membres acceptés (tom exclu)');
end $$;

-- @test quitter le projet supprime mes affectations et libère ce que je prêtais
select tests.login('paul');
do $$
begin
    update public.project_members set status = 'left' where user_id = auth.uid();
end $$;
select tests.logout();
do $$
begin
    perform tests.assert_eq((select count(*) from public.project_item_assignments where carried_by = tests.uid('paul'))::int, 0, 'affectations supprimées');
    perform tests.assert_eq((select unassigned_quantity from public.project_shared_items_status where name = 'Rations'), 2, '2 rations à réattribuer');
    perform tests.assert((select provided_by is null from public.project_items where name = 'Réchaud Paul'), 'provided_by libéré');
end $$;

-- @test après départ, l'ancien membre ne voit plus le projet
select tests.login('paul');
select tests.assert_eq((select count(*) from public.projects)::int, 0, 'projet invisible après départ');

-- @test un inconnu ne voit rien du projet
select tests.login('sam');
do $$
begin
    perform tests.assert_eq((select count(*) from public.projects)::int, 0, 'projects');
    perform tests.assert_eq((select count(*) from public.project_members)::int, 0, 'project_members');
    perform tests.assert_eq((select count(*) from public.project_items)::int, 0, 'project_items');
    perform tests.assert_eq((select count(*) from public.project_item_assignments)::int, 0, 'assignments');
    perform tests.assert_eq((select count(*) from public.project_member_loads)::int, 0, 'vue loads');
    perform tests.assert_eq((select count(*) from public.project_shared_items_status)::int, 0, 'vue shared status');
    perform tests.assert_eq((select count(*) from public.project_weather_forecasts)::int, 0, 'forecasts');
    perform tests.assert_eq((select count(*) from public.user_gear where custom_name = 'Frontale Petzl')::int, 0, 'casier non partagé');
end $$;

-- @test les prévisions météo ne sont pas modifiables par un membre, seulement par service_role
select tests.login('olivia');
select tests.assert_raises($q$insert into public.project_weather_forecasts (project_id, forecast_date, temp_min_c)
    select id, current_date + 30, 2 from public.projects where title = 'Tour du Queyras'$q$, '42501', 'écriture météo par un membre');
select tests.logout();
set role service_role;
insert into public.project_weather_forecasts (project_id, forecast_date, temp_min_c)
select id, current_date + 30, 2 from public.projects where title = 'Tour du Queyras';
reset role;
select tests.login('rose');
do $$
begin
    perform tests.assert_eq((select count(*) from public.project_weather_forecasts)::int, 1, 'un membre lit la météo');
    update public.project_weather_forecasts set temp_min_c = 30;
    perform tests.assert_eq((select temp_min_c from public.project_weather_forecasts), 2.0, 'mise à jour ignorée (aucune policy)');
end $$;

-- @test supprimer le projet (owner) supprime tout en cascade
select tests.login('quentin');
delete from public.projects where title = 'Tour du Queyras';
select tests.logout();
select tests.assert_eq((select count(*) from public.projects)::int, 1, 'un organisateur non-owner ne supprime pas');
select tests.login('olivia');
delete from public.projects where title = 'Tour du Queyras';
select tests.logout();
do $$
begin
    perform tests.assert_eq((select count(*) from public.projects)::int, 0, 'projet supprimé');
    perform tests.assert_eq((select count(*) from public.project_members)::int, 0, 'membres supprimés');
    perform tests.assert_eq((select count(*) from public.project_items)::int, 0, 'items supprimés');
    perform tests.assert_eq((select count(*) from public.project_weather_forecasts)::int, 0, 'météo supprimée');
end $$;
