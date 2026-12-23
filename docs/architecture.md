# Balise — Architecture technique (Mission 1)

> Statut : **proposition v1 — en attente de validation PO**
> Fichier SQL de référence : [`supabase/migrations/20261112220000_initial_schema.sql`](../supabase/migrations/20261112220000_initial_schema.sql)
> Données de référence : [`supabase/seed.sql`](../supabase/seed.sql)

---

## 1. Stack retenue

| Couche | Choix | Pourquoi |
|---|---|---|
| Mobile | **React Native + Expo (SDK récent, New Architecture) + TypeScript** | Une seule base de code iOS/Android, builds natifs via EAS, mises à jour OTA. TypeScript partagé avec le backend (types générés depuis la base). |
| Navigation | **Expo Router** | Routage par fichiers, deep links natifs (ex. lien d'invitation à un projet). |
| Données client | **TanStack Query** + client **supabase-js** | Cache, retry, mises à jour optimistes ; les events Realtime invalident le cache. |
| UI / thème | **NativeWind (Tailwind)** + tokens de design | Dark mode natif, palette Vert Forêt / Orange Sécurité centralisée. |
| Scan code-barres | **expo-camera** (`CameraView` + `onBarcodeScanned`, EAN-8/13, UPC-A/E) | Intégré à Expo, pas de module natif tiers à maintenir. |
| Backend (BaaS) | **Supabase** (PostgreSQL 15+, Auth, Realtime, Storage, Edge Functions) | Voir §2. |
| Météo | **Open-Meteo** appelé par une **Edge Function** (Deno), cache en table | Gratuit, sans clé API pour un usage non commercial, prévisions 16 j, données altitude. Passer par le serveur évite d'exposer une clé si l'on change de fournisseur et mutualise les appels entre participants. Pour un usage commercial, prévoir l'offre payante d'Open-Meteo ou un autre fournisseur. |
| Hors-ligne (plus tard) | **PowerSync** ou cache persistant TanStack Query | Indispensable en montagne (pas de réseau) — à arbitrer en Mission 3. |

### 2. Pourquoi Supabase plutôt que Firebase

Le cœur de Balise est **relationnel** : un objet du catalogue → N casiers → N projets → N porteurs, plus le graphe d'amis et les droits par projet.

- **Firestore (NoSQL)** impose de dénormaliser : poids et nom dupliqués partout, pas de jointures, pas de contraintes d'intégrité, des agrégats (« poids porté par chacun ») calculés côté client ou via des Cloud Functions. Les règles de sécurité deviennent vite difficiles à maintenir pour des relations croisées.
- **PostgreSQL (Supabase)** donne :
  - **l'intégrité garantie par la base** (FK composites : *on ne peut pas assigner un objet à quelqu'un qui n'est pas membre du projet*) ;
  - la **Row Level Security** : les règles de partage (amis, co-équipiers, modérateurs) sont écrites en SQL, au même endroit que les données ;
  - **Realtime** branché sur la RLS : chaque participant reçoit en direct les changements du sac commun, filtrés selon ses droits ;
  - des **vues SQL** pour les agrégats (charge par randonneur) ;
  - la **recherche** dans le catalogue (full-text + trigrammes pour tolérer les fautes) sans service externe ;
  - du SQL standard, open source et auto-hébergeable : pas d'enfermement chez un fournisseur.

**React Native plutôt que Flutter** : l'écosystème TypeScript est partagé de bout en bout (`supabase gen types typescript`), les SDK Supabase/Expo sont de premier plan, et le recrutement JS/TS est plus simple. Flutter serait un bon choix aussi, mais nous perdrions le typage commun avec le backend.

---

## 3. Modèle de données

### 3.1 Vue d'ensemble

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1-1"
    PROFILES ||--|| USER_PREFERENCES : "a"
    PROFILES ||--o{ FRIENDSHIPS : "demande / reçoit"
    PROFILES ||--o{ USER_GEAR : "possède"
    PROFILES ||--o{ GEAR_CATALOG : "soumet / modère"
    PROFILES ||--o{ GEAR_CATALOG_REPORTS : "signale"
    CATEGORIES ||--o{ CATEGORIES : "parent"
    CATEGORIES ||--o{ GEAR_CATALOG : "classe"
    BRANDS ||--o{ GEAR_CATALOG : "fabrique"
    GEAR_CATALOG ||--o{ USER_GEAR : "référence"
    GEAR_CATALOG ||--o{ GEAR_CATALOG_REPORTS : "concerne"
    PROFILES ||--o{ PROJECTS : "crée"
    PROJECTS ||--o{ PROJECT_MEMBERS : "réunit"
    PROFILES ||--o{ PROJECT_MEMBERS : "participe"
    PROJECTS ||--o{ PROJECT_WEATHER_FORECASTS : "prévisions"
    CATEGORIES ||--o{ WEATHER_GEAR_RULES : "recommande"
    PROJECTS ||--o{ PROJECT_ITEMS : "checklist"
    USER_GEAR ||--o{ PROJECT_ITEMS : "apporté comme"
    WEATHER_GEAR_RULES ||--o{ PROJECT_ITEMS : "suggère"
    PROJECT_MEMBERS ||--o{ PROJECT_ITEMS : "perso / fournit"
    PROJECT_ITEMS ||--o{ PROJECT_ITEM_ASSIGNMENTS : "réparti en"
    PROJECT_MEMBERS ||--o{ PROJECT_ITEM_ASSIGNMENTS : "porte"
```

### 3.2 Tables par domaine

#### Utilisateurs
| Table | Rôle | Points clés |
|---|---|---|
| `profiles` | Profil public (pseudo, avatar, niveau) | Créé automatiquement à l'inscription (trigger sur `auth.users`). `role` (user/moderator/admin) **non modifiable** par l'utilisateur (droits par colonne). |
| `user_preferences` | Réglages privés | Unités, langue, **`cold_sensitivity_offset_c`** (« frileux » : décale les seuils météo), capacité de portage par défaut, visibilité du profil/casier, notifications. Visible uniquement par l'utilisateur. |

#### Amis
| Table | Rôle | Points clés |
|---|---|---|
| `friendships` | Demandes + relations | **Une ligne par paire** (index unique sur `least/greatest`), cycle `pending → accepted / declined`, `blocked` possible à tout moment avec `blocked_by`. Transitions contrôlées par trigger (seul le destinataire accepte). Un blocage est invisible pour la personne bloquée. |

#### Inventaire global (communautaire)
| Table | Rôle | Points clés |
|---|---|---|
| `categories` | Arborescence (Abri › Tente…) | `is_shared_by_default` : une tente ou un réchaud est proposé d'office dans le sac commun. |
| `brands` | Marques | Unicité insensible à la casse. |
| `gear_catalog` | Fiche produit de référence | `barcode` (EAN/UPC), poids, volume, températures confort/limite, `protects_against[]` (pluie, neige…), `specs` JSONB extensible. **Modération** : `pending → approved / rejected / merged`. Un utilisateur ne peut pas modifier les champs de modération (trigger). La **fusion de doublons** redirige automatiquement casiers et checklists vers la fiche conservée. Note moyenne communautaire (`rating_avg/count`) maintenue par trigger. |
| `gear_catalog_reports` | Signalements | Doublon (avec cible obligatoire), donnée fausse, contenu inapproprié… File de traitement pour les modérateurs. |

#### Inventaire personnel (« casier »)
| Table | Rôle | Points clés |
|---|---|---|
| `user_gear` | Matériel possédé | Lié au catalogue **ou** objet perso (`custom_name`). Poids réel pesé (prioritaire sur le catalogue), état, `is_shareable` (prêtable). **Ratings personnels** : note globale + confort / durabilité / rapport qualité-prix + avis. Visibilité selon la préférence (public / amis / privé) ; les co-équipiers d'un projet actif voient toujours le matériel prêtable. |

#### Projets & météo
| Table | Rôle | Points clés |
|---|---|---|
| `projects` | La randonnée | Dates, lieu + coordonnées GPS, distance, D+, altitude max, difficulté, statut. |
| `project_weather_forecasts` | Météo journalière | Une ligne par jour et par projet. **Écriture réservée à l'Edge Function** (service_role) ; lecture par les membres. |
| `weather_gear_rules` | Moteur « météo → matériel » | Ex. `precip_probability >= 50` → catégorie *Veste imperméable* (obligatoire). Référentiel modifiable par les modérateurs, sans redéploiement de l'app. |

#### Participants & sac commun
| Table | Rôle | Points clés |
|---|---|---|
| `project_members` | Qui participe | Rôles `owner / organizer / member`, statut `invited / accepted / declined / left`. **On n'invite que ses amis.** `max_carry_weight_g` = capacité déclarée pour une répartition équitable. Quitter un projet libère automatiquement ce qu'on portait. |
| `project_items` | Ligne de checklist | `scope` = **personal** (mon sac) ou **shared** (sac commun). Copie figée du nom et du poids (l'historique d'une rando passée reste juste même si le casier change). `provided_by` = qui prête l'objet ; `suggested_by_rule_id` = ajout proposé par la météo. |
| `project_item_assignments` | Qui porte quoi | Permet de **diviser** un objet (6 rations → 2 + 2 + 2). La somme ne peut pas dépasser la quantité ; le porteur doit avoir accepté le projet (FK composite + trigger). |

#### Vues
- `project_member_loads` : poids perso + part du commun + total vs capacité, par participant → base de l'écran « équilibrage du sac ».
- `project_shared_items_status` : quantité restant à attribuer pour chaque objet commun.

### 3.3 Sécurité (RLS) — résumé

| Donnée | Lecture | Écriture |
|---|---|---|
| Profils | Tout utilisateur connecté (recherche d'amis) | Soi-même (hors `role`) |
| Préférences | Soi-même | Soi-même |
| Amitiés | Les 2 parties (blocage visible du seul bloqueur) | Demande : soi ; réponse : destinataire |
| Catalogue | Fiches approuvées + ses soumissions ; tout pour les modérateurs | Soumission libre (forcée en `pending`) ; validation par les modérateurs |
| Casier | Propriétaire + selon visibilité + co-équipiers | Propriétaire |
| Projet / membres / items | Membres (invités inclus) | Membres acceptés ; organisateurs pour l'administration |
| Météo | Membres | Edge Function uniquement |

Aucun accès anonyme (`anon`) aux données métier.

### 3.4 Temps réel
Publication `supabase_realtime` sur : `friendships`, `project_members`, `project_items`, `project_item_assignments`, `project_weather_forecasts`. Chaque abonné ne reçoit que les lignes autorisées par la RLS.

---

## 4. Flux météo (prévu, Mission suivante)

```mermaid
sequenceDiagram
    participant App as App mobile
    participant EF as Edge Function weather-sync
    participant OM as Open-Meteo
    participant DB as Postgres
    App->>EF: POST /weather-sync {project_id} (JWT)
    EF->>DB: vérifie l'appartenance + cache (< 3 h ?)
    alt cache périmé
        EF->>OM: forecast(lat, lon, dates, altitude)
        OM-->>EF: daily data
        EF->>DB: upsert project_weather_forecasts
    end
    EF->>DB: évalue weather_gear_rules (+ offset frileux)
    EF-->>App: suggestions de matériel manquant
    DB-->>App: Realtime → tous les participants rafraîchis
```

Un cron (`pg_cron`) rafraîchira aussi automatiquement les projets dont le départ est dans moins de 7 jours.
