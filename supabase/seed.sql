-- =============================================================================
-- BALISE — Données de référence (catégories + règles météo → matériel)
-- Chargé automatiquement par `supabase db reset`.
-- =============================================================================

-- Catégories racines
insert into public.categories (slug, name, icon, sort_order, is_shared_by_default) values
    ('shelter',     'Abri & couchage', 'tent',          10, false),
    ('clothing',    'Vêtements',       'shirt',         20, false),
    ('kitchen',     'Cuisine & eau',   'flame',         30, false),
    ('navigation',  'Navigation',      'compass',       40, false),
    ('safety',      'Sécurité & soin', 'first-aid',     50, false),
    ('bags',        'Sacs & portage',  'backpack',      60, false),
    ('food',        'Nourriture',      'utensils',      70, true),
    ('misc',        'Divers',          'box',           80, false);

-- Sous-catégories
insert into public.categories (slug, name, parent_id, icon, sort_order, is_shared_by_default)
select v.slug, v.name, c.id, v.icon, v.sort_order, v.shared
from (values
    ('tent',            'Tente',                    'shelter',    'tent',        11, true),
    ('sleeping-bag',    'Sac de couchage',          'shelter',    'bed',         12, false),
    ('sleeping-pad',    'Matelas',                  'shelter',    'layers',      13, false),
    ('rain-jacket',     'Veste imperméable',        'clothing',   'cloud-rain',  21, false),
    ('rain-pants',      'Pantalon imperméable',     'clothing',   'cloud-rain',  22, false),
    ('insulation',      'Doudoune / polaire',       'clothing',   'snowflake',   23, false),
    ('gloves-hat',      'Gants & bonnet',           'clothing',   'hand',        24, false),
    ('sun-hat',         'Casquette / chapeau',      'clothing',   'sun',         25, false),
    ('stove',           'Réchaud',                  'kitchen',    'flame',       31, true),
    ('fuel',            'Combustible',              'kitchen',    'droplet',     32, true),
    ('water-filter',    'Filtre / purification',    'kitchen',    'droplets',    33, true),
    ('cookware',        'Popote',                   'kitchen',    'soup',        34, true),
    ('first-aid-kit',   'Trousse de secours',       'safety',     'first-aid',   51, true),
    ('headlamp',        'Frontale',                 'safety',     'flashlight',  52, false),
    ('sunscreen',       'Crème solaire',            'safety',     'sun',         53, true),
    ('sunglasses',      'Lunettes de soleil',       'safety',     'glasses',     54, false),
    ('microspikes',     'Crampons / microspikes',   'safety',     'mountain',    55, false),
    ('trekking-poles',  'Bâtons',                   'bags',       'move',        61, false),
    ('backpack',        'Sac à dos',                'bags',       'backpack',    62, false),
    ('pack-cover',      'Housse de pluie sac',      'bags',       'umbrella',    63, false),
    ('map-gps',         'Carte / GPS',              'navigation', 'map',         41, true)
) as v(slug, name, parent_slug, icon, sort_order, shared)
join public.categories c on c.slug = v.parent_slug;

-- Règles météo → matériel (moteur de recommandation)
insert into public.weather_gear_rules (name, metric, operator, threshold, category_id, priority, scope_hint, message)
select v.name, v.metric::public.weather_metric, v.op::public.comparison_operator, v.threshold,
       c.id, v.priority::public.rule_priority, v.scope::public.item_scope, v.message
from (values
    ('Pluie probable',     'precip_probability',  'gte', 50,  'rain-jacket',  'required',    'personal', 'Risque de pluie ≥ 50 % : veste imperméable obligatoire.'),
    ('Pluie forte',        'precip_mm',           'gte', 5,   'rain-pants',   'recommended', 'personal', 'Plus de 5 mm attendus : pensez au pantalon imperméable.'),
    ('Pluie forte (sac)',  'precip_mm',           'gte', 5,   'pack-cover',   'recommended', 'personal', 'Protégez votre sac avec une housse de pluie.'),
    ('Froid',              'temp_min_c',          'lte', 5,   'insulation',   'required',    'personal', 'Températures ≤ 5 °C : couche isolante indispensable.'),
    ('Gel',                'apparent_temp_min_c', 'lte', 0,   'gloves-hat',   'required',    'personal', 'Ressenti négatif : gants et bonnet.'),
    ('Neige',              'snowfall_cm',         'gt',  0,   'microspikes',  'recommended', 'personal', 'Chutes de neige prévues : microspikes conseillés.'),
    ('Vent fort',          'gust_kmh',            'gte', 60,  'rain-jacket',  'recommended', 'personal', 'Rafales ≥ 60 km/h : coupe-vent nécessaire.'),
    ('UV élevé',           'uv_index',            'gte', 6,   'sunscreen',    'required',    'shared',   'Indice UV ≥ 6 : crème solaire pour le groupe.'),
    ('UV élevé (yeux)',    'uv_index',            'gte', 6,   'sunglasses',   'required',    'personal', 'Indice UV ≥ 6 : lunettes de soleil.'),
    ('Chaleur',            'temp_max_c',          'gte', 28,  'sun-hat',      'recommended', 'personal', 'Plus de 28 °C : couvre-chef et eau supplémentaire.'),
    ('Chaleur (eau)',      'temp_max_c',          'gte', 28,  'water-filter', 'recommended', 'shared',   'Forte chaleur : prévoyez de quoi purifier de l''eau.')
) as v(name, metric, op, threshold, cat_slug, priority, scope, message)
join public.categories c on c.slug = v.cat_slug;
