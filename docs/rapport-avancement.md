# Balise — Rapport d'avancement

> Journal de suivi tenu par le Lead Dev à chaque itération. Les entrées les plus récentes sont en haut.

---

## Itération 5A — 2026-11-27 — Mission 5 : Réseau d'amis, Invitations & Edge Function Météo Open-Meteo

### ✅ Accompli
- **Couche Data Réseau d'amis & Invitations** ([`useFriends.ts`](../mobile/src/hooks/useFriends.ts), [`queryKeys.ts`](../mobile/src/lib/queryKeys.ts)) :
  - `useFriends()` : liste les amitiés `accepted` avec profil complet (`display_name`, `username`, `experience_level`) et comptage groupé du matériel prêtable (`user_gear.is_shareable = true` filtré nativement par la RLS `can_view_locker`).
  - `usePendingInvitations()` : agrège en parallèle les demandes d'amis reçues (`friendships.status = 'pending'`) et les invitations de sorties en attente (`project_members.status = 'invited'` jointes au projet et à l'inviteur).
  - `useSearchUsersByUsername(query)` : recherche anti-rebond par `@pseudo` excluant l'utilisateur courant et qualifiant l'état relationnel (`none`, `pending_sent`, `pending_received`, `accepted`).
  - `useSendFriendRequest()`, `useRespondFriendRequest()`, `useRemoveFriend()`, `useRespondProjectInvite()` (invalide conjointement `qk.friends(uid)` et `qk.projects(uid)`) et `useFriendProfile(friendId)`.
- **Onglet « Amis » — fidèle aux écrans 1 & 2 Lovart** ([`amis.tsx`](../mobile/src/app/(tabs)/amis.tsx)) :
  - Header fixe : titre « Amis » à gauche + bouton pilule Orange Balise `+ Ajouter` à droite donnant le focus à la recherche `@pseudo`.
  - Barre de recherche blanche arrondie avec résultats en direct (`+ Ajouter` / `En attente` / `Accepter` / `Ami`).
  - **État vide** : grande carte blanche `rounded-3xl` centrée avec cercle vert sauge illustré, titre « Partez ensemble, portez moins » et CTA `+ Ajouter un ami`.
  - **Section « En attente (X) »** : carte `rounded-3xl` listant chaque invitation de sortie (badge bleu ciel `Sortie`) et chaque demande d'ami (badge vert sauge `Ami`) avec boutons pilules `Accepter` (Vert Forêt) et `Refuser` (contour doux).
  - **Section « Mes amis (X) »** : cartes blanches aérées avec avatar initiales pastel, nom, `@pseudo`, badge `X objets prêtables` (ou badge niveau si `0`) et chevron vers `/friends/[id]`.
- **Écran « Fiche d'un ami » — fidèle à l'écran 3 Lovart** ([`[id].tsx`](../mobile/src/app/friends/[id].tsx), [`_layout.tsx`](../mobile/src/app/friends/_layout.tsx), [`_layout.tsx` racine](../mobile/src/app/_layout.tsx)) :
  - Header fixe : retour `<`, nom centré, menu `...` permettant de retirer l'ami après confirmation `Dialog`.
  - **Carte identité** : avatar initiales, nom, `@pseudo`, badge niveau Vert Forêt et badge sauge `Portage max X kg` lorsqu'il est renseigné sur une sortie commune.
  - **Section « Matériel prêtable (X) »** : équipements `is_shareable = true` avec pastille catégorie pastel, poids `tabular-nums` et badge `Prêtable` (ou état vide discret).
  - **Bouton bas hors carte** : pilule Orange Balise « Inviter à un projet » ouvrant la sélection 1-tap parmi mes sorties à venir (`useInviteProjectMember`).
- **Edge Function Deno Open-Meteo** ([`supabase/functions/fetch-project-weather/index.ts`](../supabase/functions/fetch-project-weather/index.ts), [`useProjects.ts`](../mobile/src/hooks/useProjects.ts)) :
  - Vérifie le JWT appelant et son appartenance au projet via la RLS utilisateur (`projects_select`).
  - Géocode automatiquement `location_name` via `geocoding-api.open-meteo.com/v1/search` si `latitude`/`longitude` sont absentes (et sauvegarde les coordonnées sur le projet), puis interroge `api.open-meteo.com/v1/forecast` (`temperature_2m_min/max`, `apparent_temperature_min`, `precipitation_sum`, `precipitation_probability_max`, `snowfall_sum`, `wind_speed_10m_max`, `wind_gusts_10m_max`, `uv_index_max`, `weather_code`).
  - Effectue un `upsert` dans `project_weather_forecasts` (`onConflict: 'project_id,forecast_date'`) et met à jour `projects.weather_last_fetched_at` via `service_role`, aligné avec `useRefreshProjectWeather()`.

**Vérifications** : `npx tsc --noEmit` → 0 erreur · `npx eslint src --max-warnings=0` → 0 erreur / 0 alerte · `npx expo export --platform android` → 3 873 modules compilés sans erreur.

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Colonne SQL du matériel prêtable | Mappée sur la colonne existante `user_gear.is_shareable` du schéma initial sans altérer aucune migration |
| Confidentialité de `user_preferences` | `user_preferences` étant strictement privé en RLS (`user_id = auth.uid()`), le badge `Portage max X kg` d'un ami est lu depuis `project_members.max_carry_weight_g` lorsqu'il est partagé sur une sortie commune |
| Privilèges colonnes `project_members` | `useRespondProjectInvite` met uniquement à jour `{ status }` afin de respecter `grant update (role, status, max_carry_weight_g)` ; le trigger `project_members_guard` horodate `joined_at` côté serveur |

### ✅ Checklist déploiement & release
- [ ] Déployer l'Edge Function météo sur `balise-dev` / prod : `supabase functions deploy fetch-project-weather`
- [ ] Réactiver **« Confirm email »** sur le projet Supabase de production avant publication store
- [ ] Optimiser le poids des PNG HD (`assets/onboarding/*`, `assets/auth/*`, `assets/weather/*`, `assets/brand/*`)

---

## Itération 4B — 2026-11-26 — Carte météo alpine immersive & alignement Fiche Projet Lovart

### ✅ Accompli
- **Mapping dynamique WMO Open-Meteo → 5 fonds alpins** ([`weatherTheme.ts`](../mobile/src/lib/weatherTheme.ts), [`weather.ts`](../mobile/src/lib/weather.ts), [`projectDates.ts`](../mobile/src/lib/projectDates.ts)) :
  - Chargement statique `require(...)` des 5 illustrations de `mobile/assets/weather/` compatible iOS, Android et Web :
    - `sunny.png` (codes `0, 1`, `isDarkBg: false`)
    - `cloudy.png` (codes `2, 3, 45, 48` + repli par défaut sans prévision, `isDarkBg: false`)
    - `rain.png` (codes `51–67, 80–82`, `isDarkBg: true`)
    - `snow.png` (codes `71–77, 85, 86`, `isDarkBg: false`)
    - `storm.png` (codes `95, 96, 99`, `isDarkBg: true`)
- **Refonte immersive de la Fiche Projet fidèle à la maquette Lovart finale** ([`[id].tsx`](../mobile/src/app/projects/[id].tsx), [`useProjects.ts`](../mobile/src/hooks/useProjects.ts)) :
  - **En-tête éditorial** : titre `« [Sortie] — [X jours] »`, sous-titre `Dates · Lieu · Altitude`, avatars chevauchés des membres et bouton `+ Inviter` branché sur `useInviteProjectMember()`.
  - **Carte Météo immersive (`ImageBackground`)** :
    - Voile de lisibilité adaptatif (`bg-white/25` + texte `#131D17` sur fonds clairs `sunny`/`cloudy`/`snow` ; `bg-black/30` + texte `#FFFFFF` sur fonds sombres `rain`/`storm`).
    - Pilule blanche translucide en haut à gauche `Météo prévue · [Jour. Date]` + bouton rond discret d'actualisation à droite.
    - Au centre : icône météo dédiée + températures `min°C / max°C` en grand `tabular-nums` + pilules vent (`km/h`) et probabilité de pluie (`%`).
    - En bas : **pilule blanche flottante** (`bg-white/95 rounded-2xl p-3`) avec pastille thermomètre bleu ciel et alerte personnalisée croisant `cold_sensitivity_offset_c` + `weather_gear_rules`.
  - ** Alignement des sections suivantes sur la maquette Lovart** : *Checklist recommandée* (`X/Y prêts` en Vert Forêt, cases `rounded-lg`, badge `Recommandé météo`), *Charge du groupe* (jauge lisse bicolore *Matériel perso* Vert Forêt + *Sac commun* Orange Balise pour « Mon sac », suivie des co-équipiers) et *Sac commun* (compteur `X objets · Y kg`, bouton Vert Forêt `+ Ajouter`, avatars catégories pastel et attribution en 1 tap).

**Vérifications** : `npx tsc --noEmit` → 0 erreur · `npx eslint src --max-warnings=0` → 0 erreur / 0 alerte · `npx expo export --platform android` → 3 871 modules et les 5 assets `assets/weather/*.png` empaquetés sans erreur.

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Contraste sur illustrations météo | Booléen `isDarkBg` centralisé dans [`weatherTheme.ts`](../mobile/src/lib/weatherTheme.ts) pilotant simultanément le voile (`bg-white/25` vs `bg-black/30`), les couleurs de texte (`#131D17` vs `#FFFFFF`) et les pilules vent/pluie, tout en gardant la pilule d'alerte basse en `bg-white/95` |
| Bundling multi-plateforme | 5 `require(...)` statiques au top-level de `weatherTheme.ts` (aucun chemin dynamique refusé par Metro) |

### ⚠️ Note technique (optimisation future)
- Comme pour `onboarding/*` et `auth/*`, les 5 PNG `assets/weather/*.png` pèsent ~3,2 à 4,0 Mo chacun : à compresser/redimensionner avant la release store.

### ⏭️ Prochaine étape prévue
**Mission 5 — Réseau d'amis, Invitations temps réel & Edge Function Météo Open-Meteo**.

---

## Itération 4A — 2026-11-26 — Mission 4 : Projets, Météo & Sac commun

### ✅ Accompli
- **Couche data TanStack Query isolée par `userId`** ([`useProjects.ts`](../mobile/src/hooks/useProjects.ts), [`queryKeys.ts`](../mobile/src/lib/queryKeys.ts), [`models.ts`](../mobile/src/types/models.ts), [`projectDates.ts`](../mobile/src/lib/projectDates.ts), [`weather.ts`](../mobile/src/lib/weather.ts)) :
  - `useProjects()` : liste les sorties de l'utilisateur (organisateur ou participant accepté), séparées en **À venir** (`draft` / `planned` / `ongoing`) et **Passés** (`completed` / `cancelled`), avec nombre de participants, ratio de préparation du sac, météo résumée et poids personnel estimé depuis la vue SQL `project_member_loads`.
  - `useProjectDetail(projectId)` & `useProjectItems(projectId)` : détail complet (projet, `project_members` + profils désambiguïsés via `project_members_user_id_fkey`, `project_items`, `project_item_assignments`, `project_weather_forecasts`, `project_member_loads`).
  - `useCreateProject()` (avec vérification défensive du trigger `trg_handle_new_project` + invitation d'amis en mode Groupe via `useAcceptedFriends()`), `useUpdateProject()`, `useDeleteProject()`, `useDuplicateProject()` (copie titre, lieu, altitude, durée et checklist perso/commune remise à `planned`).
  - `useAddProjectItem()`, `useToggleProjectItem()`, `useRemoveProjectItem()`, `useAssignProjectItem()` et `useRefreshProjectWeather()` (appel Edge Function `fetch-project-weather` avec repli gracieux sans crash si non encore déployée).
- **Onglet « Mes projets » — 3 états Lovart** ([`projets.tsx`](../mobile/src/app/(tabs)/projets.tsx), [`MemberAvatarGroup.tsx`](../mobile/src/components/projects/MemberAvatarGroup.tsx), [`SmoothProgressBar.tsx`](../mobile/src/components/ui/SmoothProgressBar.tsx)) :
  - Header : titre « Mes projets » à gauche et pilule Orange Balise `+ Nouveau` à droite ouvrant `/projects/new`.
  - Chips `À venir (X)` / `Passés (Y)` (actif Vert Forêt `#1B4332` texte blanc).
  - **État vide** : carte blanche `rounded-3xl` centrée avec illustration carte/montagne dans un cercle vert sauge, texte explicatif et CTA `+ Créer mon premier projet`.
  - **État « À venir »** : cartes `rounded-3xl` avec badge compte à rebours sauge, badge météo bleu ciel ou `Solo`/`Groupe`, avatars chevauchés des participants, poids personnel `tabular-nums`, **barre de progression strictement lisse** (aucune poignée ronde) et encart discret en bas de liste.
  - **État « Passés »** : cartes archives avec badge `Terminé · [date]`, poids porté `tabular-nums` et action directe `Dupliquer →`.
- **Écran « Nouveau projet »** ([`new.tsx`](../mobile/src/app/projects/new.tsx), [`_layout.tsx`](../mobile/src/app/projects/_layout.tsx)) :
  - Header fixe (`<`, « Nouveau projet », « Annuler »), formulaire en carte blanche `rounded-3xl` (nom, lieu, altitude `m`, dates `JJ/MM/AAAA` + raccourcis `1 jour` / `Week-end` / `3 jours`, bascule `Solo` / `Groupe` avec sélection rapide d'amis acceptés) et redirection directe vers `/projects/[id]`.
- **Écran « Fiche projet »** ([`[id].tsx`](../mobile/src/app/projects/[id].tsx)) :
  - Header fixe (`<`, titre + lieu · altitude · dates, menu `...` pour modifier / terminer / réactiver / dupliquer / supprimer).
  - **Carte Météo & Alertes** : prévisions `project_weather_forecasts`, bouton « Actualiser », croisement `temp_min_c` × `cold_sensitivity_offset_c` × `weather_gear_rules` affichant le bandeau personnalisé Bleu Alpin `#E0F2FE` (ex. duvet confort adapté au profil Frileux) + suggestions 1-tap pour le matériel météo manquant.
  - **Carte « Charge du groupe »** (`project_member_loads`) : avatar initiales + prénom + **barre de progression lisse** (Vert Forêt / Ambre ≥ 85 % / Orange > 100 %) + `poids / max kg`.
  - **Carte « Sac commun »** : objets partagés cochables avec poids `tabular-nums` et badge cliquable (`Porté par XX` ou `À attribuer` en ambre doux) permettant de réattribuer en 1 tap.
  - **Checklist personnelle** : objets cochables avec badge ambre `Recommandé météo` lorsqu'un item répond à une règle météo déclenchée, et feuille modale en bas **« Ajouter un équipement au projet »** (pioche dans `user_gear` ou ajout libre, en mode *Sac personnel* ou *Sac commun*).

**Vérifications** : `npx tsc --noEmit` → 0 erreur · `npx eslint src --max-warnings=0` → 0 erreur / 0 alerte · `npx expo export --platform android` → 3 865 modules compilés sans erreur.

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Poids personnel dans la liste Projets | Lecture parallèle de la vue `project_member_loads` (`security_invoker = true`) plutôt qu'un embed direct `projects → project_item_assignments` (qui n'a pas de FK directe vers `projects` en SQL) |
| Désambiguïsation PostgREST | Noms de contraintes FK explicites (`profiles!project_members_user_id_fkey`, `profiles!friendships_requester_id_fkey` / `addressee_id_fkey`) pour éviter toute erreur `PGRST201` |
| Barres de progression lisses | Composant dédié [`SmoothProgressBar.tsx`](../mobile/src/components/ui/SmoothProgressBar.tsx) sans curseur rond, partagé entre `projets.tsx` et `projects/[id].tsx` |
| Météo avant déploiement Edge Function | `supabase.functions.invoke('fetch-project-weather')` encapsulé avec repli informatif non bloquant tout en gardant le moteur local `weather_gear_rules` + `cold_sensitivity_offset_c` opérationnel |

### ⏭️ Prochaine étape prévue
**Mission 5 — Réseau d'amis, Invitations temps réel & Edge Function Météo Open-Meteo** (onglet Amis complet, acceptation d'invitations projets, géocodage & déploiement `fetch-project-weather`).

---

## Itération 3F — 2026-11-26 — Alignement Lovart : Mon casier, Mon profil & Modifier le profil

### ✅ Accompli
- **Onglet « Mon casier »** ([`casier.tsx`](../mobile/src/app/(tabs)/casier.tsx), [`GearRow.tsx`](../mobile/src/components/gear/GearRow.tsx), [`Badge.tsx`](../mobile/src/components/ui/Badge.tsx), [`gear.ts`](../mobile/src/lib/gear.ts), [`numbers.ts`](../mobile/src/lib/numbers.ts)) :
  - Header épuré : titre « Mon casier » à gauche et bouton pilule Orange Balise `+ Ajouter` à droite ouvrant `/gear/add`.
  - **Carte résumé du sac actif** (blanche `rounded-3xl`, bordure `#E6EAE4`) : icône sac à dos + nom du sac principal (ou « Mon casier ») + badge volume (`L`), poids total en `tabular-nums` à gauche et compteur d'équipements à droite, **barre de répartition horizontale dynamique** (`#1B4332`, `#86EFAC`, `#7DD3FC`) accompagnée de la légende des 3 principales catégories et leurs poids réels en grammes (`formatGrams`), et bouton centré « Changer de sac » ouvrant un sélecteur persisté par compte (`AsyncStorage`) ou l'ajout d'un sac.
  - **Chips de filtrage par catégorie** : « Tout » actif en Vert Forêt `#1B4332` texte blanc, catégories en cartes blanches bordées avec mini icône.
  - **Cartes d'équipement aérées** : pastille pastel à gauche, nom gras + sous-texte (marque / catégorie / volume / notes), poids `tabular-nums` en gras à droite et badge propre dessous (`Vérifié` en vert sauge pour `approved`, `En attente` en ambre doux pour `pending`, icône et libellé espacés sans chevauchement).
  - **Encart communautaire** en bas de liste (`#E6F2EC`) : « Un équipement manque ? Ajoutez-le pour aider la communauté » + lien « Contribuer au catalogue → » vers `/gear/new?mode=catalog`.
- **Onglet « Mon profil »** ([`profil.tsx`](../mobile/src/app/(tabs)/profil.tsx)) :
  - **Carte identité randonneur** : grand cercle avatar vert sauge avec initiales + pastille caméra Orange Balise, nom affiché en gras, `@pseudo`, et bouton pilule contour « Modifier » ouvrant `/profile/edit`.
  - **Carte « Préférences terrain »** : ligne « Niveau » avec badge Vert Forêt, « Capacité de portage max » avec `Stepper variant="track"` sauvegardant directement dans `user_preferences` (anti-rebond 350 ms), et « Sensibilité au froid » avec valeur `tabular-nums` + badge bleu ciel pastel (`#E0F2FE`).
  - **Carte « Mes statistiques »** : 3 colonnes centrées dynamiques (`tabular-nums`) branchées sur le casier réel (*Sacs actifs* / *Équipements* / *Poids total porté*).
  - **Carte « Compte & préférences »** : lignes cliquables avec icônes pastel et chevrons (`Unités (g / kg / °C)`, `Aide & guides`, `CGU & confidentialité`) ouvrant chacune une modale `Dialog` dédiée.
  - **Bas de page** : bouton contour rouge doux « Se déconnecter » (purge le cache TanStack Query) et lien discret « Supprimer mon compte » conservant `delete_my_account()` derrière sa modale de confirmation destructive.
- **Nouvel écran « Modifier le profil »** ([`edit.tsx`](../mobile/src/app/profile/edit.tsx), [`_layout.tsx`](../mobile/src/app/profile/_layout.tsx), [`_layout.tsx` racine](../mobile/src/app/_layout.tsx), [`useProfile.ts`](../mobile/src/hooks/useProfile.ts), [`useUsernameAvailability.ts`](../mobile/src/hooks/useUsernameAvailability.ts)) :
  - Header fixe en haut : retour rond `<`, titre « Modifier le profil » centré, lien « Annuler » à droite.
  - Zone avatar centrée : cercle vert sauge + initiales dynamiques + pastille caméra Orange Balise + lien souligné Vert Forêt « Changer la photo » (modale d'info).
  - **Carte « Informations personnelles »** : *Nom affiché*, *Pseudo* (icône `@` sans doublon `@`, bordure Vert Forêt et badge `✓ Disponible` via `is_username_available()` déclenché uniquement lorsque le pseudo diffère de l'actuel), et *Adresse e-mail* en lecture seule avec cadenas et texte d'aide.
  - **Carte « Préférences terrain »** : sélecteurs 3 pilules pour *Niveau* (`Débutant` / `Confirmé` / `Expert`) et *Sensibilité au froid* (`Peu frileux` / `Normal` / `Frileux`).
  - Bouton pilule Orange Balise « Enregistrer les modifications » mettant à jour `profiles` et `user_preferences`, invalidant les clés TanStack Query et revenant sur Profil.

**Vérifications** : `npx tsc --noEmit` → 0 erreur · `npx eslint src --max-warnings=0` → 0 erreur / 0 alerte · `npx expo export --platform android` → 3 857 modules compilés sans erreur.

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Vérification du pseudo en édition | Hook partagé [`useUsernameAvailability.ts`](../mobile/src/hooks/useUsernameAvailability.ts) avec option `skip: true` quand le pseudo saisi est identique au pseudo actuel (zéro requête inutile ni faux « déjà pris ») |
| Sauvegarde directe du portage sur Profil | État optimiste local + anti-rebond `350 ms` sur `useUpdatePreferences` (réactivité immédiate sans `setState` synchrone dans `useEffect`) |
| Sac actif du casier | Sélection persistée par compte (`balise.activeBag.<uid>`) avec repli automatique sur le premier sac à dos détecté via `isBackpackGear` |

### ⏭️ Prochaine étape prévue
**Mission 4 — Projets, Météo & Sac commun** (fiche sortie, météo Open-Meteo via Edge Function + `weather_gear_rules`, sac commun réparti).

---

## Itération 3E — 2026-11-26 — Configuration post-inscription en 2 étapes (Préférences terrain & Premier sac)

### ✅ Accompli
- **Garde de navigation post-inscription (une seule fois)** ([`AuthProvider.tsx`](../mobile/src/providers/AuthProvider.tsx), [`_layout.tsx`](../mobile/src/app/_layout.tsx), [`index.tsx`](../mobile/src/app/index.tsx)) :
  - Ajout de `needsPostSignUpSetup` et `completePostSignUpSetup()` persistés par utilisateur et par e-mail (`balise.setup.pending.<uid>`, `balise.setup.pending.email.<email>`, `balise.setup.done.<uid>`).
  - S'affiche uniquement après une inscription (en dev après l'aperçu e-mail, en prod dès la première connexion après validation du lien) tant que l'utilisateur n'a ni terminé ni appuyé sur « Plus tard ». Ne bloque jamais les connexions suivantes des comptes existants.
  - Groupe `Stack.Protected` dédié `(setup)` + ouverture de la pile `gear` aux utilisateurs authentifiés en cours de configuration afin de réutiliser `/gear/scan`.
- **Écran 1/2 — Préférences terrain** ([`setup.tsx`](../mobile/src/app/(setup)/setup.tsx), [`_layout.tsx`](../mobile/src/app/(setup)/_layout.tsx), [`Logo.tsx`](../mobile/src/components/ui/Logo.tsx)) :
  - Barre haute fixe sous la zone sûre : mini logo Balise horizontal à gauche, badge sauge `Configuration 1/2` centré, lien discret « Plus tard » à droite.
  - Carte blanche `rounded-3xl` centrée verticalement : sélecteur de niveau (`Débutant` / `Confirmé` / `Expert`, actif Vert Forêt `#1B4332` texte blanc), jauge `Stepper variant="track"` pour la capacité de portage max (`kg`, `tabular-nums`) et choix de sensibilité au froid (`Peu frileux` `-2°C`, `Normal` `0°C`, `Frileux` `+2°C`, actif bleu ciel pastel `#E0F2FE` / `#0369A1`).
  - Bouton pilule Orange Balise « Continuer » sauvegardant simultanément dans `profiles` (`experience_level`) et `user_preferences` (`default_max_carry_weight_g`, `cold_sensitivity_offset_c`).
- **Écran 2/2 — Premier sac à dos & dimension communautaire** ([`setup.tsx`](../mobile/src/app/(setup)/setup.tsx), [`scan.tsx`](../mobile/src/app/gear/scan.tsx), [`scanHandoff.ts`](../mobile/src/lib/scanHandoff.ts), [`useGearCatalog.ts`](../mobile/src/hooks/useGearCatalog.ts), [`useUserGear.ts`](../mobile/src/hooks/useUserGear.ts), [`numbers.ts`](../mobile/src/lib/numbers.ts)) :
  - Barre haute fixe : bouton retour `<` vers l'étape 1/2, badge `Configuration 2/2` centré, lien « Plus tard ».
  - Bandeau vert sauge clair « Scanner le code-barres de mon sac » branché sur `/gear/scan?returnTo=setup` avec relais typé `scanHandoff` (pré-remplit la fiche si trouvée dans `gear_catalog`, ou retient le code-barres scanné si inconnu).
  - Recherche temps réel dans `gear_catalog` (`useCatalogSearch`, priorisation des catégories `backpack`/`bags`, sélection en 1 tap avec nom, volume, poids et badge `Communauté`).
  - Champs côte à côte `Volume` (`L`, décimal tolérant la virgule) et `Poids à vide` (`g`, espaces de milliers tolérés, icône `Scale` de `lucide-react-native` à gauche, aucun cadenas).
  - Switch Vert Forêt « Partager ce modèle avec la communauté » activé par défaut : soumet le nouveau modèle dans `gear_catalog` (`useSubmitCatalogItem` enrichi de `volumeL`, repli transparent en casier privé si conflit d'unicité code-barres en attente chez un tiers) puis l'ajoute à `user_gear` (`useAddUserGear`), avant d'ouvrir `/casier`.

**Vérifications** : `npx tsc --noEmit` → 0 erreur · `npx eslint src --max-warnings=0` → 0 erreur / 0 alerte · `npx expo export --platform android` → 3 854 modules compilés sans erreur.

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Déclenchement unique post-inscription | Double clé `AsyncStorage` (`pending.email` posée au `signUp` + `pending.<uid>` / `done.<uid>`) et ref synchrone `pendingSetupRef` pour éviter tout flash vers `(tabs)` sans jamais bloquer un compte existant |
| Retour du scanner vers Setup | Relais mémoire typé [`scanHandoff.ts`](../mobile/src/lib/scanHandoff.ts) consommé dans `useFocusEffect`, évitant de polluer l'historique Expo Router |
| Volume en casier privé | `gear_catalog` stocke `volume_l` nativement ; si le partage communautaire est désactivé (`user_gear` seul), le volume saisi est conservé dans `notes` (`Volume : X L`) sans toucher au schéma SQL |

### ⏭️ Prochaine étape prévue
**Mission 4 — Projets, Météo & Sac commun** (fiche sortie, météo Open-Meteo via Edge Function + `weather_gear_rules`, sac commun réparti).

---

## Itération 3D-bis — 2026-11-25 — Centrage Lovart Auth & confirmation e-mail Dev/Prod

### ✅ Accompli
- **Centrage vertical fidèle à Lovart (`sign-in.tsx`, `sign-up.tsx`)** : sur `sign-up` (étapes 1/2, 2/2 et confirmation e-mail), la barre de navigation haute (`<`, mini logo Balise, badge `Étape X/2`) reste fixe tout en haut sous la zone sûre (`pt-2 pb-4`), tandis que le formulaire en dessous est centré harmonieusement dans un `ScrollView` (`flexGrow: 1, justifyContent: 'center'`) sans trou sous la carte.
- **Raffinements visuels Lovart** : recadrage de `logo.png` dans [`Logo.tsx`](../mobile/src/components/ui/Logo.tsx) (compensation des marges transparentes du canevas 2048×2048 et suppression du halo d'ombre carré sur Web), bouton retour rond doux, barres d'étapes centrées sous la pilule `Étape 1/2`, et champs `rounded-2xl` doux à icônes Vert Forêt dans [`TextField.tsx`](../mobile/src/components/ui/TextField.tsx).
- **Correctif texte d'aide mot de passe** : affiche uniquement `"8 caractères minimum"` à vide, puis dynamiquement `faible` / `moyen` / `fort` dès la saisie.
- **Écran « Vérifiez votre boîte mail » Dev vs Prod** ([`AuthProvider.tsx`](../mobile/src/providers/AuthProvider.tsx), [`_layout.tsx`](../mobile/src/app/_layout.tsx), [`index.tsx`](../mobile/src/app/index.tsx), [`sign-up.tsx`](../mobile/src/app/(auth)/sign-up.tsx)) :
  - **Production (`session === null`)** : blocage strict par `Stack.Protected`, boutons « Retour à la connexion », « Renvoyer l'e-mail » (cooldown 60 s) et « Utiliser une autre adresse ».
  - **Dev uniquement (`__DEV__` + `session !== null` sur `balise-dev`)** : état temporaire `pendingEmailVerificationPreview` armé de façon atomique lors de `signUp` pour retenir `Stack.Protected` dans `(auth)` sans flash vers `(tabs)`, bandeau discret `"Mode dev : vérification e-mail désactivée sur balise-dev"` et bouton principal « Suivant » pour entrer dans `(tabs)`. Strictement inactif hors `__DEV__`.

**Vérifications** : `tsc --noEmit` → 0 erreur · `npx eslint src --max-warnings=0` → 0 erreur / 0 alerte · `npx expo export --platform android` → 3 851 modules compilés.

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Anti-flash Dev | `pendingSignUpEmailRef` armé avant `supabase.auth.signUp` pour poser `pendingEmailVerificationPreview` dans le même batch React que `setSession` lors de `onAuthStateChange` |
| Isolation Prod | `pendingEmailVerificationPreview` retourné à `null` dès que `!__DEV__` ; l'écran d'aperçu est impossible en build release |

### ✅ Checklist pré-production (rappel)
- [ ] **Supabase Auth** : réactiver **« Confirm email »** sur le projet Supabase de production avant la mise en ligne (désactivé uniquement sur `balise-dev`).
- [ ] Compresser/redimensionner les PNG 2048×2048 (`onboarding/*`, `brand/logo.png`, `auth/verify-email.png`).

### ⏭️ Prochaine étape prévue
**Mission 4 — Projets, Météo & Sac commun** (fiche sortie, météo Open-Meteo via Edge Function + `weather_gear_rules`, sac commun réparti).

---

## Itération 3D — 2026-11-25 — Refonte Authentification alignée Lovart

### ✅ Accompli
- **Logo officiel** ([`Logo.tsx`](../mobile/src/components/ui/Logo.tsx)) : remplacement de l'icône vectorielle par [`logo.png`](../mobile/assets/brand/logo.png) (`require(...)`, `resizeMode="contain"`, coins arrondis), décliné en `sm`, `md` et `lg`.
- **Connexion** ([`sign-in.tsx`](../mobile/src/app/(auth)/sign-in.tsx)) : logo `lg`, titre sans-serif gras « Bon retour sur le sentier », carte blanche `rounded-3xl` avec labels au-dessus des champs, bouton pilule Orange Balise texte blanc, lien « Créer un compte ».
- **Inscription en 2 étapes** ([`sign-up.tsx`](../mobile/src/app/(auth)/sign-up.tsx)) :
  - En-tête commun : bouton retour `<`, mini logo centré, pilule sauge `Étape 1/2` / `Étape 2/2` et barre de progression à 2 segments Vert Forêt.
  - **Étape 1/2 (Identifiants)** : e-mail, mot de passe avec **barre de robustesse à 4 segments** (faible rouge / moyen ambre / fort Vert Forêt), confirmation avec coche verte dès concordance, validation des 3 champs avant passage à l'étape 2.
  - **Étape 2/2 (Profil randonneur)** : avatar sauge dynamique (initiales du nom affiché / pseudo ou icône utilisateur) + pastille appareil photo ouvrant une modale `Dialog` d'information ; champ Pseudo avec label au-dessus, icône `@`, bordure Vert Forêt et badge `Disponible` via `is_username_available()` ; nom affiché ; liens CGU & Politique de confidentialité ouvrant un `Dialog` récapitulatif ; soumission Supabase unique en fin d'étape 2.
- **Confirmation d'e-mail** ([`sign-up.tsx`](../mobile/src/app/(auth)/sign-up.tsx)) : bouton `<`, illustration [`verify-email.png`](../mobile/assets/auth/verify-email.png), badge centré `DERNIÈRE ÉTAPE`, adresse affichée en gras, CTA Orange « Retour à la connexion », bouton secondaire blanc « Renvoyer l'e-mail » branché sur `supabase.auth.resend({ type: 'signup', email })` avec cooldown de 60 s, et lien « Utiliser une autre adresse ».
- **Composants & clavier** : [`TextField.tsx`](../mobile/src/components/ui/TextField.tsx) enrichi (`tone="success"` + `rightAccessory`), [`Dialog.tsx`](../mobile/src/components/ui/Dialog.tsx) (`cancelLabel={null}` pour les modales d'information), [`app.json`](../mobile/app.json) (`softwareKeyboardLayoutMode: "resize"` sur Android).

**Vérifications** : `tsc --noEmit` → 0 erreur · `npx eslint src --max-warnings=0` → 0 erreur / 0 alerte · `npx expo export --platform android` → 3 851 modules, `logo.png` et `verify-email.png` empaquetés sans erreur.

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Wizard 2 étapes | Découpage purement client dans `sign-up.tsx` ; `signUp` Supabase reste exécuté en une seule fois à la fin de l'étape 2 |
| Clavier Android | `softwareKeyboardLayoutMode: "resize"` dans `app.json` + `Screen scroll` pour éviter de masquer le bouton principal |
| Modales info | Extension de `Dialog` (`cancelLabel={null}`) réutilisée pour l'avatar et les mentions légales (CGU / Confidentialité) |

### ⚠️ Note technique (optimisation future)
- `logo.png` (2,3 Mo) et `verify-email.png` (3,4 Mo) sont en 2048×2048 : à compresser/redimensionner avant la release store.

### ⏭️ Prochaine étape prévue
**Mission 4 — Projets, Météo & Sac commun** (fiche sortie, météo Open-Meteo via Edge Function + `weather_gear_rules`, sac commun réparti).

---

## Itération 3C-bis — 2026-11-25 — Onboarding aligné Lovart (illustrations 3D & proportions)

### ✅ Accompli
- **Illustrations 3D Lovart intégrées** ([`welcome.tsx`](../mobile/src/app/(onboarding)/welcome.tsx)) : remplacement des compositions d'icônes vectorielles par les 3 PNG RGBA transparents importés statiquement via `require(...)` (`resizeMode="contain"`) — [`poids.png`](../mobile/assets/onboarding/poids.png), [`meteo.png`](../mobile/assets/onboarding/meteo.png), [`sac-commun.png`](../mobile/assets/onboarding/sac-commun.png).
- **Badges pilules centrés et colorés par slide** ([`Badge.tsx`](../mobile/src/components/ui/Badge.tsx)) : ajout des props `align="center"` (`self-center`, corrige l'ancien `self-start` qui plaçait le badge à gauche) et `size="md"` :
  - Slide 1 (`POIDS`) : fond `#E6F2EC`, texte `#1B4332` (`tone="success"`).
  - Slide 2 (`MÉTÉO`) : fond `#E0F2FE`, texte `#0284C7` (`tone="info"`, ajusté de `text-sky-700` vers `text-sky-500`).
  - Slide 3 (`SAC COMMUN`) : fond `#FEF3C7`, texte `#B45309` (`tone="warning"`).
- **Équilibre vertical et anti-saut** : barre « Passer » à hauteur fixe `h-12` sur les 3 slides ; zone illustration agrandie à **46 % de la hauteur disponible** (`pageSize.h * 0.46`) et **85 % de la largeur** (`pageSize.w * 0.85`), bloc `[Illustration + Badge + Titre + Paragraphe]` centré verticalement pour supprimer le vide en bas.
- **Calcul dynamique conservé** : mesure `onLayout` (`pageSize.w`, `pageSize.h`) et détection d'index sur `onScroll`, `onMomentumScrollEnd` et `Suivant` → `Commencer`.

**Vérifications** : `tsc --noEmit` → 0 erreur · `npx eslint src --max-warnings=0` → 0 erreur / 0 alerte · `npx expo export --platform web` → 3 077 modules et les 3 assets PNG compilés.

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Chargement des PNG | `require(...)` statique (compatible Metro iOS, Android et Web) |
| Centrage du badge | Prop `align?: 'start' \| 'center'` sur `Badge` pour garder `self-start` ailleurs (cartes Casier, Profil) |
| Sizing responsive | Mesure `onLayout` du conteneur (`w` et `h`) pour dimensionner l'illustration à 46 % de la hauteur utile |

### ⚠️ Note technique (optimisation future)
- Les 3 PNG source pèsent ~3,4 à 3,6 Mo chacun (2048×2048). À compresser / redimensionner (~900×900 WebP/PNG optimisé) avant le build store pour alléger l'app.

### ⏭️ Prochaine étape prévue
**Mission 4 — Projets, Météo & Sac commun** (fiche sortie, météo Open-Meteo via Edge Function + `weather_gear_rules`, sac commun réparti).

---

## Itération 3C — 2026-11-25 — Pivot Design System « Outdoor Lumineux »

### ✅ Accompli

**Nouvel arbitrage PO appliqué** : abandon du Dark Mode intégral au profit de la direction artistique **Outdoor Lumineux (Light Mode)** alignée sur la maquette de référence (écrans 1 Onboarding, 2 Mon Casier, 4 Profil). Aucune modification de la logique métier, des hooks TanStack Query, de `queryClient.ts`, `queryKeys.ts`, `errors.ts`, `barcode.ts`, des routes Expo Router, de `database.ts` ni des migrations SQL.

**1. Pivot Light Mode & tokens (`palette.js`, `theme/index.ts`, `tailwind.config.js`, `app.json`)**
- [`app.json`](../mobile/app.json) : `userInterfaceStyle: "light"`, fond & splash `#F6F7F4` ; [`_layout.tsx`](../mobile/src/app/_layout.tsx) : `<StatusBar style="dark" />`.
- [`palette.js`](../mobile/src/theme/palette.js) : fond minéral `#F6F7F4`, surfaces blanches `#FFFFFF` bordées `#E6EAE4`, textes `#131D17` / `#5C6B62`, Vert Forêt profond `#1B4332`, Vert Sauge pastel `#E6F2EC`, Orange Balise `#EA580C` (CTA pleins en pilule à **texte blanc pur**), accents pastel (`amber` `#FEF3C7`/`#D97706`, `sky` `#E0F2FE`/`#0284C7`, `danger` `#FEE2E2`/`#DC2626`).
- Composants mis à jour pour le thème clair : [`Button`](../mobile/src/components/ui/Button.tsx) (pilule pleine Orange texte blanc), [`Card`](../mobile/src/components/ui/Card.tsx) (ombres douces + ton `brand` `#1B4332` et `highlight` sauge), [`Badge`](../mobile/src/components/ui/Badge.tsx), [`Chip`](../mobile/src/components/ui/Chip.tsx) (active `#1B4332` texte blanc, inactive blanche avec mini icône colorée), [`Stepper`](../mobile/src/components/ui/Stepper.tsx) (variante `track` avec jauge Vert Forêt), [`SwitchRow`](../mobile/src/components/ui/SwitchRow.tsx), [`TextField`](../mobile/src/components/ui/TextField.tsx), [`Dialog`](../mobile/src/components/ui/Dialog.tsx), [`RatingInput`](../mobile/src/components/ui/RatingInput.tsx), [`CategoryAvatar`](../mobile/src/components/gear/CategoryAvatar.tsx) (carrés pastel distincts par catégorie + `CategoryMiniIcon`), [`GearRow`](../mobile/src/components/gear/GearRow.tsx) et [`Logo`](../mobile/src/components/ui/Logo.tsx).

**2. Onboarding refondu + correction des 2 bugs d'affichage ([`welcome.tsx`](../mobile/src/app/(onboarding)/welcome.tsx))**
- **Bug corrigé — texte coupé à droite des slides 2 et 3** : suppression du conteneur à padding horizontal qui entrait en conflit avec `useWindowDimensions().width`, et mesure dynamique de la largeur réelle du `FlatList` via `onLayout` (`pageWidth`), avec marges `px-8` et `max-w-sm`.
- **Bug corrigé — pagination figée sur le point 1** : synchronisation de l'index actif à la fois dans `onScroll` (`scrollEventThrottle={16}`), `onMomentumScrollEnd` et lors de l'appui sur « Suivant », assurant la bascule de l'indicateur orange et du bouton « Suivant » → « Commencer » sur la 3ᵉ slide.
- Médaillons visuels lumineux centrés avec pastilles flottantes pour chaque slide (*Poids* `4,2 kg`, *Météo* `2°C / 14°C`, *Sac commun* `2 + 2 + 2`), badge sauge, titre fort et pilule Orange Balise.

**3. Alignement des autres écrans**
- **Auth** ([`sign-in.tsx`](../mobile/src/app/(auth)/sign-in.tsx), [`sign-up.tsx`](../mobile/src/app/(auth)/sign-up.tsx)) : fond `#F6F7F4`, cartes blanches, logo Vert Forêt, CTA pilule Orange texte blanc, écran de confirmation e-mail clair.
- **Tab Bar & placeholders** ([`_layout.tsx`](../mobile/src/app/(tabs)/_layout.tsx), [`projets.tsx`](../mobile/src/app/(tabs)/projets.tsx), [`amis.tsx`](../mobile/src/app/(tabs)/amis.tsx)) : `expo-router/js-tabs` conservé, barre blanche `#FFFFFF` bordée `#E6EAE4`, onglet actif `#EA580C`, placeholders en thème clair (feature Projets non codée, réservée à la Mission 4).
- **Mon Casier** ([`casier.tsx`](../mobile/src/app/(tabs)/casier.tsx)) : header épuré avec bouton Scan rapide, carte synthèse `#1B4332` `rounded-3xl` avec poids `tabular-nums` + pilule ambre « X sans poids », chips avec `Tout (X)` Vert Forêt et mini icônes colorées, cartes blanches avec pastilles pastel + badge « Prêtable » / « En attente » / « Refusée » + étoile dorée, pilule Orange « Scanner un objet » + accès rapide recherche.
- **Pile `gear/`** ([`add.tsx`](../mobile/src/app/gear/add.tsx), [`search.tsx`](../mobile/src/app/gear/search.tsx), [`new.tsx`](../mobile/src/app/gear/new.tsx), [`catalog/[id].tsx`](../mobile/src/app/gear/catalog/[id].tsx), [`[id].tsx`](../mobile/src/app/gear/[id].tsx)) : thème clair unifié ; [`scan.tsx`](../mobile/src/app/gear/scan.tsx) conserve le viseur sombre immersif sur la caméra active avec bandeau bas et écran de permissions en charte claire.
- **Profil** ([`profil.tsx`](../mobile/src/app/(tabs)/profil.tsx)) : avatar rond `#1B4332` à initiales blanches, badge sauge du niveau, cartes blanches « Préférences terrain » (jauges `-` / `+` Vert Forêt pour portage et sensibilité au froid) et « Confidentialité & Notifications », ligne cliquable « Déconnexion > », bouton rouge contour « Supprimer mon compte » et modale `Dialog` blanche à fort contraste.

**Vérifications** : audit des classes résiduelles Dark Mode propre · `tsc --noEmit` → 0 erreur · `npx eslint src --max-warnings=0` → 0 erreur / 0 alerte · `npx expo export --platform android` → bundle généré (3 846 modules).

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Largeur d'onboarding | Mesure `onLayout` du conteneur `FlatList` plutôt que `useWindowDimensions` (évite tout décalage sous zones sûres ou marges parentes) |
| Jauges Profil | `Stepper` étendu avec `variant="track"` pour reproduire fidèlement les curseurs de la maquette sans dépendance native supplémentaire |
| Scanner | Fond sombre conservé uniquement sur le flux caméra actif (`scan.tsx`) pour la lisibilité du viseur ; permissions et tiroir inférieur en charte claire |

### ⏭️ Prochaine étape prévue
**Mission 4 — Projets, Météo & Sac commun** (inspirée de l'écran 3 de la maquette : fiche sortie, carte météo Open-Meteo via Edge Function + règles matériel, sac commun réparti et barre de charge par participant).

---

## Itération 3B — 2026-11-25 — Passe Design & UX « Outdoor Pro »

### ✅ Accompli

**Zéro régression garantie** : `queryClient.ts`, `queryKeys.ts`, `errors.ts`, tous les hooks TanStack Query, la normalisation code-barres GTIN-13, les noms de routes Expo Router, `src/types/database.ts` et les migrations SQL sont restés strictement intacts.

**1. Design System enrichi (thème `palette.js`, Dark Mode plein soleil)**
- **Composants existants sublimés** :
  - [`Button`](../mobile/src/components/ui/Button.tsx) : variante `dangerOutline`, icône à gauche, format `sm` (44 pt) / `md` (56 pt), retour haptique centralisé (`haptic.tap`).
  - [`TextField`](../mobile/src/components/ui/TextField.tsx) : unité à droite (`suffix`, ex. `g`, `kg`), option `tabular` (`tabular-nums`), état lecture seule atténué.
  - [`Screen`](../mobile/src/components/ui/Screen.tsx) : `extraTop` / `extraBottom` pour cumuler proprement avec les zones sûres sans conflit de style.
  - [`Chip`](../mobile/src/components/ui/Chip.tsx) : hauteur 44 pt, pastille d'effectif (`count`) en `tabular-nums`, haptique de sélection.
  - [`Dialog`](../mobile/src/components/ui/Dialog.tsx) : bandeau + icône d'alerte en mode `destructive`, contenu défilant (`maxHeight: 45 %`) pour rester lisible avec grandes polices, fort contraste.
  - [`RatingInput`](../mobile/src/components/ui/RatingInput.tsx) : mode `compact` (libellé à gauche, étoiles à droite) avec haptique.
  - [`SwitchRow`](../mobile/src/components/ui/SwitchRow.tsx) : icône optionnelle, haptique au basculement.
  - [`StateViews`](../mobile/src/components/ui/StateViews.tsx) : `ErrorState` avec icône d'alerte vectorielle + ajout du squelette animé `GearListSkeleton`.
- **Nouveaux composants** : [`Badge`](../mobile/src/components/ui/Badge.tsx), [`Card`](../mobile/src/components/ui/Card.tsx), [`SectionHeader`](../mobile/src/components/ui/SectionHeader.tsx), [`SegmentedControl`](../mobile/src/components/ui/SegmentedControl.tsx), [`Stepper`](../mobile/src/components/ui/Stepper.tsx), [`ComingSoon`](../mobile/src/components/ui/ComingSoon.tsx), [`Weight`](../mobile/src/components/gear/Weight.tsx) (`tabular-nums`), [`CategoryAvatar`](../mobile/src/components/gear/CategoryAvatar.tsx), [`OptionCard`](../mobile/src/components/gear/OptionCard.tsx), et utilitaire [`haptics.ts`](../mobile/src/lib/haptics.ts).

**2. Améliorations écran par écran**
- **Onglets `(tabs)`** ([`_layout.tsx`](../mobile/src/app/(tabs)/_layout.tsx)) : conservation de `expo-router/js-tabs`, pastille Orange Sécurité + trait renforcé sur l'onglet actif, cibles ≥ 52 pt, masquage au clavier (`tabBarHideOnKeyboard`). Placeholders **Projets** ([`projets.tsx`](../mobile/src/app/(tabs)/projets.tsx)) et **Amis** ([`amis.tsx`](../mobile/src/app/(tabs)/amis.tsx)) habillés avec `ComingSoon` et cartes d'aperçu outdoor.
- **Casier** ([`casier.tsx`](../mobile/src/app/(tabs)/casier.tsx) & [`GearRow.tsx`](../mobile/src/components/gear/GearRow.tsx)) : carte de synthèse Vert Forêt avec poids total en `tabular-nums`, badge discret d'alerte si des objets ne sont pas pesés, filtres par catégorie avec compteurs, cartes matériel enrichies (avatar catégorie, marque en capitales, icônes favori / prêtable, note, badges distincts « En attente de modération » et « Fiche refusée », alerte « Poids ? »), barre d'actions fixe en bas à une main (**Scanner** / **Rechercher**), squelette `GearListSkeleton` au chargement.
- **Pile `gear/`** :
  - **Ajout** ([`add.tsx`](../mobile/src/app/gear/add.tsx)) : 3 `OptionCard` hiérarchisées (Scanner mis en avant, Rechercher, Ajout privé).
  - **Scanner** ([`scan.tsx`](../mobile/src/app/gear/scan.tsx)) : viseur immersif avec masque noir 65 %, 4 coins Orange Sécurité, ligne de balayage animée, bouton torche (`enableTorch`), bandeau bas ergonomique avec repli recherche texte, écran de permission refusée pédagogique (3 points de réassurance avant demande / guide en 3 étapes + lien Réglages si bloqué).
  - **Recherche** ([`search.tsx`](../mobile/src/app/gear/search.tsx)) : cartes résultats aérées (avatar catégorie, marque, poids `tabular-nums`, note communautaire, badge modération) et options de repli distinctes (**Proposer une fiche au catalogue** vs **Ajouter à mon casier uniquement**).
  - **Nouvelle fiche** ([`new.tsx`](../mobile/src/app/gear/new.tsx)) : `SegmentedControl` clair entre « Fiche catalogue » et « Casier seul » (masquage des champs marque/code-barres en mode privé), gestion propre du conflit de code-barres avec bascule directe vers « Casier seul ».
  - **Fiche catalogue** ([`catalog/[id].tsx`](../mobile/src/app/gear/catalog/[id].tsx)) : en-tête avec `CategoryAvatar`, tableau de caractéristiques en `Card`, bandeau modération `pending` explicite.
  - **Édition** ([`[id].tsx`](../mobile/src/app/gear/[id].tsx)) : formulaire découpé en 4 `Card` lisibles (**Identité & poids** avec `Stepper` quantité, **Statut & prêt**, **Mon évaluation** avec les 4 `RatingInput` compacts, **Notes privées**), barre d'enregistrement fixe (avec marge zone sûre) dès qu'une modification est en cours, bouton `dangerOutline` et modale `Dialog` de suppression.
- **Profil** ([`profil.tsx`](../mobile/src/app/(tabs)/profil.tsx)) : avatar initiale, badge de niveau, 4 sections en cartes (**Profil**, **Préférences terrain** avec `Stepper` sensibilité au froid, **Visibilité & notifications**, **Session**), barre d'enregistrement fixe quand modifié, zone de danger isolée et `Dialog` de confirmation mettant en regard ce qui est supprimé et le transfert/clôture des projets.

**Vérifications** : `tsc --noEmit` → 0 erreur · `npx eslint src --max-warnings=0` → 0 erreur / 0 alerte · `npx expo export --platform android` → bundle généré (3 846 modules).

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Icônes de catégories | Composant statique [`CategoryAvatar`](../mobile/src/components/gear/CategoryAvatar.tsx) (`switch`) au lieu d'un composant renvoyé dynamiquement : conforme à `react-hooks/static-components` et factorise les 4 écrans consommateurs |
| Poids tabulaires | Composant [`Weight`](../mobile/src/components/gear/Weight.tsx) et prop `tabular` sur `TextField` (`tabular-nums`) pour éviter les décalages visuels |
| Haptique | Utilitaire [`haptics.ts`](../mobile/src/lib/haptics.ts) sans effet sur le web, silencieux en cas d'indisponibilité matérielle |
| Pas à pas | Composant partagé [`Stepper`](../mobile/src/components/ui/Stepper.tsx) utilisé pour la quantité (`gear/[id]`) et le décalage froid (`profil`) |

### ⏭️ Prochaine étape prévue
**Mission 4 — Projets, Météo & Sac commun** : création de randonnées, intégration Open-Meteo via Edge Function (`weather-sync` + `weather_gear_rules` croisées avec `cold_sensitivity_offset_c`), checklist personnelle vs sac commun et répartition fractionnée entre participants (`project_item_assignments` + vue `project_member_loads`).

---

## Itération 3 — 2026-11-25 — Mission 3A : couche data, onglets, profil, casier & scan

### ✅ Accompli

**Arbitrages PO appliqués** : backend = projet Supabase Cloud `balise-dev` (confirmation e-mail désactivée en dev) ; Apple/Google Sign-In reporté en V2 ; « Mot de passe oublié » au backlog (non implémenté) ; UI : composants du Design System réutilisés, passe Design à venir.

**1. Couche data (TanStack Query v5)**
- `QueryClientProvider` à la racine, `QueryClient` singleton ([`queryClient.ts`](../mobile/src/lib/queryClient.ts)) : `staleTime` 60 s, pas de retry sur les erreurs déterministes (RLS, contrainte, introuvable), rafraîchissement au retour au premier plan.
- **Cache vidé à la déconnexion** (événement `SIGNED_OUT`, appel explicite à `signOut()`, suppression de compte) **et au changement d'utilisateur**. Toutes les clés privées embarquent l'id utilisateur ([`queryKeys.ts`](../mobile/src/lib/queryKeys.ts)).
- Erreurs typées : `DataError` ([`errors.ts`](../mobile/src/lib/errors.ts)) convertit les codes PostgREST (42501, 23505, 23514, P0001, PGRST116…) en messages français + détection d'un cas métier précis (code-barres déjà pris).
- Hooks typés depuis `database.ts` (types de lignes jointes inférés par `QueryData`, vérifiés par un test de typage négatif) : profil et préférences, catégories (arborescence), marques (recherche + « trouver ou créer »), catalogue (fiche, recherche, code-barres, soumission), casier (liste, élément, ajout, modification, suppression).

**2. Navigation** : `(tabs)` à 4 onglets — Casier, Projets (placeholder), Amis (placeholder), Profil — derrière la garde d'auth existante. La route `/` redirige selon l'état (session / onboarding). Pile `gear/` au-dessus des onglets.

**3. Profil** : édition de `display_name`, `bio`, niveau, capacité de portage, sensibilité au froid, visibilité du casier et du profil, 3 notifications. Déconnexion (purge du cache). **Suppression de compte** via la RPC `delete_my_account()` derrière une modale qui rappelle le transfert des projets au participant le plus ancien (ou leur clôture).

**4. Casier**
- Liste avec poids unitaire et total (le total signale les objets sans poids), filtre par catégorie racine, rafraîchissement par tirage, états chargement/erreur/vide.
- Édition : surnom, poids réel (retombe sur le poids catalogue si vide), quantité, état, prêtable, favori, 4 notes (globale, confort, durabilité, rapport qualité-prix), avis, notes privées ; suppression avec confirmation.
- Ajout par **scan** (`expo-camera`, EAN-8/13, UPC-A/E) : permission demandée, refus définitif → lien vers les réglages système, retour des réglages géré, verrou synchrone anti-double-scan, caméra démontée hors focus ; **normalisation UPC-A/EAN-13** (iOS et Android ne renvoient pas la même forme). Ajout par **recherche texte** (anti-rebond, échappement des jokers `%` `_`).
- Code introuvable → soumission d'une fiche **`pending`** puis ajout au casier (le schéma l'autorise : l'auteur voit sa fiche en attente). Le statut « En attente de modération » / « Fiche refusée » s'affiche dans le casier. Repli « Ajouter à mon casier uniquement » (sans fiche communautaire).

**Qualité** : `tsc --noEmit` 0 erreur · ESLint (config Expo) 0 erreur/0 alerte · bundle Android compilé · **77 tests SQL au vert** (10 nouveaux, `06_mobile_flows`, qui verrouillent les hypothèses RLS du code mobile). **Aucune migration modifiée.**

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Cache | Singleton partagé avec `AuthProvider` pour le vider hors arbre React ; clés préfixées par l'id utilisateur |
| Écritures | Uniquement les colonnes autorisées par les privilèges de colonne ; `.single()` sur update pour détecter une écriture filtrée par la RLS ; suppression vérifiée par `returning` |
| Fiche en attente | Ajout au casier autorisé tout de suite ; si l'ajout échoue après création, la fiche n'est pas recréée au nouvel essai |
| Code-barres | Forme canonique GTIN-13 à l'écriture, toutes variantes à la lecture ; conflit d'unicité sur fiche invisible (en attente chez un autre membre) → repli casier seul |
| Tabs | `expo-router/js-tabs` (le `Tabs` historique est déprécié en SDK 58) |
| Modale | Composant `Dialog` maison (`Alert` ne fonctionne pas sur le web) |
| Lint | ESLint 9 + `eslint-config-expo` ajoutés (absents jusque-là) ; règle `no-unescaped-entities` désactivée (textes français) |
| Extensions du Design System | `Button` variante `danger`, `Screen` (`insetTop`/`insetBottom`), `TextField` multiligne ; nouveaux : `Chip`, `Dialog`, `RatingInput`, `SwitchRow`, états chargement/erreur/vide |

### 📱 À tester sur appareil physique
1. **Caméra** : première demande, refus simple, refus définitif (bouton « Ouvrir les réglages » puis retour dans l'app), lecture réelle EAN-13 / EAN-8 / UPC-A / UPC-E, un seul déclenchement par code, retour depuis la fiche → scanner réarmé.
2. **UPC-A sur iOS vs Android** : un même produit scanné sur les deux plateformes doit retrouver la même fiche.
3. **Parcours complet** sur `balise-dev` : inscription → onboarding → ajout par scan → fiche inconnue → soumission → casier (badge « en attente »).
4. **Clavier** sur les formulaires longs (fiche, édition, profil), champs multilignes.
5. **Suppression de compte** : bascule automatique vers la connexion, et vérification côté Supabase du transfert/clôture des projets.
6. Redirection `/` et deep links après connexion/déconnexion (garde `Stack.Protected`).

### ⚠️ Points ouverts / limites
- **Rien n'a été exécuté sur appareil ni contre le projet cloud** : tout est validé par typage, lint, bundle et tests SQL (PGlite). Les migrations doivent d'abord être appliquées à `balise-dev` (+ `seed.sql`) ; l'app lit `mobile/.env.local` (modèle `.env.example`).
- **Recherche catalogue** : filtre `ILIKE` sur le nom seulement (pas la marque), 30 résultats max, sans pagination. Les index trigramme existent pour monter en gamme plus tard.
- **Sensibilité au froid** : valeur positive = « frileux » est une convention posée à l'écran Profil ; le sens exact sera à confirmer quand le moteur météo (Mission 4) l'utilisera.
- Fiches refusées/fusionnées : le badge « refusée » s'affiche, mais aucun parcours de correction n'existe encore.
- Pas de photos, pas de pagination du casier, pas de mode hors-ligne (V2), pas de tests automatisés côté mobile (seules les migrations sont testées).
- Préférences non exposées : `unit_system` et `locale` (rien ne les consomme encore).
- `package.json` : 3 vulnérabilités « moderate » npm transitives (Expo), inchangées.

### ⏭️ Prochaine étape prévue
Passe Design dédiée (demandée par le PO), puis **Mission 4 : Projets** (création, participants, checklist, météo Open-Meteo via Edge Function, sac commun et répartition fractionnée).

---

## Itération 2 — 2026-11-24 — Mission 2 : Front-end, Design System, Authentification, tests SQL

### ✅ Accompli

**Arbitrages PO intégrés**
- **Suppression de compte d'un organisateur** → [`20261112230000_po_arbitrations_and_auth.sql`](../supabase/migrations/20261112230000_po_arbitrations_and_auth.sql) : plus de suppression en cascade. Le projet passe au participant *accepté* le plus ancien (`joined_at`) ; s'il n'y en a pas, il est clos (`cancelled` si à venir, `completed` si terminé) et les invitations en attente sont supprimées.
- RPC `delete_my_account()` (suppression en libre-service, exigée par les stores) et `is_username_available()` (vérification du pseudo à l'inscription).
- Hors-ligne repoussé en V2 ; Open-Meteo gratuit confirmé pour le MVP.

**Base de données testée (point demandé : « tester la migration localement »)**
- Docker et Supabase CLI sont absents du poste. Alternative mise en place : **PGlite** (PostgreSQL embarqué) avec une couche de compatibilité Supabase (rôles, `auth.uid()`, publication Realtime) → [`supabase/tests/`](../supabase/tests/).
- **67 tests SQL, tous au vert** (`npm test` dans `supabase/tests`) : inscription, amitiés, catalogue et modération, projets, répartition du sac commun, vues de charge, suppression de compte et transfert de propriété, droits RLS.
- **Failles trouvées par les tests et corrigées dans la migration initiale** :
  1. Un membre pouvait réécrire `joined_at` / `invited_by` → faussait l'héritier d'un projet. Écriture limitée aux colonnes `role`, `status`, `max_carry_weight_g`.
  2. Un organisateur pouvait s'approprier un projet via `owner_id` (ou modifier `weather_last_fetched_at`). Écriture projet limitée aux colonnes métier.
  3. Les fonctions d'aide RLS (`are_friends`, `is_moderator`…) étaient appelables par un visiteur non connecté, ce qui permettait de sonder le graphe d'amis. Droits retirés à `anon`.
  4. `project_items.added_by` (qui conditionne le droit de suppression) était modifiable → rendu immuable.
- Quelques tests écrits trop optimistes ont été rectifiés (la RLS filtre silencieusement les lignes d'autrui au lieu de lever une erreur).

**Types TypeScript**
- [`mobile/src/types/database.ts`](../mobile/src/types/database.ts) généré (16 relations, 10 fonctions, 18 enums) au format `supabase gen types`, via `npm run gen:types`. À remplacer par la commande officielle dès que Docker sera disponible.

**Application mobile (`mobile/`)**
- Projet **Expo SDK 58** + TypeScript strict + **Expo Router** (routes dans `src/app/`, alias `@/`) + **NativeWind 4** (Tailwind 3).
- **Design System** : palette unique [`src/theme/palette.js`](../mobile/src/theme/palette.js) — *Vert Forêt* (identité), *Orange Sécurité* (actions, focus), neutres « nuit » teintés de vert, rôles sémantiques (`background`, `surface`, `primary`…). Dark mode natif (`userInterfaceStyle: dark`, splash sombre). Composants : `Button` (retour haptique, état chargement), `TextField` (focus orange, erreurs, œil mot de passe), `Screen` (zones sûres, clavier), `Logo`. Cibles tactiles ≥ 44 pt, texte sombre sur orange pour le contraste en plein soleil.
- **Onboarding** : 3 slides « Poids / Météo / Sac commun », pagination, bouton « Passer », mémorisé sur l'appareil.
- **Authentification** : connexion et inscription (pseudo avec vérification de disponibilité en direct, nom affiché, e-mail, mot de passe + confirmation), validation côté client alignée sur la base, messages d'erreur traduits en français, écran « vérifiez votre boîte mail » si la confirmation d'e-mail est active. Session persistée (AsyncStorage).
- **Garde de navigation** (`Stack.Protected`) : onboarding → auth → app, inaccessible autrement (deep links compris).
- Écran d'accueil provisoire avec déconnexion.

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Transfert de propriété | Trigger `BEFORE DELETE` sur `profiles` (couvre aussi la suppression via la console Supabase) ; contournement des garde-fous par variable de transaction interne |
| Tests base | PGlite + shim Supabase, rejouables sans Docker ; à doubler de pgTAP sur la vraie stack plus tard |
| Droits | Privilèges **par colonne** en complément de la RLS pour les champs sensibles |
| Styles | NativeWind v4 stable (Tailwind 3), v5 encore en RC |
| Icônes | `lucide-react-native` |
| Configuration | Clés Supabase via `EXPO_PUBLIC_*` dans `mobile/.env.local` (modèle : `.env.example`) |

### ⚠️ Points ouverts / risques
- **Non testé sur appareil ni émulateur** (aucun environnement Android/iOS ici) : le bundle compile et le typecheck passe, mais le rendu visuel reste à valider par vos soins avec `npx expo start`.
- **Pas de projet Supabase connecté** : pour tester l'inscription de bout en bout, il faut soit un projet Supabase cloud (appliquer les 2 migrations + `seed.sql`, renseigner `.env.local`), soit Docker pour `supabase start`. À trancher.
- Confirmation d'e-mail : le comportement dépend du réglage du projet Supabase (activée par défaut en cloud).
- Mot de passe oublié, connexion Apple/Google : hors périmètre de cette itération.
- `package.json` signale 3 vulnérabilités « moderate » npm dans les dépendances transitives d'Expo, à surveiller.

### ⏭️ Prochaine étape prévue (Mission 3)
1. Valider le rendu sur appareil et choisir l'environnement Supabase (cloud ou Docker).
2. Navigation principale par onglets (Casier / Projets / Amis / Profil) et écran de profil.
3. **Casier** : scan de code-barres (`expo-camera`) → recherche dans le catalogue → ajout avec poids et note ; soumission d'une fiche manquante pour modération.

---

## Itération 1 — 2026-11-12 — Mission 1 : Architecture backend & modélisation

### ✅ Accompli
- Choix argumenté de la stack technique ([architecture.md §1–2](architecture.md)).
- Conception complète du modèle de données : **14 tables, 2 vues, 18 types énumérés**, couvrant les 6 domaines demandés :
  - Utilisateurs : `profiles`, `user_preferences`
  - Amis : `friendships` (demandes, acceptation, refus, blocage)
  - Inventaire global : `categories`, `brands`, `gear_catalog` (modération + fusion de doublons), `gear_catalog_reports`
  - Inventaire personnel : `user_gear` (casier + ratings multi-critères)
  - Projets & météo : `projects`, `project_weather_forecasts`, `weather_gear_rules`
  - Participants & sac commun : `project_members`, `project_items`, `project_item_assignments`
- Migration SQL Supabase complète : contraintes, index, triggers métier, politiques RLS, publication Realtime → [`supabase/migrations/20261112220000_initial_schema.sql`](../supabase/migrations/20261112220000_initial_schema.sql).
- Données de référence : 29 catégories de matériel et 11 règles « météo → matériel » → [`supabase/seed.sql`](../supabase/seed.sql).
- Diagramme entité-relation et matrice des droits → [`docs/architecture.md`](architecture.md).

### 🧭 Choix techniques actés
| Sujet | Décision |
|---|---|
| Mobile | React Native + Expo + TypeScript, Expo Router, TanStack Query, NativeWind |
| Backend | Supabase (PostgreSQL relationnel, Auth, Realtime, Storage, Edge Functions) |
| Scan | `expo-camera` (EAN-8/13, UPC) → recherche par `gear_catalog.barcode` |
| Météo | Open-Meteo appelé par une Edge Function, cache en base, recommandations par règles SQL |
| Sécurité | RLS sur toutes les tables, aucun accès anonyme, rôle modérateur non modifiable par l'utilisateur |
| Intégrité | FK composites (un porteur est forcément membre du projet), répartition plafonnée par trigger |
| Historique | Nom et poids copiés dans `project_items` (une rando passée reste exacte) |
| Amitiés | 1 ligne par paire, machine à états contrôlée par trigger |

### ⚠️ Points ouverts (résolus en itération 2)
- Migration non exécutée faute de Docker → testée via PGlite (itération 2).
- Suppression de compte d'un organisateur → arbitrage PO : transfert au plus ancien participant, sinon clôture.
- Mode hors-ligne → reporté en V2. Open-Meteo gratuit → validé pour le MVP.

### ⏭️ Prochaine étape prévue (réalisée en itération 2)
Initialisation Expo, design system, onboarding, authentification, tests de migration, types TypeScript.
