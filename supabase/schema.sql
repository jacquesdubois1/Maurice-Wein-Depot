-- ============================================================================
-- Maurice Wein-Depot – Datenbankschema für Supabase
--
-- Im Supabase-Dashboard unter "SQL Editor" als Ganzes einfügen und ausführen.
-- Die Datei kann gefahrlos mehrfach ausgeführt werden: Bestehende Tabellen und
-- Daten bleiben erhalten, Regeln und Funktionen werden aktualisiert.
--
-- Grundsätze:
--   * Jede Tabelle hat Row Level Security. Jeder sieht nur Zeilen mit seiner
--     user_id.
--   * Nur angemeldete Nutzer (Rolle "authenticated") dürfen lesen und schreiben.
--     Ohne Login (Rolle "anon") ist nichts erreichbar ausser keepalive_ping().
--   * Etikett-Fotos liegen im privaten Bucket "labels", pro Nutzer in einem
--     eigenen Ordner: <user_id>/<dateiname>.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 1. Aufzählungstypen
-- ----------------------------------------------------------------------------

do $$ begin
  create type public.wine_color as enum ('rot', 'weiss', 'rose');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.source_type as enum ('gekauft', 'geschenkt');
exception when duplicate_object then null; end $$;

-- Die sechs RIEDEL-Performance-Gläser.
do $$ begin
  create type public.glass_key as enum (
    'cabernet_merlot', 'pinot_noir', 'syrah_shiraz',
    'sauvignon_blanc', 'riesling', 'chardonnay'
  );
exception when duplicate_object then null; end $$;

-- Woher die Glas-Empfehlung stammt.
do $$ begin
  create type public.glass_source as enum (
    'riedel_liste', 'eigene_regel', 'ki', 'standard', 'manuell'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.info_source as enum ('ki', 'bearbeitet');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.glass_rule_key_type as enum ('appellation', 'region', 'grape');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.glass_rule_source as enum ('manuell', 'ki');
exception when duplicate_object then null; end $$;


-- ----------------------------------------------------------------------------
-- 2. Hilfsfunktion: updated_at automatisch setzen
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ----------------------------------------------------------------------------
-- 3. Tabellen
-- ----------------------------------------------------------------------------

-- Lagerorte (z. B. "Uetikon", "Bern").
create table if not exists public.locations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 60),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  constraint locations_id_user_key unique (id, user_id)
);

-- Pro Nutzer jeder Name nur einmal (Gross-/Kleinschreibung egal).
create unique index if not exists locations_user_name_key
  on public.locations (user_id, lower(btrim(name)));


-- Weine: Stammdaten, ein Eintrag pro Wein und Jahrgang.
create table if not exists public.wines (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,

  producer           text,                                   -- Weingut
  name               text not null check (length(btrim(name)) > 0),  -- Weinname / Cuvée
  vintage            integer check (vintage between 1800 and 2200),  -- Jahrgang
  country            text,
  region             text,
  appellation        text,
  grapes             text[] not null default '{}',           -- Rebsorten, Hauptsorte zuerst

  color              public.wine_color not null,             -- nur die Farbe
  sparkling          boolean not null default false,         -- Schaumwein
  sweet              boolean not null default false,         -- Süsswein
  oaked              boolean,                                -- im Eichenfass ausgebaut (leer = unbekannt)

  source_type        public.source_type not null default 'gekauft',
  purchased_at       text,                                   -- wo gekauft
  purchase_price     numeric(10, 2) check (purchase_price >= 0),  -- CHF pro Flasche
  gift_from          text,                                   -- von wem geschenkt

  rating             smallint check (rating between 1 and 5),     -- Sterne
  notes              text,
  label_photo_path   text,                                   -- Pfad im Bucket "labels"

  glass              public.glass_key not null,
  glass_match        text,                                   -- Eintrag oder Regel, über die das Glas gefunden wurde
  glass_reason       text,                                   -- Begründung der KI (nur bei glass_source = 'ki')
  glass_source       public.glass_source not null,

  info_description   text,                                   -- KI-Einschätzung: 2–3 Sätze
  info_serving_temp  text,                                   -- z. B. "16–18 °C"
  info_decant        text,                                   -- z. B. "1 Stunde dekantieren"
  info_food          text[] not null default '{}',           -- 3–5 passende Gerichte
  info_drink_from    integer check (info_drink_from between 1800 and 2300),
  info_drink_until   integer check (info_drink_until between 1800 and 2300),
  info_source        public.info_source,

  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint wines_id_user_key unique (id, user_id),
  constraint wines_drink_window_order check (
    info_drink_from is null or info_drink_until is null or info_drink_from <= info_drink_until
  )
);

-- Geschmacksprofil der KI: Säure, Süsse, Tannin, Körper, je 1 bis 5 (0 = unbekannt).
alter table public.wines
  add column if not exists info_taste smallint[] check (cardinality(info_taste) = 4);

create index if not exists wines_user_idx on public.wines (user_id);

drop trigger if exists wines_set_updated_at on public.wines;
create trigger wines_set_updated_at
  before update on public.wines
  for each row execute function public.set_updated_at();


-- Bestand pro Lagerort. Derselbe Wein kann an mehreren Orten liegen.
-- Gesamtbestand = Summe. Bei Summe 0 gilt der Wein als ausgetrunken, bleibt
-- aber gespeichert.
create table if not exists public.stock (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  wine_id          uuid not null,
  location_id      uuid not null,
  bottle_count     integer not null default 0 check (bottle_count >= 0),
  location_detail  text,                                     -- Freitext, z. B. "Keller, Regal 2"
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  constraint stock_wine_location_key unique (wine_id, location_id),

  -- Wein und Lagerort müssen demselben Nutzer gehören wie die Bestandszeile.
  constraint stock_wine_fkey
    foreign key (wine_id, user_id) references public.wines (id, user_id) on delete cascade,
  -- Bewusst ohne "on delete cascade": Ein Lagerort, an dem noch Bestandszeilen
  -- hängen, lässt sich nicht löschen. Wird ein ganzes Konto gelöscht, räumt
  -- die user_id-Verknüpfung alle Zeilen gemeinsam ab.
  constraint stock_location_fkey
    foreign key (location_id, user_id) references public.locations (id, user_id)
);

create index if not exists stock_user_idx on public.stock (user_id);
create index if not exists stock_location_idx on public.stock (location_id);

drop trigger if exists stock_set_updated_at on public.stock;
create trigger stock_set_updated_at
  before update on public.stock
  for each row execute function public.set_updated_at();


-- Merkliste: Weine, die unterwegs entdeckt wurden. Ausser dem Namen ist alles
-- optional, deshalb dürfen hier auch Farbe und Glas leer sein.
create table if not exists public.wishlist (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,

  producer           text,
  name               text not null check (length(btrim(name)) > 0),
  vintage            integer check (vintage between 1800 and 2200),
  country            text,
  region             text,
  appellation        text,
  grapes             text[] not null default '{}',

  color              public.wine_color,
  sparkling          boolean not null default false,
  sweet              boolean not null default false,
  oaked              boolean,

  glass              public.glass_key,
  glass_match        text,
  glass_reason       text,
  glass_source       public.glass_source,

  info_description   text,
  info_serving_temp  text,
  info_decant        text,
  info_food          text[] not null default '{}',
  info_drink_from    integer check (info_drink_from between 1800 and 2300),
  info_drink_until   integer check (info_drink_until between 1800 and 2300),
  info_source        public.info_source,

  seen_at            text,                                   -- wo entdeckt
  seen_on            date not null default current_date,     -- wann entdeckt
  price_seen         numeric(10, 2) check (price_seen >= 0), -- CHF
  rating             smallint check (rating between 1 and 5),
  notes              text,
  buy_url            text,                                   -- eigener Shop-Link
  label_photo_path   text,

  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),

  constraint wishlist_glass_complete check ((glass is null) = (glass_source is null)),
  constraint wishlist_drink_window_order check (
    info_drink_from is null or info_drink_until is null or info_drink_from <= info_drink_until
  )
);

-- Abgehakt, also gekauft, aber noch nicht im Keller (leer = noch kaufen).
alter table public.wishlist
  add column if not exists bought_at timestamptz;

alter table public.wishlist
  add column if not exists info_taste smallint[] check (cardinality(info_taste) = 4);

create index if not exists wishlist_user_idx on public.wishlist (user_id);

drop trigger if exists wishlist_set_updated_at on public.wishlist;
create trigger wishlist_set_updated_at
  before update on public.wishlist
  for each row execute function public.set_updated_at();


-- Gelernte Glas-Zuordnungen: eigene Regeln ("manuell") und gemerkte
-- KI-Antworten ("ki"). Eine Regel gilt für einen Schlüssel (Appellation,
-- Region oder Rebsorte) und – wie bei Riedels Liste – nur für eine Weinfarbe,
-- getrennt nach Still- und Schaumwein und nach trocken und süss. So landet ein
-- weisser Rioja nicht über eine Regel für roten Rioja im falschen Glas, und
-- eine Regel für trockene Petite Arvine gilt nicht für die süsse.
create table if not exists public.glass_rules (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key_type       public.glass_rule_key_type not null,
  key            text not null check (length(key) > 0),      -- normalisiert, z. B. "petite arvine"
  label          text not null check (length(btrim(label)) > 0),  -- Anzeige, z. B. "Petite Arvine"
  color          public.wine_color not null,
  sparkling      boolean not null default false,
  sweet          boolean not null default false,
  glass          public.glass_key not null,
  source         public.glass_rule_source not null,
  matched_entry  text,                                       -- bei KI: ähnlichster Eintrag der Riedel-Liste
  reason         text,                                       -- bei KI: kurze Begründung
  created_at     timestamptz not null default now(),

  constraint glass_rules_key unique (user_id, key_type, key, color, sparkling, sweet)
);

-- Nachtrag für Datenbanken, die vor der Spalte "sweet" angelegt wurden.
alter table public.glass_rules
  add column if not exists sweet boolean not null default false;
alter table public.glass_rules drop constraint if exists glass_rules_key;
alter table public.glass_rules
  add constraint glass_rules_key unique (user_id, key_type, key, color, sparkling, sweet);


-- Zähler für das Tageslimit der KI-Aufrufe. Wird nur über die Funktion
-- use_ai_call() hochgezählt, nie direkt aus der App.
create table if not exists public.ai_usage (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day         date not null,
  call_count  integer not null default 0 check (call_count >= 0),
  primary key (user_id, day)
);


-- Eine einzige Zeile für den täglichen Keep-alive-Aufruf, damit Supabase das
-- Gratis-Projekt nicht wegen Inaktivität pausiert.
create table if not exists public.keepalive (
  id          smallint primary key default 1 check (id = 1),
  pinged_at   timestamptz not null default now(),
  ping_count  bigint not null default 0
);

insert into public.keepalive (id) values (1) on conflict (id) do nothing;


-- ----------------------------------------------------------------------------
-- 4. Zugriffsrechte und Row Level Security
-- ----------------------------------------------------------------------------

alter table public.locations   enable row level security;
alter table public.wines       enable row level security;
alter table public.stock       enable row level security;
alter table public.wishlist    enable row level security;
alter table public.glass_rules enable row level security;
alter table public.ai_usage    enable row level security;
alter table public.keepalive   enable row level security;

-- Supabase gibt neue Tabellen standardmässig für alle API-Rollen frei.
-- Hier wird das auf das Nötige zurückgenommen.
revoke all on table
  public.locations, public.wines, public.stock, public.wishlist,
  public.glass_rules, public.ai_usage, public.keepalive
from public, anon, authenticated;

grant select, insert, update, delete on table
  public.locations, public.wines, public.stock, public.wishlist, public.glass_rules
to authenticated;

grant select on table public.ai_usage to authenticated;
-- keepalive: kein direkter Zugriff, nur über keepalive_ping().

drop policy if exists "Nur eigene Zeilen" on public.locations;
create policy "Nur eigene Zeilen" on public.locations
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Nur eigene Zeilen" on public.wines;
create policy "Nur eigene Zeilen" on public.wines
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Nur eigene Zeilen" on public.stock;
create policy "Nur eigene Zeilen" on public.stock
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Nur eigene Zeilen" on public.wishlist;
create policy "Nur eigene Zeilen" on public.wishlist
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Nur eigene Zeilen" on public.glass_rules;
create policy "Nur eigene Zeilen" on public.glass_rules
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Nur eigene Zeilen lesen" on public.ai_usage;
create policy "Nur eigene Zeilen lesen" on public.ai_usage
  for select to authenticated
  using ((select auth.uid()) = user_id);


-- ----------------------------------------------------------------------------
-- 5. Funktionen
-- ----------------------------------------------------------------------------

-- Legt beim ersten Login die Standard-Lagerorte an und gibt alle Lagerorte
-- des angemeldeten Nutzers zurück. Hat der Nutzer schon Lagerorte, passiert
-- nichts. Läuft mit den Rechten des Aufrufers, RLS gilt also auch hier.
create or replace function public.ensure_default_locations()
returns setof public.locations
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;

  if not exists (select 1 from public.locations l where l.user_id = current_user_id) then
    insert into public.locations (user_id, name, sort_order)
    values
      (current_user_id, 'Uetikon', 1),
      (current_user_id, 'Bern', 2)
    on conflict do nothing;
  end if;

  return query
    select l.*
    from public.locations l
    where l.user_id = current_user_id
    order by l.sort_order, l.name;
end;
$$;

revoke all on function public.ensure_default_locations() from public, anon;
grant execute on function public.ensure_default_locations() to authenticated;


-- Legt einen Wein samt Bestand an – alles oder nichts. So entsteht nie ein Wein
-- ohne Bestandszeilen, wenn unterwegs etwas schiefgeht.
--   p_wine:  Felder des Weins, benannt wie die Spalten von "wines"
--   p_stock: [{ "location_id": …, "bottle_count": …, "location_detail": … }, …]
-- id und user_id lassen sich nicht mitgeben: Der Wein gehört immer dem Aufrufer.
-- Läuft mit den Rechten des Aufrufers, RLS gilt also auch hier.
create or replace function public.create_wine(p_wine jsonb, p_stock jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  w public.wines;
  new_id uuid;
begin
  if current_user_id is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;

  w := jsonb_populate_record(null::public.wines, coalesce(p_wine, '{}'::jsonb));

  insert into public.wines (
    user_id, producer, name, vintage, country, region, appellation, grapes,
    color, sparkling, sweet, oaked,
    source_type, purchased_at, purchase_price, gift_from,
    rating, notes, label_photo_path,
    glass, glass_match, glass_reason, glass_source,
    info_description, info_serving_temp, info_decant, info_food,
    info_drink_from, info_drink_until, info_source, info_taste
  ) values (
    current_user_id, w.producer, w.name, w.vintage, w.country, w.region, w.appellation,
    coalesce(w.grapes, '{}'),
    w.color, coalesce(w.sparkling, false), coalesce(w.sweet, false), w.oaked,
    coalesce(w.source_type, 'gekauft'), w.purchased_at, w.purchase_price, w.gift_from,
    w.rating, w.notes, w.label_photo_path,
    w.glass, w.glass_match, w.glass_reason, w.glass_source,
    w.info_description, w.info_serving_temp, w.info_decant, coalesce(w.info_food, '{}'),
    w.info_drink_from, w.info_drink_until, w.info_source, w.info_taste
  )
  returning id into new_id;

  insert into public.stock (user_id, wine_id, location_id, bottle_count, location_detail)
  select current_user_id, new_id, s.location_id, coalesce(s.bottle_count, 0),
         nullif(btrim(s.location_detail), '')
  from jsonb_to_recordset(coalesce(p_stock, '[]'::jsonb))
    as s(location_id uuid, bottle_count integer, location_detail text);

  return new_id;
end;
$$;

revoke all on function public.create_wine(jsonb, jsonb) from public, anon;
grant execute on function public.create_wine(jsonb, jsonb) to authenticated;


-- Ändert die Angaben eines Weins und seinen Bestand in einem Schritt.
-- Foto und Wein-Info ändern sich nur, wenn sie mitgeschickt werden: das Foto mit
-- dem Schlüssel "label_photo_path", die Wein-Info mit "info_source" (dann alle
-- sechs Angaben zusammen). Fehlen die Schlüssel, bleiben sie, wie sie sind – so
-- überschreibt ein lange offenes Formular keine Wein-Info, die inzwischen auf
-- dem anderen Gerät erzeugt wurde. Aus demselben Grund heisst in p_stock
-- "bottle_count": null «Anzahl nicht anfassen» (nur der Vermerk, wo die
-- Flaschen liegen, wird gesetzt). Gibt false zurück, wenn es den Wein nicht
-- (mehr) gibt.
create or replace function public.update_wine(p_wine_id uuid, p_wine jsonb, p_stock jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  w public.wines;
  item record;
  with_photo boolean := coalesce(p_wine, '{}'::jsonb) ? 'label_photo_path';
  with_info boolean := coalesce(p_wine, '{}'::jsonb) ? 'info_source';
begin
  if current_user_id is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;

  w := jsonb_populate_record(null::public.wines, coalesce(p_wine, '{}'::jsonb));

  update public.wines set
    producer = w.producer,
    name = w.name,
    vintage = w.vintage,
    country = w.country,
    region = w.region,
    appellation = w.appellation,
    grapes = coalesce(w.grapes, '{}'),
    color = w.color,
    sparkling = coalesce(w.sparkling, false),
    sweet = coalesce(w.sweet, false),
    oaked = w.oaked,
    source_type = coalesce(w.source_type, 'gekauft'),
    purchased_at = w.purchased_at,
    purchase_price = w.purchase_price,
    gift_from = w.gift_from,
    rating = w.rating,
    notes = w.notes,
    glass = w.glass,
    glass_match = w.glass_match,
    glass_reason = w.glass_reason,
    glass_source = w.glass_source,
    label_photo_path = case when with_photo then w.label_photo_path else label_photo_path end,
    info_description = case when with_info then w.info_description else info_description end,
    info_serving_temp = case when with_info then w.info_serving_temp else info_serving_temp end,
    info_decant = case when with_info then w.info_decant else info_decant end,
    info_food = case when with_info then coalesce(w.info_food, '{}') else info_food end,
    info_drink_from = case when with_info then w.info_drink_from else info_drink_from end,
    info_drink_until = case when with_info then w.info_drink_until else info_drink_until end,
    info_taste = case when with_info then w.info_taste else info_taste end,
    info_source = case when with_info then w.info_source else info_source end
  where id = p_wine_id and user_id = current_user_id;

  if not found then
    return false;
  end if;

  for item in
    select s.location_id, s.bottle_count, nullif(btrim(s.location_detail), '') as location_detail
    from jsonb_to_recordset(coalesce(p_stock, '[]'::jsonb))
      as s(location_id uuid, bottle_count integer, location_detail text)
  loop
    update public.stock set
      bottle_count = coalesce(item.bottle_count, bottle_count),
      location_detail = item.location_detail
    where wine_id = p_wine_id and location_id = item.location_id and user_id = current_user_id;

    if not found then
      insert into public.stock (user_id, wine_id, location_id, bottle_count, location_detail)
      values (current_user_id, p_wine_id, item.location_id, coalesce(item.bottle_count, 0), item.location_detail);
    end if;
  end loop;

  return true;
end;
$$;

revoke all on function public.update_wine(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.update_wine(uuid, jsonb, jsonb) to authenticated;


-- Bestand an einem Ort um p_delta Flaschen ändern (− beim Entnehmen, + beim
-- Dazulegen oder beim «Rückgängig»). Gezählt wird in der Datenbank, nicht in der
-- App: Tippen Vater und Sohn gleichzeitig, geht keine Buchung verloren.
-- Gibt die neue Anzahl zurück – oder null, wenn dort nicht (mehr) genug
-- Flaschen liegen. Dann ändert sich nichts.
create or replace function public.adjust_stock(p_wine_id uuid, p_location_id uuid, p_delta integer)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  new_count integer;
begin
  if current_user_id is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 9999 then
    raise exception 'Ungültige Anzahl' using errcode = '22023';
  end if;

  update public.stock
  set bottle_count = bottle_count + p_delta
  where wine_id = p_wine_id
    and location_id = p_location_id
    and user_id = current_user_id
    and bottle_count + p_delta >= 0
  returning bottle_count into new_count;

  if found then
    return new_count;
  end if;
  if p_delta < 0 then
    return null;
  end if;

  -- An diesem Ort lag der Wein noch nie: Bestandszeile anlegen.
  insert into public.stock as s (user_id, wine_id, location_id, bottle_count)
  values (current_user_id, p_wine_id, p_location_id, p_delta)
  on conflict (wine_id, location_id)
    do update set bottle_count = s.bottle_count + excluded.bottle_count
  returning s.bottle_count into new_count;

  return new_count;
end;
$$;

revoke all on function public.adjust_stock(uuid, uuid, integer) from public, anon;
grant execute on function public.adjust_stock(uuid, uuid, integer) to authenticated;


-- Flaschen eines Weins von einem Lagerort an einen anderen verschieben – beides
-- zusammen oder gar nicht. Gibt false zurück, wenn am Ausgangsort nicht (mehr)
-- genug Flaschen liegen.
create or replace function public.move_stock(p_wine_id uuid, p_from uuid, p_to uuid, p_count integer)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;
  if p_from is null or p_to is null or p_from = p_to
     or p_count is null or p_count < 1 or p_count > 9999 then
    raise exception 'Ungültige Angabe' using errcode = '22023';
  end if;

  update public.stock
  set bottle_count = bottle_count - p_count
  where wine_id = p_wine_id
    and location_id = p_from
    and user_id = current_user_id
    and bottle_count >= p_count;

  if not found then
    return false;
  end if;

  insert into public.stock as s (user_id, wine_id, location_id, bottle_count)
  values (current_user_id, p_wine_id, p_to, p_count)
  on conflict (wine_id, location_id)
    do update set bottle_count = s.bottle_count + excluded.bottle_count;

  return true;
end;
$$;

revoke all on function public.move_stock(uuid, uuid, uuid, integer) from public, anon;
grant execute on function public.move_stock(uuid, uuid, uuid, integer) to authenticated;


-- Legt Flaschen zu einem Wein dazu, den es schon gibt – an mehreren Orten in
-- einem Schritt. Gebraucht, wenn beim Erfassen auffällt: «Diesen Wein hast du
-- schon. Bestand erhöhen?» Ein Vermerk, wo die Flaschen liegen, wird nur
-- gesetzt, wenn einer mitkommt. Gibt false zurück, wenn es den Wein nicht
-- (mehr) gibt.
--   p_stock: [{ "location_id": …, "bottle_count": …, "location_detail": … }, …]
create or replace function public.add_bottles(p_wine_id uuid, p_stock jsonb)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_stock, '[]'::jsonb))
      as i(location_id uuid, bottle_count integer)
    where i.location_id is null or i.bottle_count is null
       or i.bottle_count < 0 or i.bottle_count > 9999
  ) then
    raise exception 'Ungültige Anzahl' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.wines w where w.id = p_wine_id and w.user_id = current_user_id
  ) then
    return false;
  end if;

  insert into public.stock as s (user_id, wine_id, location_id, bottle_count, location_detail)
  select current_user_id, p_wine_id, i.location_id, i.bottle_count,
         nullif(btrim(i.location_detail), '')
  from jsonb_to_recordset(coalesce(p_stock, '[]'::jsonb))
    as i(location_id uuid, bottle_count integer, location_detail text)
  where i.bottle_count > 0
  on conflict (wine_id, location_id) do update
    set bottle_count = s.bottle_count + excluded.bottle_count,
        location_detail = coalesce(excluded.location_detail, s.location_detail);

  return true;
end;
$$;

revoke all on function public.add_bottles(uuid, jsonb) from public, anon;
grant execute on function public.add_bottles(uuid, jsonb) to authenticated;


-- Tageslimit für KI-Aufrufe (Etikett lesen, Wein-Info, Glas): höchstens 40 pro
-- Tag. Zählt einen Aufruf und gibt zurück, der wievielte es heute ist – oder
-- null, wenn das Limit erreicht ist; dann wird nichts gezählt. Die App ruft die
-- Funktion vor jeder Abfrage auf dem Server auf. Die Zahl 40 steht bewusst hier
-- und nicht in der App: So kann sie niemand von aussen ändern.
--
-- Gezählt wird über alle Konten zusammen. Vorgesehen ist genau ein Konto (die
-- Registrierung ist ausgeschaltet); sollte sie versehentlich offen sein,
-- bekommt trotzdem nicht jedes neue Konto ein eigenes Kontingent.
-- Der Tag wechselt um Mitternacht Schweizer Zeit.
-- Läuft mit den Rechten des Eigentümers, weil das Konto den Zähler nur lesen
-- darf. Geändert wird einzig die eigene Zeile des heutigen Tages.
create or replace function public.use_ai_call()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  today date := (now() at time zone 'Europe/Zurich')::date;
  daily_limit constant integer := 40;
  used integer;
begin
  if current_user_id is null then
    raise exception 'Nicht angemeldet' using errcode = '28000';
  end if;

  -- Einer nach dem anderen: Zwei gleichzeitige Aufrufe bekommen nicht beide
  -- den letzten freien Platz.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('maurice-wein-depot.ai_usage'));

  select coalesce(sum(u.call_count), 0)::integer into used
  from public.ai_usage u
  where u.day = today;

  if used >= daily_limit then
    return null;
  end if;

  insert into public.ai_usage as u (user_id, day, call_count)
  values (current_user_id, today, 1)
  on conflict (user_id, day) do update set call_count = u.call_count + 1;

  return used + 1;
end;
$$;

revoke all on function public.use_ai_call() from public, anon;
grant execute on function public.use_ai_call() to authenticated;


-- Keep-alive: kleine Schreib-Abfrage für den täglichen Cron-Job. Darf ohne
-- Login aufgerufen werden (die Route /api/keepalive prüft das CRON_SECRET) und
-- kann nichts ausser diese eine Zeile aktualisieren.
create or replace function public.keepalive_ping()
returns timestamptz
language sql
security definer
set search_path = ''
as $$
  update public.keepalive
  set pinged_at = now(), ping_count = ping_count + 1
  where id = 1
  returning pinged_at;
$$;

revoke all on function public.keepalive_ping() from public;
grant execute on function public.keepalive_ping() to anon, authenticated;

-- Wird nur als Trigger gebraucht, nicht über die API.
revoke all on function public.set_updated_at() from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- 6. Storage: privater Bucket für Etikett-Fotos
-- ----------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'labels', 'labels', false,
  15728640,  -- 15 MB: reicht auch für ein unverkleinertes Handy-Foto
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- Jeder Nutzer darf nur Dateien in seinem eigenen Ordner <user_id>/… sehen und
-- ändern. Angezeigt werden die Fotos über signierte URLs.
drop policy if exists "labels: eigene Fotos lesen" on storage.objects;
create policy "labels: eigene Fotos lesen" on storage.objects
  for select to authenticated
  using (bucket_id = 'labels' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "labels: eigene Fotos hochladen" on storage.objects;
create policy "labels: eigene Fotos hochladen" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'labels' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "labels: eigene Fotos ersetzen" on storage.objects;
create policy "labels: eigene Fotos ersetzen" on storage.objects
  for update to authenticated
  using (bucket_id = 'labels' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'labels' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "labels: eigene Fotos löschen" on storage.objects;
create policy "labels: eigene Fotos löschen" on storage.objects
  for delete to authenticated
  using (bucket_id = 'labels' and (storage.foldername(name))[1] = (select auth.uid())::text);
