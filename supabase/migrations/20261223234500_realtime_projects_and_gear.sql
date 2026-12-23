-- =============================================================================
-- BALISE — Migration 3 : extension Temps Réel global (`projects` & `user_gear`)
-- Date : 2026-12-23
--
-- Ajoute `projects` et `user_gear` à `supabase_realtime` pour synchroniser en
-- direct la liste des projets, le casier multi-appareils et le matériel
-- prêtable des amis, avec `replica identity full` pour propager les DELETE.
-- =============================================================================

alter table public.projects    replica identity full;
alter table public.user_gear   replica identity full;
alter table public.friendships replica identity full;

alter publication supabase_realtime add table
    public.projects,
    public.user_gear;
