-- =============================================================================
-- BALISE — Migration initiale : schéma relationnel complet
-- Cible   : Supabase (PostgreSQL 15+)
-- Auteur  : Lead Dev (Antigravity)
-- Date    : 2026-11-12
--
-- Sommaire
--   0. Extensions
--   1. Types énumérés
--   2. Utilisateurs        : profiles, user_preferences
--   3. Amis                : friendships
--   4. Inventaire global   : categories, brands, gear_catalog, gear_catalog_reports
--   5. Inventaire perso    : user_gear
--   6. Projets & météo     : projects, project_weather_forecasts, weather_gear_rules
--   7. Participants & sac  : project_members, project_items, project_item_assignments
--   8. Fonctions utilitaires (RLS helpers)
--   9. Triggers (intégrité métier)
--  10. Vues
--  11. Row Level Security (policies)
--  12. Privilèges colonnes
--  13. Realtime
-- =============================================================================


-- =============================================================================
-- 0. EXTENSIONS
-- =============================================================================
create extension if not exists pg_trgm with schema extensions;   -- recherche floue catalogue


-- =============================================================================
-- 1. TYPES ÉNUMÉRÉS
-- =============================================================================
create type public.app_role            as enum ('user', 'moderator', 'admin');
create type public.experience_level    as enum ('beginner', 'intermediate', 'advanced', 'expert');
create type public.unit_system         as enum ('metric', 'imperial');
create type public.visibility          as enum ('public', 'friends', 'private');
create type public.friendship_status   as enum ('pending', 'accepted', 'declined', 'blocked');
create type public.moderation_status   as enum ('pending', 'approved', 'rejected', 'merged');
create type public.report_reason       as enum ('duplicate', 'incorrect_data', 'inappropriate', 'spam', 'other');
create type public.report_status       as enum ('open', 'resolved', 'dismissed');
create type public.gear_condition      as enum ('new', 'good', 'worn', 'needs_repair', 'retired');
create type public.weather_condition   as enum ('rain', 'snow', 'wind', 'cold', 'heat', 'sun');
create type public.project_status      as enum ('draft', 'planned', 'ongoing', 'completed', 'cancelled');
create type public.project_role        as enum ('owner', 'organizer', 'member');
create type public.member_status       as enum ('invited', 'accepted', 'declined', 'left');
create type public.item_scope          as enum ('personal', 'shared');
create type public.item_status         as enum ('to_find', 'planned', 'packed');
create type public.weather_metric      as enum ('temp_min_c', 'temp_max_c', 'apparent_temp_min_c',
                                                'precip_probability', 'precip_mm', 'snowfall_cm',
                                                'wind_kmh', 'gust_kmh', 'uv_index');
create type public.comparison_operator as enum ('lt', 'lte', 'gt', 'gte');
create type public.rule_priority       as enum ('required', 'recommended');


-- =============================================================================
-- 2. UTILISATEURS
-- =============================================================================

-- Profil public, 1-1 avec auth.users (créé automatiquement par trigger).
create table public.profiles (
    id                uuid primary key references auth.users (id) on delete cascade,
    username          text not null unique
                      constraint username_format check (username ~ '^[a-z0-9_.]{3,30}$'),
    display_name      text check (char_length(display_name) <= 60),
    avatar_url        text,
    bio               text check (char_length(bio) <= 500),
    experience_level  public.experience_level not null default 'beginner',
    role              public.app_role not null default 'user',   -- modération (non modifiable par l'user)
    created_at        timestamptz not null default now(),
    updated_at        timestamptz not null default now()
);
comment on table public.profiles is 'Profil public du randonneur (1-1 avec auth.users).';

-- Préférences privées (séparées du profil pour une RLS stricte "self only").
create table public.user_preferences (
    user_id                     uuid primary key references public.profiles (id) on delete cascade,
    unit_system                 public.unit_system not null default 'metric',
    locale                      text not null default 'fr-FR',
    cold_sensitivity_offset_c   smallint not null default 0
                                check (cold_sensitivity_offset_c between -10 and 10), -- "frileux" : décale les seuils météo
    default_max_carry_weight_g  integer check (default_max_carry_weight_g > 0),
    profile_visibility          public.visibility not null default 'friends',
    locker_visibility           public.visibility not null default 'friends',
    notify_friend_requests      boolean not null default true,
    notify_project_updates      boolean not null default true,
    notify_weather_alerts       boolean not null default true,
    updated_at                  timestamptz not null default now()
);
comment on column public.user_preferences.cold_sensitivity_offset_c is
    'Décalage (°C) appliqué aux seuils de température des règles météo pour cet utilisateur.';


-- =============================================================================
-- 3. AMIS — une seule ligne par paire, orientée (demandeur → destinataire)
-- =============================================================================
create table public.friendships (
    id            uuid primary key default gen_random_uuid(),
    requester_id  uuid not null references public.profiles (id) on delete cascade,
    addressee_id  uuid not null references public.profiles (id) on delete cascade,
    status        public.friendship_status not null default 'pending',
    blocked_by    uuid references public.profiles (id) on delete cascade,
    created_at    timestamptz not null default now(),
    responded_at  timestamptz,
    constraint no_self_friendship check (requester_id <> addressee_id),
    constraint blocked_by_consistency check ((status = 'blocked') = (blocked_by is not null)),
    constraint blocked_by_is_party check (blocked_by is null or blocked_by in (requester_id, addressee_id))
);
-- Unicité de la paire quel que soit le sens (A→B interdit si B→A existe).
create unique index friendships_pair_key
    on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id, status);
create index friendships_requester_idx on public.friendships (requester_id, status);


-- =============================================================================
-- 4. INVENTAIRE GLOBAL (base communautaire modérée)
-- =============================================================================
create table public.categories (
    id                       integer generated always as identity primary key,
    slug                     text not null unique,
    name                     text not null,
    parent_id                integer references public.categories (id) on delete restrict,
    icon                     text,
    sort_order               smallint not null default 0,
    is_shared_by_default     boolean not null default false  -- ex: tente, réchaud → proposé en "sac commun"
);
create index categories_parent_idx on public.categories (parent_id);

create table public.brands (
    id          integer generated always as identity primary key,
    name        text not null,
    website     text,
    created_at  timestamptz not null default now()
);
create unique index brands_name_key on public.brands (lower(name));

create table public.gear_catalog (
    id                 uuid primary key default gen_random_uuid(),
    name               text not null check (char_length(name) between 2 and 120),
    brand_id           integer references public.brands (id) on delete set null,
    category_id        integer not null references public.categories (id) on delete restrict,
    model_year         smallint check (model_year between 1950 and 2100),
    barcode            text check (barcode ~ '^[0-9]{8,14}$'),       -- EAN-8 / UPC-A / EAN-13 / GTIN-14
    weight_g           integer check (weight_g >= 0),
    volume_l           numeric(6,2) check (volume_l >= 0),
    temp_comfort_c     numeric(4,1),                                 -- duvets / vêtements
    temp_limit_c       numeric(4,1),
    protects_against   public.weather_condition[] not null default '{}',
    specs              jsonb not null default '{}'::jsonb,
    image_url          text,
    -- Agrégats communautaires (maintenus par trigger depuis user_gear)
    rating_avg         numeric(3,2),
    rating_count       integer not null default 0,
    -- Modération
    status             public.moderation_status not null default 'pending',
    merged_into_id     uuid references public.gear_catalog (id) on delete restrict,
    submitted_by       uuid references public.profiles (id) on delete set null,
    moderated_by       uuid references public.profiles (id) on delete set null,
    moderated_at       timestamptz,
    rejection_reason   text,
    search_vector      tsvector generated always as (to_tsvector('simple', coalesce(name, ''))) stored,
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now(),
    constraint merged_consistency check ((status = 'merged') = (merged_into_id is not null)),
    constraint no_self_merge check (merged_into_id is null or merged_into_id <> id)
);
-- Un code-barres ne peut exister qu'une fois parmi les fiches vivantes (rejet/fusion libèrent le code).
create unique index gear_catalog_barcode_key
    on public.gear_catalog (barcode) where status in ('pending', 'approved') and barcode is not null;
create index gear_catalog_category_idx on public.gear_catalog (category_id) where status = 'approved';
create index gear_catalog_brand_idx    on public.gear_catalog (brand_id);
create index gear_catalog_status_idx   on public.gear_catalog (status, created_at);   -- file de modération
create index gear_catalog_search_idx   on public.gear_catalog using gin (search_vector);
create index gear_catalog_name_trgm    on public.gear_catalog using gin (name extensions.gin_trgm_ops);

create table public.gear_catalog_reports (
    id                uuid primary key default gen_random_uuid(),
    catalog_item_id   uuid not null references public.gear_catalog (id) on delete cascade,
    reporter_id       uuid not null references public.profiles (id) on delete cascade,
    reason            public.report_reason not null,
    details           text check (char_length(details) <= 1000),
    duplicate_of_id   uuid references public.gear_catalog (id) on delete set null,
    status            public.report_status not null default 'open',
    resolved_by       uuid references public.profiles (id) on delete set null,
    resolved_at       timestamptz,
    created_at        timestamptz not null default now(),
    constraint duplicate_needs_target check (reason <> 'duplicate' or duplicate_of_id is not null)
);
create unique index gear_reports_one_open_per_user
    on public.gear_catalog_reports (catalog_item_id, reporter_id) where status = 'open';
create index gear_reports_status_idx on public.gear_catalog_reports (status, created_at);


-- =============================================================================
-- 5. INVENTAIRE PERSONNEL ("le casier")
-- =============================================================================
create table public.user_gear (
    id                 uuid primary key default gen_random_uuid(),
    owner_id           uuid not null references public.profiles (id) on delete cascade,
    catalog_item_id    uuid references public.gear_catalog (id) on delete restrict,
    custom_name        text check (char_length(custom_name) <= 120),   -- objet hors catalogue ou surnom
    category_id        integer references public.categories (id) on delete set null,
    weight_g           integer check (weight_g >= 0),                  -- surcharge du poids catalogue (pesée réelle)
    quantity           smallint not null default 1 check (quantity > 0),
    condition          public.gear_condition not null default 'good',
    purchased_on       date,
    is_shareable       boolean not null default true,                  -- prêtable pour le sac commun
    is_favorite        boolean not null default false,
    -- Ratings personnels
    rating             smallint check (rating between 1 and 5),
    rating_comfort     smallint check (rating_comfort between 1 and 5),
    rating_durability  smallint check (rating_durability between 1 and 5),
    rating_value       smallint check (rating_value between 1 and 5),
    review             text check (char_length(review) <= 2000),
    notes              text,
    archived_at        timestamptz,
    created_at         timestamptz not null default now(),
    updated_at         timestamptz not null default now(),
    constraint gear_identity check (catalog_item_id is not null or custom_name is not null)
);
create index user_gear_owner_idx   on public.user_gear (owner_id) where archived_at is null;
create index user_gear_catalog_idx on public.user_gear (catalog_item_id);


-- =============================================================================
-- 6. PROJETS & MÉTÉO
-- =============================================================================
create table public.projects (
    id                       uuid primary key default gen_random_uuid(),
    owner_id                 uuid not null references public.profiles (id) on delete cascade,
    title                    text not null check (char_length(title) between 1 and 120),
    description              text check (char_length(description) <= 5000),
    start_date               date not null,
    end_date                 date not null,
    location_name            text,
    latitude                 double precision check (latitude between -90 and 90),
    longitude                double precision check (longitude between -180 and 180),
    distance_km              numeric(6,2) check (distance_km >= 0),
    elevation_gain_m         integer check (elevation_gain_m >= 0),
    max_altitude_m           integer,
    difficulty               smallint check (difficulty between 1 and 5),
    status                   public.project_status not null default 'planned',
    weather_last_fetched_at  timestamptz,
    created_at               timestamptz not null default now(),
    updated_at               timestamptz not null default now(),
    constraint dates_order check (end_date >= start_date),
    constraint coords_pair check ((latitude is null) = (longitude is null))
);
create index projects_owner_idx on public.projects (owner_id);
create index projects_dates_idx on public.projects (start_date) where status in ('planned', 'ongoing');

-- Prévisions journalières (écrites UNIQUEMENT par l'Edge Function via service_role).
create table public.project_weather_forecasts (
    id                    bigint generated always as identity primary key,
    project_id            uuid not null references public.projects (id) on delete cascade,
    forecast_date         date not null,
    provider              text not null default 'open-meteo',
    temp_min_c            numeric(4,1),
    temp_max_c            numeric(4,1),
    apparent_temp_min_c   numeric(4,1),
    precip_mm             numeric(5,1),
    precip_probability    smallint check (precip_probability between 0 and 100),
    snowfall_cm           numeric(5,1),
    wind_kmh              numeric(5,1),
    gust_kmh              numeric(5,1),
    uv_index              numeric(3,1),
    weather_code          smallint,                -- code WMO
    sunrise               timestamptz,
    sunset                timestamptz,
    raw                   jsonb,
    fetched_at            timestamptz not null default now(),
    constraint forecast_unique_day unique (project_id, forecast_date)
);

-- Règles "météo → matériel" (référentiel administré).
create table public.weather_gear_rules (
    id           integer generated always as identity primary key,
    name         text not null,
    metric       public.weather_metric not null,
    operator     public.comparison_operator not null,
    threshold    numeric not null,
    category_id  integer not null references public.categories (id) on delete cascade,
    priority     public.rule_priority not null default 'recommended',
    scope_hint   public.item_scope not null default 'personal',
    message      text not null,
    is_active    boolean not null default true,
    created_at   timestamptz not null default now()
);


-- =============================================================================
-- 7. PARTICIPANTS & RÉPARTITION DU SAC COMMUN
-- =============================================================================
create table public.project_members (
    project_id          uuid not null references public.projects (id) on delete cascade,
    user_id             uuid not null references public.profiles (id) on delete cascade,
    role                public.project_role not null default 'member',
    status              public.member_status not null default 'invited',
    invited_by          uuid references public.profiles (id) on delete set null,
    max_carry_weight_g  integer check (max_carry_weight_g > 0),   -- capacité déclarée pour la répartition équitable
    joined_at           timestamptz,
    created_at          timestamptz not null default now(),
    primary key (project_id, user_id)
);
create unique index project_members_one_owner on public.project_members (project_id) where role = 'owner';
create index project_members_user_idx on public.project_members (user_id, status);

-- Ligne de checklist d'un projet. "personal" = dans MON sac ; "shared" = sac commun à répartir.
create table public.project_items (
    id                    uuid primary key default gen_random_uuid(),
    project_id            uuid not null references public.projects (id) on delete cascade,
    scope                 public.item_scope not null,
    personal_for          uuid,                                    -- membre concerné si scope = personal
    user_gear_id          uuid references public.user_gear (id) on delete set null,
    catalog_item_id       uuid references public.gear_catalog (id) on delete set null,
    category_id           integer references public.categories (id) on delete set null,
    name                  text not null check (char_length(name) between 1 and 120),   -- snapshot
    unit_weight_g         integer not null default 0 check (unit_weight_g >= 0),       -- snapshot
    quantity              smallint not null default 1 check (quantity > 0),
    provided_by           uuid,                                    -- membre qui fournit/prête l'objet
    status                public.item_status not null default 'planned',
    suggested_by_rule_id  integer references public.weather_gear_rules (id) on delete set null,
    notes                 text,
    added_by              uuid references public.profiles (id) on delete set null,
    created_at            timestamptz not null default now(),
    updated_at            timestamptz not null default now(),
    constraint personal_scope_consistency check ((scope = 'personal') = (personal_for is not null)),
    constraint project_items_id_project_key unique (id, project_id),
    -- FK composites : garantissent que les personnes sont bien membres DU projet.
    constraint personal_for_is_member foreign key (project_id, personal_for)
        references public.project_members (project_id, user_id) on delete cascade,
    constraint provided_by_is_member foreign key (project_id, provided_by)
        references public.project_members (project_id, user_id) on delete set null (provided_by)
);
create index project_items_project_idx  on public.project_items (project_id, scope);
create index project_items_personal_idx on public.project_items (project_id, personal_for);
create index project_items_gear_idx     on public.project_items (user_gear_id);

-- Qui porte quoi (et combien) dans le sac commun. Une tente = 1 porteur ; 6 rations = réparties.
create table public.project_item_assignments (
    id           uuid primary key default gen_random_uuid(),
    project_id   uuid not null,
    item_id      uuid not null,
    carried_by   uuid not null,
    quantity     smallint not null default 1 check (quantity > 0),
    assigned_by  uuid references public.profiles (id) on delete set null,
    created_at   timestamptz not null default now(),
    constraint assignment_unique unique (item_id, carried_by),
    constraint assignment_item_fk foreign key (item_id, project_id)
        references public.project_items (id, project_id) on delete cascade,
    constraint assignment_carrier_fk foreign key (project_id, carried_by)
        references public.project_members (project_id, user_id) on delete cascade
);
create index assignments_project_carrier_idx on public.project_item_assignments (project_id, carried_by);


-- =============================================================================
-- 8. FONCTIONS UTILITAIRES (security definer → évitent la récursion RLS)
-- =============================================================================
create or replace function public.is_moderator()
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.profiles
        where id = (select auth.uid()) and role in ('moderator', 'admin')
    );
$$;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.friendships
        where status = 'accepted'
          and least(requester_id, addressee_id)    = least(a, b)
          and greatest(requester_id, addressee_id) = greatest(a, b)
    );
$$;

-- Membre "lecteur" : invité ou accepté.
create or replace function public.is_project_member(pid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.project_members
        where project_id = pid and user_id = (select auth.uid())
          and status in ('invited', 'accepted')
    );
$$;

-- Membre "acteur" : accepté uniquement.
create or replace function public.is_active_project_member(pid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.project_members
        where project_id = pid and user_id = (select auth.uid()) and status = 'accepted'
    );
$$;

create or replace function public.is_project_organizer(pid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select exists (
        select 1 from public.project_members
        where project_id = pid and user_id = (select auth.uid())
          and status = 'accepted' and role in ('owner', 'organizer')
    );
$$;

-- Peut-on consulter le casier d'un autre utilisateur ? (selon sa préférence de visibilité)
create or replace function public.can_view_locker(p_owner uuid)
returns boolean language sql stable security definer set search_path = '' as $$
    select p_owner = (select auth.uid())
        or exists (
            select 1 from public.user_preferences up
            where up.user_id = p_owner
              and (
                   up.locker_visibility = 'public'
                or (up.locker_visibility = 'friends' and public.are_friends(p_owner, (select auth.uid())))
              )
        )
        -- Co-équipiers d'un projet actif : toujours visibles (nécessaire pour composer le sac commun)
        or exists (
            select 1
            from public.project_members me
            join public.project_members other on other.project_id = me.project_id
            join public.projects p on p.id = me.project_id
            where me.user_id = (select auth.uid()) and me.status = 'accepted'
              and other.user_id = p_owner and other.status = 'accepted'
              and p.status in ('draft', 'planned', 'ongoing')
        );
$$;


-- =============================================================================
-- 9. TRIGGERS
-- =============================================================================

-- 9.1 updated_at générique ----------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
    new.updated_at := now();
    return new;
end;
$$;

create trigger trg_profiles_updated_at       before update on public.profiles         for each row execute function public.set_updated_at();
create trigger trg_preferences_updated_at    before update on public.user_preferences for each row execute function public.set_updated_at();
create trigger trg_gear_catalog_updated_at   before update on public.gear_catalog     for each row execute function public.set_updated_at();
create trigger trg_user_gear_updated_at      before update on public.user_gear        for each row execute function public.set_updated_at();
create trigger trg_projects_updated_at       before update on public.projects         for each row execute function public.set_updated_at();
create trigger trg_project_items_updated_at  before update on public.project_items    for each row execute function public.set_updated_at();

-- 9.2 Création auto du profil + préférences à l'inscription --------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    v_username text;
begin
    v_username := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
    if v_username !~ '^[a-z0-9_.]{3,30}$'
       or exists (select 1 from public.profiles where username = v_username) then
        v_username := 'rando_' || substr(replace(new.id::text, '-', ''), 1, 10);
    end if;

    insert into public.profiles (id, username, display_name, avatar_url)
    values (new.id, v_username,
            left(new.raw_user_meta_data ->> 'display_name', 60),
            new.raw_user_meta_data ->> 'avatar_url');

    insert into public.user_preferences (user_id) values (new.id);
    return new;
end;
$$;

create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- 9.3 Machine à états des amitiés ---------------------------------------------
create or replace function public.friendships_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
    v_uid uuid := (select auth.uid());
begin
    if v_uid is null then return new; end if;   -- service_role / maintenance

    if new.requester_id <> old.requester_id or new.addressee_id <> old.addressee_id then
        raise exception 'Les participants d''une relation sont immuables';
    end if;

    if new.status = old.status then return new; end if;

    if new.status = 'blocked' then
        new.blocked_by := v_uid;                               -- l'un ou l'autre peut bloquer
    elsif old.status = 'pending' and new.status in ('accepted', 'declined') then
        if v_uid <> old.addressee_id then
            raise exception 'Seul le destinataire peut répondre à une demande';
        end if;
        new.responded_at := now();
    else
        raise exception 'Transition interdite : % → %', old.status, new.status;
    end if;
    return new;
end;
$$;

create trigger trg_friendships_guard
    before update on public.friendships
    for each row execute function public.friendships_guard();

-- 9.4 Garde-fou modération du catalogue ---------------------------------------
create or replace function public.gear_catalog_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
    -- Appels internes (triggers security definer, ex: agrégat des notes) ou service_role : pas de filtrage.
    if current_user not in ('authenticated', 'anon') then
        return new;
    end if;

    if public.is_moderator() then
        if tg_op = 'INSERT' then
            new.submitted_by := coalesce(new.submitted_by, (select auth.uid()));
        end if;
        if tg_op = 'UPDATE' and new.status is distinct from old.status then
            new.moderated_by := (select auth.uid());
            new.moderated_at := now();
        end if;
        return new;
    end if;

    -- Utilisateur standard : ne touche jamais aux champs de modération / agrégats.
    if tg_op = 'INSERT' then
        new.status := 'pending';
        new.submitted_by := (select auth.uid());
        new.merged_into_id := null; new.moderated_by := null; new.moderated_at := null;
        new.rejection_reason := null; new.rating_avg := null; new.rating_count := 0;
    else
        new.status := old.status; new.submitted_by := old.submitted_by;
        new.merged_into_id := old.merged_into_id; new.moderated_by := old.moderated_by;
        new.moderated_at := old.moderated_at; new.rejection_reason := old.rejection_reason;
        new.rating_avg := old.rating_avg; new.rating_count := old.rating_count;
    end if;
    return new;
end;
$$;

create trigger trg_gear_catalog_guard
    before insert or update on public.gear_catalog
    for each row execute function public.gear_catalog_guard();

-- 9.5 Fusion de doublons : on repointe casiers et checklists ------------------
create or replace function public.gear_catalog_on_merge()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    update public.user_gear     set catalog_item_id = new.merged_into_id where catalog_item_id = new.id;
    update public.project_items set catalog_item_id = new.merged_into_id where catalog_item_id = new.id;
    return new;
end;
$$;

create trigger trg_gear_catalog_on_merge
    after update of status on public.gear_catalog
    for each row when (new.status = 'merged' and old.status <> 'merged')
    execute function public.gear_catalog_on_merge();

-- 9.6 Agrégat des notes communautaires ----------------------------------------
create or replace function public.refresh_catalog_rating(p_item uuid)
returns void language sql security definer set search_path = '' as $$
    update public.gear_catalog gc
    set rating_avg   = s.avg_rating,
        rating_count = s.cnt
    from (
        select round(avg(rating)::numeric, 2) as avg_rating, count(rating)::int as cnt
        from public.user_gear
        where catalog_item_id = p_item and rating is not null
    ) s
    where gc.id = p_item;
$$;

create or replace function public.user_gear_rating_sync()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    if tg_op in ('UPDATE', 'DELETE') and old.catalog_item_id is not null then
        perform public.refresh_catalog_rating(old.catalog_item_id);
    end if;
    if tg_op in ('INSERT', 'UPDATE') and new.catalog_item_id is not null
       and (tg_op = 'INSERT' or new.catalog_item_id is distinct from old.catalog_item_id
            or new.rating is distinct from old.rating) then
        perform public.refresh_catalog_rating(new.catalog_item_id);
    end if;
    return null;
end;
$$;

create trigger trg_user_gear_rating_sync
    after insert or update of rating, catalog_item_id or delete on public.user_gear
    for each row execute function public.user_gear_rating_sync();

-- 9.7 Le créateur d'un projet en devient automatiquement owner/accepted --------
create or replace function public.handle_new_project()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
    insert into public.project_members (project_id, user_id, role, status, invited_by, joined_at, max_carry_weight_g)
    select new.id, new.owner_id, 'owner', 'accepted', new.owner_id, now(), up.default_max_carry_weight_g
    from public.profiles p
    left join public.user_preferences up on up.user_id = p.id
    where p.id = new.owner_id;
    return new;
end;
$$;

create trigger trg_handle_new_project
    after insert on public.projects
    for each row execute function public.handle_new_project();

-- 9.8 Règles de gestion des participants --------------------------------------
create or replace function public.project_members_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    v_uid uuid := (select auth.uid());
    v_is_orga boolean;
begin
    if v_uid is null then return new; end if;
    v_is_orga := public.is_project_organizer(new.project_id);

    if new.project_id <> old.project_id or new.user_id <> old.user_id then
        raise exception 'project_id / user_id immuables';
    end if;

    -- Le rôle owner est intouchable (transfert = opération dédiée future).
    if (new.role = 'owner') <> (old.role = 'owner') then
        raise exception 'Le rôle owner ne peut être ni attribué ni retiré ici';
    end if;
    if new.role <> old.role and not v_is_orga then
        raise exception 'Seul un organisateur peut changer un rôle';
    end if;

    -- Seul l'intéressé change son statut (accepter / décliner / quitter) et sa capacité.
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

    -- Départ : on libère ce qu'il portait dans le sac commun et ce qu'il prêtait.
    if new.status in ('left', 'declined') and old.status = 'accepted' then
        delete from public.project_item_assignments where project_id = new.project_id and carried_by = new.user_id;
        update public.project_items set provided_by = null
            where project_id = new.project_id and provided_by = new.user_id;
    end if;
    return new;
end;
$$;

create trigger trg_project_members_guard
    before update on public.project_members
    for each row execute function public.project_members_guard();

-- 9.9 Snapshot & cohérence des items ------------------------------------------
create or replace function public.project_items_prepare()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    v_gear record;
begin
    if new.user_gear_id is not null
       and (tg_op = 'INSERT' or new.user_gear_id is distinct from old.user_gear_id) then
        select ug.owner_id, ug.catalog_item_id,
               coalesce(ug.custom_name, gc.name)        as name,
               coalesce(ug.weight_g, gc.weight_g, 0)    as weight_g,
               coalesce(ug.category_id, gc.category_id) as category
        into v_gear
        from public.user_gear ug
        left join public.gear_catalog gc on gc.id = ug.catalog_item_id
        where ug.id = new.user_gear_id;

        -- On ne peut apporter que SON propre matériel.
        if (select auth.uid()) is not null and v_gear.owner_id <> (select auth.uid()) then
            raise exception 'Vous ne pouvez ajouter que votre propre matériel';
        end if;

        new.provided_by     := v_gear.owner_id;
        new.catalog_item_id := coalesce(new.catalog_item_id, v_gear.catalog_item_id);
        new.category_id     := coalesce(new.category_id, v_gear.category);
        new.name            := coalesce(new.name, v_gear.name);
        if tg_op = 'INSERT' and new.unit_weight_g = 0 then
            new.unit_weight_g := v_gear.weight_g;
        end if;
    elsif new.catalog_item_id is not null and tg_op = 'INSERT' and (new.name is null or new.unit_weight_g = 0) then
        select coalesce(new.name, gc.name), case when new.unit_weight_g = 0 then coalesce(gc.weight_g, 0) else new.unit_weight_g end,
               coalesce(new.category_id, gc.category_id)
        into new.name, new.unit_weight_g, new.category_id
        from public.gear_catalog gc where gc.id = new.catalog_item_id;
    end if;

    if tg_op = 'INSERT' then
        new.added_by := coalesce((select auth.uid()), new.added_by);
    else
        new.added_by := old.added_by;   -- l'auteur conditionne le droit de suppression : immuable
    end if;

    -- Passage personnel → commun ou inverse : on purge les affectations devenues incohérentes.
    if tg_op = 'UPDATE' and new.scope = 'personal' and old.scope = 'shared' then
        delete from public.project_item_assignments where item_id = new.id;
    end if;
    return new;
end;
$$;

create trigger trg_project_items_prepare
    before insert or update on public.project_items
    for each row execute function public.project_items_prepare();

-- 9.10 Affectations : uniquement sur le commun, sans dépasser la quantité ------
create or replace function public.assignments_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
    v_item  record;
    v_total integer;
begin
    select scope, quantity into v_item from public.project_items where id = new.item_id for update;
    if v_item.scope <> 'shared' then
        raise exception 'Seuls les objets du sac commun peuvent être répartis';
    end if;

    select coalesce(sum(quantity), 0) into v_total
    from public.project_item_assignments
    where item_id = new.item_id and id <> new.id;

    if v_total + new.quantity > v_item.quantity then
        raise exception 'Quantité répartie (%) supérieure à la quantité de l''objet (%)',
            v_total + new.quantity, v_item.quantity;
    end if;

    if not exists (select 1 from public.project_members
                   where project_id = new.project_id and user_id = new.carried_by and status = 'accepted') then
        raise exception 'Le porteur doit être un participant ayant accepté le projet';
    end if;

    if tg_op = 'INSERT' then
        new.assigned_by := coalesce((select auth.uid()), new.assigned_by);
    end if;
    return new;
end;
$$;

create trigger trg_assignments_guard
    before insert or update on public.project_item_assignments
    for each row execute function public.assignments_guard();


-- =============================================================================
-- 10. VUES (security_invoker → la RLS de l'appelant s'applique)
-- =============================================================================

-- Charge portée par chaque participant (perso + part du commun) vs sa capacité.
create view public.project_member_loads with (security_invoker = true) as
select
    pm.project_id,
    pm.user_id,
    pm.max_carry_weight_g,
    coalesce(p.personal_g, 0)                         as personal_weight_g,
    coalesce(s.shared_g, 0)                           as shared_weight_g,
    coalesce(p.personal_g, 0) + coalesce(s.shared_g, 0) as total_weight_g
from public.project_members pm
left join (
    select project_id, personal_for as user_id, sum(unit_weight_g * quantity)::bigint as personal_g
    from public.project_items
    where scope = 'personal'
    group by project_id, personal_for
) p on p.project_id = pm.project_id and p.user_id = pm.user_id
left join (
    select a.project_id, a.carried_by as user_id, sum(i.unit_weight_g * a.quantity)::bigint as shared_g
    from public.project_item_assignments a
    join public.project_items i on i.id = a.item_id
    group by a.project_id, a.carried_by
) s on s.project_id = pm.project_id and s.user_id = pm.user_id
where pm.status = 'accepted';

-- État de répartition du sac commun (reste à attribuer).
create view public.project_shared_items_status with (security_invoker = true) as
select
    i.id as item_id,
    i.project_id,
    i.name,
    i.unit_weight_g,
    i.quantity,
    coalesce(sum(a.quantity), 0)::int              as assigned_quantity,
    i.quantity - coalesce(sum(a.quantity), 0)::int as unassigned_quantity
from public.project_items i
left join public.project_item_assignments a on a.item_id = i.id
where i.scope = 'shared'
group by i.id;


-- =============================================================================
-- 11. ROW LEVEL SECURITY
-- =============================================================================
alter table public.profiles                  enable row level security;
alter table public.user_preferences          enable row level security;
alter table public.friendships               enable row level security;
alter table public.categories                enable row level security;
alter table public.brands                    enable row level security;
alter table public.gear_catalog              enable row level security;
alter table public.gear_catalog_reports      enable row level security;
alter table public.user_gear                 enable row level security;
alter table public.projects                  enable row level security;
alter table public.project_weather_forecasts enable row level security;
alter table public.weather_gear_rules        enable row level security;
alter table public.project_members           enable row level security;
alter table public.project_items             enable row level security;
alter table public.project_item_assignments  enable row level security;

-- profiles : annuaire lisible par tout utilisateur connecté (recherche d'amis), édition de soi.
create policy profiles_select on public.profiles for select to authenticated using (true);
create policy profiles_update on public.profiles for update to authenticated
    using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- user_preferences : strictement privé.
create policy prefs_select on public.user_preferences for select to authenticated using (user_id = (select auth.uid()));
create policy prefs_update on public.user_preferences for update to authenticated
    using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- friendships
create policy friendships_select on public.friendships for select to authenticated using (
    (select auth.uid()) in (requester_id, addressee_id)
    and (status <> 'blocked' or blocked_by = (select auth.uid()))
);
create policy friendships_insert on public.friendships for insert to authenticated with check (
    requester_id = (select auth.uid()) and status = 'pending' and blocked_by is null
);
create policy friendships_update on public.friendships for update to authenticated
    using ((select auth.uid()) in (requester_id, addressee_id)
           and (status <> 'blocked' or blocked_by = (select auth.uid())))
    with check ((select auth.uid()) in (requester_id, addressee_id));
create policy friendships_delete on public.friendships for delete to authenticated using (
    (select auth.uid()) in (requester_id, addressee_id)
    and (status <> 'blocked' or blocked_by = (select auth.uid()))
);

-- Référentiels : lecture pour tous, écriture modérateurs.
create policy categories_select on public.categories for select to authenticated using (true);
create policy categories_write  on public.categories for all to authenticated
    using (public.is_moderator()) with check (public.is_moderator());
create policy brands_select on public.brands for select to authenticated using (true);
create policy brands_insert on public.brands for insert to authenticated with check (true);  -- ajout libre lors d'une soumission
create policy brands_modify on public.brands for update to authenticated
    using (public.is_moderator()) with check (public.is_moderator());
create policy brands_delete on public.brands for delete to authenticated using (public.is_moderator());
create policy rules_select on public.weather_gear_rules for select to authenticated using (true);
create policy rules_write  on public.weather_gear_rules for all to authenticated
    using (public.is_moderator()) with check (public.is_moderator());

-- gear_catalog : approuvé = public ; pending visible par son auteur et les modérateurs.
create policy catalog_select on public.gear_catalog for select to authenticated using (
    status = 'approved' or submitted_by = (select auth.uid()) or public.is_moderator()
);
create policy catalog_insert on public.gear_catalog for insert to authenticated with check (true); -- le trigger force pending/submitted_by
create policy catalog_update on public.gear_catalog for update to authenticated
    using (public.is_moderator() or (submitted_by = (select auth.uid()) and status = 'pending'))
    with check (public.is_moderator() or (submitted_by = (select auth.uid()) and status = 'pending'));
create policy catalog_delete on public.gear_catalog for delete to authenticated using (public.is_moderator());

-- gear_catalog_reports
create policy reports_select on public.gear_catalog_reports for select to authenticated
    using (reporter_id = (select auth.uid()) or public.is_moderator());
create policy reports_insert on public.gear_catalog_reports for insert to authenticated
    with check (reporter_id = (select auth.uid()) and status = 'open');
create policy reports_update on public.gear_catalog_reports for update to authenticated
    using (public.is_moderator()) with check (public.is_moderator());

-- user_gear : propriétaire en CRUD ; lecture selon visibilité du casier.
create policy user_gear_select on public.user_gear for select to authenticated using (
    owner_id = (select auth.uid())
    or (archived_at is null and public.can_view_locker(owner_id))
);
create policy user_gear_insert on public.user_gear for insert to authenticated with check (owner_id = (select auth.uid()));
create policy user_gear_update on public.user_gear for update to authenticated
    using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy user_gear_delete on public.user_gear for delete to authenticated using (owner_id = (select auth.uid()));

-- projects
create policy projects_select on public.projects for select to authenticated
    using (owner_id = (select auth.uid()) or public.is_project_member(id));
create policy projects_insert on public.projects for insert to authenticated
    with check (owner_id = (select auth.uid()));
create policy projects_update on public.projects for update to authenticated
    using (public.is_project_organizer(id)) with check (public.is_project_organizer(id));
create policy projects_delete on public.projects for delete to authenticated
    using (owner_id = (select auth.uid()));

-- project_weather_forecasts : lecture membres ; écriture réservée au service_role (aucune policy).
create policy forecasts_select on public.project_weather_forecasts for select to authenticated
    using (public.is_project_member(project_id));

-- project_members
create policy members_select on public.project_members for select to authenticated
    using (public.is_project_member(project_id));
create policy members_insert on public.project_members for insert to authenticated with check (
    public.is_project_organizer(project_id)
    and public.are_friends((select auth.uid()), user_id)        -- on n'invite que ses amis
    and role in ('member', 'organizer')
    and status = 'invited'
    and invited_by = (select auth.uid())
);
create policy members_update on public.project_members for update to authenticated
    using (user_id = (select auth.uid()) or public.is_project_organizer(project_id))
    with check (user_id = (select auth.uid()) or public.is_project_organizer(project_id));
create policy members_delete on public.project_members for delete to authenticated
    using (public.is_project_organizer(project_id) and role <> 'owner');

-- project_items
create policy items_select on public.project_items for select to authenticated
    using (public.is_project_member(project_id));
create policy items_insert on public.project_items for insert to authenticated with check (
    public.is_active_project_member(project_id)
    and (scope = 'shared' or personal_for = (select auth.uid()))
);
create policy items_update on public.project_items for update to authenticated
    using (public.is_active_project_member(project_id)
           and (scope = 'shared' or personal_for = (select auth.uid()) or public.is_project_organizer(project_id)))
    with check (public.is_active_project_member(project_id)
           and (scope = 'shared' or personal_for = (select auth.uid()) or public.is_project_organizer(project_id)));
create policy items_delete on public.project_items for delete to authenticated using (
    public.is_active_project_member(project_id)
    and (personal_for = (select auth.uid())
         or (scope = 'shared' and (added_by = (select auth.uid()) or public.is_project_organizer(project_id))))
);

-- project_item_assignments : je me porte volontaire, ou un organisateur répartit.
create policy assignments_select on public.project_item_assignments for select to authenticated
    using (public.is_project_member(project_id));
create policy assignments_insert on public.project_item_assignments for insert to authenticated with check (
    public.is_active_project_member(project_id)
    and (carried_by = (select auth.uid()) or public.is_project_organizer(project_id))
);
create policy assignments_update on public.project_item_assignments for update to authenticated
    using (public.is_active_project_member(project_id)
           and (carried_by = (select auth.uid()) or public.is_project_organizer(project_id)))
    with check (public.is_active_project_member(project_id)
           and (carried_by = (select auth.uid()) or public.is_project_organizer(project_id)));
create policy assignments_delete on public.project_item_assignments for delete to authenticated using (
    public.is_active_project_member(project_id)
    and (carried_by = (select auth.uid()) or public.is_project_organizer(project_id))
);


-- =============================================================================
-- 12. PRIVILÈGES COLONNES (la RLS filtre les lignes, pas les colonnes)
-- =============================================================================
-- Un utilisateur ne peut pas s'auto-promouvoir modérateur.
revoke update on public.profiles from authenticated, anon;
grant  update (username, display_name, avatar_url, bio, experience_level) on public.profiles to authenticated;

-- Projets : owner_id ne change que via le transfert système (suppression de compte),
-- weather_last_fetched_at uniquement via l'Edge Function (service_role).
revoke update on public.projects from authenticated, anon;
grant  update (title, description, start_date, end_date, location_name, latitude, longitude,
               distance_km, elevation_gain_m, max_altitude_m, difficulty, status)
    on public.projects to authenticated;

-- Participants : joined_at / invited_by servent à désigner l'héritier d'un projet → non falsifiables.
revoke update on public.project_members from authenticated, anon;
grant  update (role, status, max_carry_weight_g) on public.project_members to authenticated;

-- Aucun accès anonyme aux données métier.
revoke all on all tables in schema public from anon;

-- Les helpers RLS ne sont pas destinés à être appelés par anon (sonde du graphe d'amis, etc.).
revoke execute on function public.refresh_catalog_rating(uuid) from public, anon, authenticated;
revoke execute on function public.is_moderator()                    from public, anon;
revoke execute on function public.are_friends(uuid, uuid)           from public, anon;
revoke execute on function public.is_project_member(uuid)           from public, anon;
revoke execute on function public.is_active_project_member(uuid)    from public, anon;
revoke execute on function public.is_project_organizer(uuid)        from public, anon;
revoke execute on function public.can_view_locker(uuid)             from public, anon;
grant  execute on function public.is_moderator(), public.are_friends(uuid, uuid),
                           public.is_project_member(uuid), public.is_active_project_member(uuid),
                           public.is_project_organizer(uuid), public.can_view_locker(uuid)
    to authenticated;


-- =============================================================================
-- 13. REALTIME (postgres_changes, filtré par la RLS de chaque abonné)
-- =============================================================================
alter table public.project_items            replica identity full;
alter table public.project_item_assignments replica identity full;
alter table public.project_members          replica identity full;

alter publication supabase_realtime add table
    public.friendships,
    public.project_members,
    public.project_items,
    public.project_item_assignments,
    public.project_weather_forecasts;
