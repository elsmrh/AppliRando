-- Amitiés : demandes, réponses, unicité de la paire, blocage.
select tests.new_user('alice');
select tests.new_user('bob');
select tests.new_user('carol');
select tests.new_user('dave');

-- @test alice envoie une demande à bob (statut pending)
select tests.login('alice');
do $$
begin
    insert into public.friendships (requester_id, addressee_id) values (auth.uid(), tests.uid('bob'));
    perform tests.assert_eq((select status from public.friendships where addressee_id = tests.uid('bob')),
        'pending'::public.friendship_status, 'demande en attente');
end $$;

-- @test on ne peut pas créer une demande au nom d'un autre ni déjà acceptée
select tests.login('alice');
do $$
begin
    perform tests.assert_raises(format('insert into public.friendships (requester_id, addressee_id) values (%L, %L)',
        tests.uid('carol'), tests.uid('dave')), '42501', 'usurpation du demandeur');
    perform tests.assert_raises(format($q$insert into public.friendships (requester_id, addressee_id, status) values (auth.uid(), %L, 'accepted')$q$,
        tests.uid('carol')), '42501', 'demande auto-acceptée');
    perform tests.assert_raises('insert into public.friendships (requester_id, addressee_id) values (auth.uid(), auth.uid())',
        '23514', 'amitié avec soi-même');
end $$;

-- @test la paire inverse (bob → alice) est rejetée
select tests.login('bob');
select tests.assert_raises(format('insert into public.friendships (requester_id, addressee_id) values (auth.uid(), %L)', tests.uid('alice')),
    '23505', 'doublon de paire inversée');

-- @test le demandeur ne peut pas accepter sa propre demande
select tests.login('alice');
select tests.assert_raises(format($q$update public.friendships set status = 'accepted' where addressee_id = %L$q$, tests.uid('bob')),
    'P0001', 'auto-acceptation', 'Seul le destinataire');

-- @test le destinataire accepte ; responded_at renseigné ; are_friends vrai
select tests.login('bob');
do $$
begin
    update public.friendships set status = 'accepted' where requester_id = tests.uid('alice');
    perform tests.assert_eq((select status from public.friendships where requester_id = tests.uid('alice')),
        'accepted'::public.friendship_status, 'acceptée');
    perform tests.assert((select responded_at from public.friendships where requester_id = tests.uid('alice')) is not null, 'responded_at');
    perform tests.assert(public.are_friends(tests.uid('alice'), tests.uid('bob')), 'are_friends');
    perform tests.assert_raises(format($q$update public.friendships set status = 'pending' where requester_id = %L$q$, tests.uid('alice')),
        'P0001', 'retour en arrière interdit', 'Transition interdite');
end $$;

-- @test les participants d'une relation sont immuables
select tests.login('bob');
select tests.assert_raises(format('update public.friendships set requester_id = %L where requester_id = %L', tests.uid('carol'), tests.uid('alice')),
    null, 'changement de participant');

-- @test un tiers ne voit pas les relations des autres
select tests.login('carol');
select tests.assert_eq((select count(*) from public.friendships)::int, 0, 'carol ne voit rien');

-- @test blocage : visible du bloqueur, invisible du bloqué
select tests.login('carol');
insert into public.friendships (requester_id, addressee_id) values (tests.uid('carol'), tests.uid('dave'));
select tests.login('dave');
do $$
begin
    update public.friendships set status = 'blocked' where requester_id = tests.uid('carol');
    perform tests.assert_eq((select blocked_by from public.friendships where requester_id = tests.uid('carol')),
        auth.uid(), 'blocked_by = bloqueur');
end $$;
select tests.login('carol');
do $$
begin
    perform tests.assert_eq((select count(*) from public.friendships)::int, 0, 'le bloqué ne voit pas la relation');
    delete from public.friendships where addressee_id = tests.uid('dave');
end $$;
select tests.logout();
select tests.assert_eq((select count(*) from public.friendships where addressee_id = tests.uid('dave'))::int, 1, 'le bloqué ne peut pas supprimer le blocage');
select tests.login('dave');
do $$
begin
    perform tests.assert_eq((select count(*) from public.friendships)::int, 1, 'le bloqueur voit la relation');
    perform tests.assert(not public.are_friends(tests.uid('carol'), tests.uid('dave')), 'bloqués ≠ amis');
end $$;
