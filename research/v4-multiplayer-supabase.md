# v4 – Multiplayer, Lobbys, Accounts und Admin-Maps mit Supabase

Recherche-Stand: 16.12.2026. Gilt für Circuit Rush: three.js + Rapier, fester 60-Hz-Tick (`Time.advance` → `Game.tick`), statisches Hosting auf GitHub Pages, kein eigener Server.
Alle Zahlen stammen aus der aktuellen Supabase-Doku (Quellen am Ende). Wo die Doku widersprüchlich oder unklar ist, steht das dabei.

---

## 0. Kurzfassung der Entscheidungen

| Thema | Entscheidung |
|---|---|
| Transport | Supabase Realtime **Broadcast** für Fahrzeugzustände und Rennereignisse, **Presence** nur für die Lobby (wer ist da, bereit, Auto/Farbe). **Postgres Changes nicht** für Spielzustand. |
| Topologie | Mesh: jeder Client sendet sein eigenes Auto mit **10 Hz**. Der Host sendet zusätzlich die Bots (in einer gepackten Nachricht) und den Rennstand (2 Hz + Ereignisse). |
| Autorität | Eigenes Auto: Client-autoritativ. Rennstand (Runden, Positionen, Zieleinlauf), Bots, Start-Zeitpunkt: Host-autoritativ, mit Plausibilitätsprüfung. |
| Echtheit der Absender | Pro Spieler ein eigener privater Kanal `lobby:<id>:p:<uid>`, in den laut RLS **nur dieser Spieler** schreiben darf. Damit kann niemand Nachrichten im Namen eines anderen fälschen. |
| Lobbys | Tabellen `lobbies` + `lobby_members`; Erstellen/Beitreten/Starten nur über `security definer`-RPCs; 6-stelliger Code; Start über Server-Zeitstempel `start_at`. |
| Auth | `signInAnonymously()` mit Cloudflare-Turnstile-Captcha, optional später E-Mail/OAuth verknüpfen. Anzeigename in `profiles`. |
| Admin / Maps | `profiles.role` ('player' / 'admin'), Tabelle `maps` mit `status`. Nur Admin darf `published` setzen (Trigger). Optional Edge Function `generate-track` mit Claude API, Key als Supabase Secret. |
| Kosten | Free-Plan reicht **zum Testen**, nicht für den Dauerbetrieb (siehe 1.3). Für ein „fertiges Produkt" Pro-Plan einplanen. |

---

## 1. Supabase Realtime

### 1.1 Broadcast vs. Presence vs. Postgres Changes

| Feature | Was es ist | Einsatz bei uns |
|---|---|---|
| **Broadcast** | Flüchtige Nachrichten Client→Clients über einen Kanal, ohne Datenbank. Niedrigste Latenz. Optional `self`, `ack`, privat (RLS). Senden auch per REST (`httpSend`) oder aus SQL (`realtime.send`). | Autos (10 Hz), Bots, Rennstand, Countdown, Chat, Kick. |
| **Presence** | Synchronisierter Zustand pro Client (CRDT-artig), Events `sync`/`join`/`leave`. Laut Doku nur für **langsam wechselnden** Zustand; `track()` bei jedem Frame flutet den Kanal. Eigenes, deutlich kleineres Limit. | Lobby-Mitgliederliste: Name, Auto, Farbe, `ready`, Ping. Erkennen, wer die Verbindung verloren hat (Host-Wechsel). |
| **Postgres Changes** | Zeilenänderungen aus Tabellen werden an Abonnenten geschickt. Pro Abonnent RLS-Prüfung → skaliert schlecht, höhere Latenz. | Nicht für Spielzustand. Für die Lobby-Liste reicht Abfragen per RPC (alle 5 s oder Knopf „Aktualisieren"). Wenn nötig: Trigger mit `realtime.broadcast_changes()` statt Postgres Changes. |

### 1.2 Limits (Realtime-Limits-Seite, Stand Dez. 2026)

| Limit | Free | Pro |
|---|---|---|
| Gleichzeitige Verbindungen | 200 | 10 000 (Quotas-Seite: 500 inklusive, darüber bezahlt) |
| Nachrichten pro Sekunde (projektweit) | **100** | 2 500 (Quotas-Seite nennt für Pro mit Spend Cap 500) |
| Channel-Joins pro Sekunde | 100 | 2 500 |
| Kanäle pro Verbindung | 100 | 100 |
| Presence-Keys pro Objekt | 10 | 10 |
| Presence-Nachrichten pro Sekunde | **20** | 1 000 (Quotas-Seite: 50 mit Spend Cap) |
| Broadcast-Payload | 256 KB | 3 000 KB |
| Postgres-Changes-Payload | 1 024 KB | 1 024 KB |
| Nachrichten pro Monat (Kontingent) | **2 Mio.** | 5 Mio. inkl., dann 2,50 $ / Mio. |

Wichtig zur Zählweise (Seite „Manage Realtime Messages usage"): **Eine Broadcast-Nachricht zählt 1× gesendet + 1× pro empfangendem Client.** Beispiel der Doku: 1 Nachricht an 4 Zuhörer = 5 Nachrichten.
Ob das **pro Sekunde**-Limit ebenfalls die Zustellungen zählt, sagt die Doku nicht eindeutig; die Settings-Seite deutet an, dass Fan-out in „Max events per second" eingeht. Bei Überschreitung schliesst der Server den Kanal mit dem Fehlertext `Too many messages per second` (kein Fehlercode, nur Text). Presence hat eigene Fehler: `Too many presence messages per second` (projektweit) und `Client presence rate limit exceeded` (pro Client).
→ Wir planen konservativ mit „Fan-out zählt" und messen nach dem ersten Test im Dashboard unter *Realtime Reports*.

Latenz: Supabase gibt keine feste Zahl; Broadcast läuft über die nächstgelegene Realtime-Region. Erfahrungswert und Benchmarks: typischerweise 30–100 ms Client→Client innerhalb Europas, wenn das Projekt in **eu-central-1 (Frankfurt)** liegt. Darum: Projekt in Frankfurt anlegen.

Heartbeat: Client muss mindestens alle 25 s einen Heartbeat senden (macht supabase-js automatisch). Reconnect-Backoff standardmässig 1 s / 2 s / 5 s / 10 s.

### 1.3 Nachrichtenbudget – was heisst das konkret?

Mesh, N menschliche Spieler, jeder sendet mit f Hz, Host packt eigene Daten + alle Bots in **eine** Nachricht:
Nachrichten/s = N · f · (1 + (N−1)) = N² · f

| Spieler | 10 Hz | 8 Hz | Monatskontingent Free (2 Mio.) reicht für … Rennzeit |
|---|---|---|---|
| 2 | 40/s | 32/s | ca. 14 h |
| 3 | 90/s | 72/s | ca. 6 h |
| 4 | 160/s ⚠ | 128/s ⚠ | ca. 3,5 h |
| 6 | 360/s | 288/s | ca. 1,5 h |
| 8 | 640/s | 512/s | ca. 50 min |

Plus Rennstand 2 Hz vom Host (2·N/s) und wenige Ereignisse.

Folgerungen:
- **Free-Plan:** maximal 3 Menschen pro Lobby bei 10 Hz (oder 4 bei 6 Hz), Rest mit Bots auffüllen, und nur ein paar Stunden Rennen pro Monat für alle Nutzer zusammen. Gut für Entwicklung und Freundeskreis-Tests.
- **Pro-Plan (25 $/Monat):** 8 Spieler pro Lobby möglich; 5 Mio. inklusive, danach 2,50 $ pro Mio. Ein 8er-Rennen von 5 min kostet ca. 192 000 Nachrichten ≈ 0,48 $. Darum Sendefrequenz adaptiv halten.
- **Sparmassnahmen:** (a) Sendefrequenz 10 Hz normal, 5 Hz wenn das Auto steht oder im Paddock ist, 0 Hz in der Garage. (b) Nur bei Änderung senden (Delta-Schwelle). (c) Ab N ≥ 5 auf Stern-Topologie wechseln (siehe 1.6): wächst linear statt quadratisch. (d) Im Dashboard Spend Cap **an** lassen.

Binärdaten (`ArrayBuffer`) werden seit supabase-js 2.107 unterstützt; sie sparen Bandbreite, aber **keine** Nachrichtenanzahl. JSON mit gerundeten Zahlen reicht.

### 1.4 Code: Kanal, Broadcast, Presence (supabase-js v2)

```ts
// src/net/supabase.ts
import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,   // sb_publishable_… – darf öffentlich sein
  { realtime: { params: { eventsPerSecond: 20 } } } // clientseitige Drossel; Option in aktueller Doku nicht bestätigt → beim Einbau prüfen, sonst eigene Drossel
)
```

```ts
// Eigener Spielerkanal: nur ich darf schreiben (RLS), alle Lobby-Mitglieder lesen.
await supabase.realtime.setAuth()            // aktuelles JWT an Realtime geben (nach Login / Token-Refresh)
const mine = supabase.channel(`lobby:${lobbyId}:p:${myUid}`, {
  config: { private: true, broadcast: { self: false, ack: false } },
})
mine.subscribe(status => { if (status === 'SUBSCRIBED') net.ready = true })

// alle 100 ms (aus dem 60-Hz-Tick jede 6. Iteration)
mine.send({ type: 'broadcast', event: 'car', payload: encodeCar(car, raceMs, seq++) })

// Fremde Spieler abonnieren
for (const uid of otherUids) {
  supabase.channel(`lobby:${lobbyId}:p:${uid}`, { config: { private: true } })
    .on('broadcast', { event: 'car' }, ({ payload }) => remotes.get(uid)?.push(payload))
    .subscribe()
}
```

```ts
// Lobby-Kanal mit Presence (eine Verbindung pro Spieler, Presence-Key = user id)
const lobby = supabase.channel(`lobby:${lobbyId}`, {
  config: { private: true, presence: { key: myUid } },
})
lobby
  .on('presence', { event: 'sync' }, () => ui.renderMembers(lobby.presenceState()))
  .on('presence', { event: 'leave' }, ({ key }) => onLeave(key))       // Host weg? → Host-Wechsel
  .on('broadcast', { event: 'chat' }, ({ payload }) => ui.chat(payload))
  .subscribe(async status => {
    if (status !== 'SUBSCRIBED') return
    await lobby.track({ name, car: designId, color, ready: false })
  })

// "Bereit"-Knopf: Presence nur bei Zustandswechsel aktualisieren, nie pro Frame
await lobby.track({ name, car: designId, color, ready: true })

// Aufräumen beim Verlassen
await supabase.removeAllChannels()
```

Host-Kanal `lobby:<id>:host`: darf laut RLS nur der aktuelle Host beschreiben (siehe 3.3). Darüber laufen `start`, `race`, `bots`, `kick`, `result`.

### 1.5 Interpolation, Extrapolation, Zeitbasis

Bewährtes Verfahren (Gaffer on Games „Snapshot Interpolation", Valve „Source Multiplayer Networking"):

1. **Gemeinsame Zeitbasis = Rennzeit.** Alle starten bei `start_at` (Server-Zeit, siehe 2.4). Jede Nachricht trägt `t` = Rennzeit in ms des Senders. Dadurch braucht man keinen Uhrenabgleich zwischen den Clients, nur einmal zum Server.
2. **Puffer:** Fremde Autos werden bei `renderTime = jetzt − 120 ms` dargestellt (gut 1 Snapshot-Abstand bei 10 Hz + Jitter). Pro Fremdauto Ringpuffer der letzten ~10 Snapshots, sortiert nach `t`, Duplikate/alte `seq` verwerfen.
3. **Interpolation:** Zwischen den zwei umschliessenden Snapshots **Hermite-Interpolation** der Position (mit Geschwindigkeit als Tangente, vermeidet Knicke in Kurven) und `slerp` der Rotation. Räder/Lenkung aus `steer` linear.
4. **Extrapolation:** Fehlt der nächste Snapshot, höchstens 250 ms mit Geschwindigkeit weiterrechnen, danach einfrieren und Auto halbtransparent zeigen („Verbindung schwach"). Bei neuem Snapshot weich zurückziehen (Fehler über 150 ms ausblenden), bei > 5 m Sprung teleportieren.
5. Darstellung im bestehenden `frame()`: `RemoteCar.render(renderTime)` statt `car.render(a)`. Physik der Fremdautos läuft **nicht** lokal.

### 1.6 Autorität

| Daten | Wer bestimmt | Prüfung |
|---|---|---|
| Eigene Fahrzeugposition, Schaden, Reifen | eigener Client | Host prüft Plausibilität: max. Geschwindigkeit je Auto, max. Positionssprung pro Snapshot, Abstand zur Strecke (`track.t`), Checkpoints in Reihenfolge. Verstoss → Hinweis/Wertung ungültig, wiederholt → Kick. |
| Rundenzählung, Positionen, Zieleinlauf, Rundenzeiten | **Host** | Host lässt einen eigenen `RaceManager` mit den empfangenen `tr` (Streckenparameter t) und Richtung laufen (gleiche Logik wie `RaceManager.sample`). Sendet 2 Hz `race`-Snapshot + sofortige Ereignisse `lap`/`finish`. Clients zeigen den Host-Stand an, rechnen lokal nur zur Vorschau mit. |
| Bots | **Host** | Host simuliert Bots wie heute (`BotDriver.tick`), sendet alle Bots gepackt in einer Nachricht 10 Hz. Bei Host-Wechsel übernimmt der neue Host die Bots ab letztem Snapshot (Auto an Position setzen, `BotDriver` weiter). |
| Start, Countdown, Rennende | **Host** über DB-RPC | `start_at` steht in der DB (Server-Zeit), nicht im Client. |
| Endergebnis speichern | Host per RPC `submit_result` | RPC prüft: Aufrufer = Host, Lobby im Status `racing`, Rennzeit ≥ Mindestzeit (Streckenlänge / Vmax). Multiplayer-Ergebnisse als „nicht verifiziert" markieren – ohne eigenen Server gibt es **kein** echtes Anti-Cheat. |

Stern-Topologie (ab ~5 Menschen oder Pro-Plan-Optimierung): Clients senden nur in ihren eigenen Kanal, aber **nur der Host** abonniert alle Spielerkanäle; der Host schickt einen gepackten Snapshot aller Autos in den Host-Kanal. Nachrichten pro Tick = 2(N−1) + N = 3N−2 statt N². Nachteil: +1 Hop Latenz (Fremdautos ca. 50–100 ms älter), und Host-Upload trägt alles. Mit den Per-Spieler-Kanälen ist der Wechsel ohne Schemaänderung möglich.

### 1.7 Kollisionen mit Fremdautos

- Fremdauto als **kinematischer Rapier-Körper** (`RigidBodyDesc.kinematicPositionBased()`), jede Physik-Iteration `setNextKinematicTranslation/Rotation` auf die interpolierte Pose (Zeit `renderTime`). Collider = gleiche Box wie das eigene Auto.
- Kinematische Körper haben unendliche Masse → das eigene Auto prallt ab, das Fremdauto nicht. Das ist gewollt: Jeder Client berechnet nur **seine eigene** Reaktion; der andere Spieler sieht den Kontakt bei sich ebenfalls und reagiert selbst. Damit es nicht zu hart wirkt: Kontaktimpuls auf das eigene Auto begrenzen (Contact-Force-Event, Restitution 0, Reibung niedrig) und Kollisionen der Fremdautos untereinander abschalten (Collision Groups).
- Wegen der 120 ms Verzögerung sind Kontakte unscharf. Option im Menü: „Ghost-Modus" (Fremdautos ohne Collider, halbtransparent), Standard in den ersten Sekunden nach dem Start und bei schlechter Verbindung.
- `Crashes.ts` / `Damage.ts`: Schaden durch Fremdautos lokal aus dem eigenen Kontaktimpuls berechnen, nicht übertragen.

---

## 2. Lobbys

### 2.1 Ablauf

```
Hauptmenü ─► "Online" ─► (falls nötig) anonym anmelden + Anzeigename
   ├─ "Lobby erstellen"  → RPC create_lobby(track, laps, max_players, public) → Code "K7QX4P"
   ├─ "Mit Code beitreten" → RPC join_lobby(code)
   └─ "Öffentliche Lobbys" → RPC list_public_lobbies()  (alle 5 s)
Lobby-Raum (Presence): Liste, Auto/Farbe, Chat, "Bereit"
   Host: Strecke/Runden/Bots ändern (RPC update_lobby), "Start" (RPC start_lobby) wenn alle bereit
start_lobby setzt status='starting', start_at = now() + 6 s und sendet per realtime.send 'start' in den Host-Kanal
Clients: Uhrenabgleich → Ladebildschirm → Grid → Countdown endet exakt bei start_at → 'racing'
Ende: Host submit_result → status='finished' → zurück in die Lobby ("Nochmal") oder verlassen
```

### 2.2 Host-Wechsel

- Jeder Client ruft alle 10 s `heartbeat(lobby_id)` (aktualisiert `lobby_members.last_seen`).
- Presence-`leave` des Hosts oder Host-Heartbeat älter als 20 s → der Client mit dem frühesten `joined_at` unter den noch anwesenden Mitgliedern ruft `claim_host(lobby_id)`. Die RPC erlaubt das nur, wenn der bisherige Host `last_seen < now() − 20 s` hat oder nicht mehr Mitglied ist. Gewinnt genau einer (Zeilensperre `for update`).
- Neuer Host meldet sich im Host-Kanal neu an (Realtime cached die RLS-Entscheidung beim Join), übernimmt Bots und Rennstand (jeder Client hat den letzten `race`-Snapshot).

### 2.3 Aufräumen

- Lobbys: `expires_at` (Standard +2 h, bei Aktivität verlängert). Supabase Cron (pg_cron) alle 5 min: Lobbys löschen, deren Mitglieder alle > 2 min keinen Heartbeat haben oder die abgelaufen sind. `on delete cascade` räumt `lobby_members` mit.
- Anonyme Nutzer: Supabase löscht sie **nicht** automatisch. Cron wöchentlich: anonyme Nutzer älter als 30 Tage ohne verknüpfte Identität löschen (SQL aus der Doku, siehe 3.6).

### 2.4 Synchroner Countdown

```sql
create or replace function public.server_time() returns timestamptz
language sql stable as $$ select now() $$;
```

```ts
// NTP-artig: 5 Messungen, die mit kleinster Round-Trip-Zeit nehmen
async function clockOffset() {
  let best = { rtt: Infinity, offset: 0 }
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now(), wall0 = Date.now()
    const { data } = await supabase.rpc('server_time')
    const rtt = performance.now() - t0
    const offset = Date.parse(data) - (wall0 + rtt / 2)
    if (rtt < best.rtt) best = { rtt, offset }
  }
  return best.offset           // serverNow ≈ Date.now() + offset
}
// Countdown: remaining = start_at − (Date.now() + offset); RaceManager.countdown daraus setzen
```

Integration in `Game.tick`: Im Online-Modus wird `r.countdown` nicht mit `dt` heruntergezählt, sondern jede Iteration aus `start_at` berechnet; der Wechsel `Countdown → Racing` passiert bei allen gleichzeitig (Genauigkeit ≈ halbe RTT, < 50 ms). `Paddock`/`Grid` entfallen online (Spieler sitzt direkt im Auto).

---

## 3. Auth, Profile, RLS

### 3.1 Anonyme Anmeldung

```ts
// Turnstile-Token vom Widget holen (Cloudflare Turnstile, im Dashboard unter Auth → Bot and Abuse Protection aktivieren)
const { data, error } = await supabase.auth.signInAnonymously({
  options: { captchaToken, data: { display_name: name } },
})
// Später Konto sichern (aus anonymem Nutzer wird ein fester Nutzer, gleiche user id):
await supabase.auth.updateUser({ email })              // Bestätigungsmail
await supabase.auth.linkIdentity({ provider: 'github' }) // OAuth, "Manual linking" im Dashboard aktivieren
```

- Anonyme Nutzer haben die DB-Rolle `authenticated` und im JWT `is_anonymous = true`. **Policies mit `to authenticated` gelten also auch für anonyme Nutzer** – wo das nicht gewollt ist (Maps einreichen, Admin), explizit prüfen:
  `(select (auth.jwt() ->> 'is_anonymous')::boolean) is false`
- Rate-Limit anonyme Anmeldung: 30 pro Stunde pro IP (Dashboard → Auth → Rate Limits). Captcha zusätzlich, weil sonst jemand die `auth.users`-Tabelle vollschreiben kann.
- Session bleibt im `localStorage` – derselbe Spieler behält seine ID beim Neuladen.

### 3.2 Schema (SQL-Migration)

```sql
-- ===== Profile =====
create table public.profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text not null check (display_name ~ '^[A-Za-z0-9ÄÖÜäöüß _\-.]{3,16}$'),
  role         text not null default 'player' check (role in ('player','admin')),
  created_at   timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- Profil automatisch anlegen
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(left(new.raw_user_meta_data->>'display_name', 16), ''),
                           'Fahrer' || substr(new.id::text, 1, 4)));
  return new;
exception when check_violation then
  insert into public.profiles (id, display_name) values (new.id, 'Fahrer' || substr(new.id::text, 1, 4));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin')
$$;

-- Lesen: Namen sind öffentlich (Lobby, Ranglisten)
create policy "profiles read" on public.profiles for select to authenticated using (true);
-- Schreiben: nur der eigene Name, NICHT die Rolle (Spaltenrechte!)
revoke update on public.profiles from anon, authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy "profiles update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- kein insert/delete für Clients (Trigger bzw. Kaskade)

-- ===== Lobbys =====
create table public.lobbies (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  host_id     uuid not null references public.profiles on delete cascade,
  track_id    text not null,
  map_id      uuid references public.maps,          -- falls Community-Strecke (Tabelle unten zuerst anlegen)
  laps        int  not null default 3 check (laps between 1 and 20),
  bots        int  not null default 3 check (bots between 0 and 7),
  max_players int  not null default 4 check (max_players between 2 and 8),
  is_public   boolean not null default false,
  status      text not null default 'open' check (status in ('open','starting','racing','finished')),
  start_at    timestamptz,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '2 hours'
);
create table public.lobby_members (
  lobby_id  uuid references public.lobbies on delete cascade,
  user_id   uuid references public.profiles on delete cascade,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (lobby_id, user_id)
);
create index on public.lobby_members (user_id);
alter table public.lobbies enable row level security;
alter table public.lobby_members enable row level security;

create or replace function public.is_member(l uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.lobby_members where lobby_id = l and user_id = (select auth.uid()))
$$;

-- Lesen nur für Mitglieder bzw. öffentliche offene Lobbys; KEINE direkten insert/update/delete-Policies
create policy "lobbies read" on public.lobbies for select to authenticated
  using (public.is_member(id) or (is_public and status = 'open'));
create policy "members read" on public.lobby_members for select to authenticated
  using (public.is_member(lobby_id));

-- ===== Ergebnisse =====
create table public.race_results (
  id        bigint generated always as identity primary key,
  lobby_id  uuid references public.lobbies on delete set null,
  track_id  text not null,
  user_id   uuid references public.profiles on delete cascade,
  position  int  not null,
  total_ms  int  check (total_ms > 0),
  best_ms   int  check (best_ms > 0),
  verified  boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.race_results enable row level security;
create policy "results read" on public.race_results for select to authenticated using (true);
```

### 3.3 RPCs (einzige Schreibwege)

Alle mit `security definer set search_path = ''`, prüfen `auth.uid()` selbst, und:
```sql
revoke execute on function public.<name> from public, anon;
grant  execute on function public.<name> to authenticated;
```

```sql
create or replace function public.create_lobby(p_track text, p_laps int, p_bots int, p_max int, p_public boolean)
returns public.lobbies language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); l public.lobbies; c text; alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  if uid is null then raise exception 'not signed in'; end if;
  -- Missbrauchsschutz: max. 1 offene Lobby als Host, max. 10 Lobbys pro Stunde
  if (select count(*) from public.lobbies where host_id = uid and created_at > now() - interval '1 hour') >= 10
    then raise exception 'rate limit'; end if;
  delete from public.lobbies where host_id = uid and status in ('open','finished');
  loop
    c := (select string_agg(substr(alphabet, 1 + floor(random()*32)::int, 1), '') from generate_series(1,6));
    exit when not exists (select 1 from public.lobbies where code = c);
  end loop;
  insert into public.lobbies (code, host_id, track_id, laps, bots, max_players, is_public)
  values (c, uid, p_track, p_laps, p_bots, p_max, p_public) returning * into l;
  insert into public.lobby_members (lobby_id, user_id) values (l.id, uid);
  return l;
end $$;

create or replace function public.join_lobby(p_code text) returns public.lobbies
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); l public.lobbies;
begin
  select * into l from public.lobbies where code = upper(p_code) for update;
  if not found or l.status <> 'open' then raise exception 'lobby not available'; end if;
  if (select count(*) from public.lobby_members where lobby_id = l.id) >= l.max_players
    then raise exception 'lobby full'; end if;
  delete from public.lobby_members where user_id = uid and lobby_id <> l.id;  -- nur eine Lobby gleichzeitig
  insert into public.lobby_members (lobby_id, user_id) values (l.id, uid) on conflict do nothing;
  return l;
end $$;

create or replace function public.start_lobby(p_lobby uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t timestamptz := now() + interval '6 seconds';
begin
  update public.lobbies set status = 'starting', start_at = t, expires_at = now() + interval '2 hours'
   where id = p_lobby and host_id = auth.uid() and status = 'open';
  if not found then raise exception 'not host or wrong state'; end if;
  perform realtime.send(jsonb_build_object('start_at', t), 'start', 'lobby:' || p_lobby || ':host', true);
  return t;
end $$;

create or replace function public.heartbeat(p_lobby uuid) returns void
language sql security definer set search_path = '' as $$
  update public.lobby_members set last_seen = now() where lobby_id = p_lobby and user_id = auth.uid();
$$;

create or replace function public.claim_host(p_lobby uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare l public.lobbies;
begin
  select * into l from public.lobbies where id = p_lobby for update;
  if not public.is_member(p_lobby) then return false; end if;
  if exists (select 1 from public.lobby_members where lobby_id = p_lobby and user_id = l.host_id
             and last_seen > now() - interval '20 seconds') then return false; end if;
  -- frühestes noch aktives Mitglied gewinnt
  if (select user_id from public.lobby_members where lobby_id = p_lobby
        and last_seen > now() - interval '20 seconds' order by joined_at limit 1) <> auth.uid()
    then return false; end if;
  update public.lobbies set host_id = auth.uid() where id = p_lobby;
  return true;
end $$;
-- weitere: leave_lobby, update_lobby (nur Host, nur status='open'), kick_member (nur Host),
-- list_public_lobbies (limit 50), submit_result (nur Host, Plausibilitätsprüfung, setzt status='finished')
```

### 3.4 Realtime Authorization (private Kanäle)

Voraussetzungen: Dashboard → Realtime → Settings → **„Allow public access" ausschalten** (sonst greift die Durchsetzung nicht), Clients nutzen `config: { private: true }` und `supabase.realtime.setAuth()`. RLS auf `realtime.messages` ist schon aktiv – **nicht** `alter table realtime.messages enable row level security` in die Migration schreiben (Fehler 42501 bricht die Migration ab).

Topics: `lobby:<uuid>` (Presence + Chat), `lobby:<uuid>:host` (nur Host schreibt), `lobby:<uuid>:p:<uid>` (nur dieser Spieler schreibt).

```sql
-- Hilfsfunktion: Lobby-ID aus dem Topic
create or replace function public.topic_lobby(t text) returns uuid
language sql immutable as $$
  select case when t ~ '^lobby:[0-9a-f-]{36}(:|$)' then substr(t, 7, 36)::uuid end
$$;

-- LESEN (Broadcast + Presence empfangen): alle Mitglieder der Lobby
create policy "rt read members" on realtime.messages for select to authenticated
using (
  realtime.messages.extension in ('broadcast','presence')
  and public.is_member(public.topic_lobby((select realtime.topic())))
);

-- SCHREIBEN Lobby-Kanal (Presence + Chat): Mitglieder
create policy "rt write lobby" on realtime.messages for insert to authenticated
with check (
  (select realtime.topic()) ~ '^lobby:[0-9a-f-]{36}$'
  and realtime.messages.extension in ('broadcast','presence')
  and public.is_member(public.topic_lobby((select realtime.topic())))
);

-- SCHREIBEN eigener Spielerkanal: nur wenn das Topic auf die eigene uid endet
create policy "rt write own car" on realtime.messages for insert to authenticated
with check (
  realtime.messages.extension = 'broadcast'
  and (select realtime.topic()) = 'lobby:' || public.topic_lobby((select realtime.topic())) || ':p:' || (select auth.uid())
  and public.is_member(public.topic_lobby((select realtime.topic())))
);

-- SCHREIBEN Host-Kanal: nur der aktuelle Host
create policy "rt write host" on realtime.messages for insert to authenticated
with check (
  realtime.messages.extension = 'broadcast'
  and (select realtime.topic()) ~ '^lobby:[0-9a-f-]{36}:host$'
  and exists (select 1 from public.lobbies
              where id = public.topic_lobby((select realtime.topic())) and host_id = (select auth.uid()))
);
```

Hinweis: Realtime prüft die Policies beim Beitritt und cached das Ergebnis; ein gekickter Spieler wird beim nächsten Token-Refresh/Rejoin ausgesperrt. Darum `kick_member` zusätzlich ein `kick`-Event senden, und Clients ignorieren Nachrichten von Nicht-Mitgliedern (Liste aus `lobby_members`).

### 3.5 Was RLS erzwingen muss (der Publishable/Anon-Key ist öffentlich)

Jeder kann mit dem Key aus dem JS-Bundle direkt die REST-API aufrufen. Darum:
1. **RLS auf jeder Tabelle in `public`**, ohne Ausnahme (Security Advisor im Dashboard prüft das).
2. Keine `insert/update/delete`-Policies auf `lobbies`, `lobby_members`, `race_results` → Schreiben nur über RPCs mit eigener Prüfung.
3. `profiles.role` nicht vom Client änderbar (Spaltenrechte, siehe oben).
4. `maps.status = 'published'` nur durch Admin (Trigger, siehe 4).
5. Grössen- und Formatgrenzen per `check`-Constraints (Name, Code, Runden, JSON-Grösse).
6. Rate-Limits in RPCs (Lobbys/Stunde, Map-Einreichungen/Tag, KI-Anfragen/Stunde).
7. Realtime privat, Absender-Echtheit über Kanal-pro-Spieler.
8. **Nie** den Secret-Key / Service-Role-Key ins Frontend oder Repo. Nur in Edge-Function-Secrets.
9. `security definer`-Funktionen immer mit `set search_path = ''` und voll qualifizierten Namen; `execute` für `anon`/`public` entziehen.

### 3.6 Aufräum-Jobs (Supabase Cron)

```sql
select cron.schedule('cleanup-lobbies', '*/5 * * * *', $$
  delete from public.lobbies l
  where l.expires_at < now()
     or not exists (select 1 from public.lobby_members m
                    where m.lobby_id = l.id and m.last_seen > now() - interval '2 minutes');
$$);

select cron.schedule('cleanup-anon-users', '0 4 * * 0', $$
  delete from auth.users where is_anonymous is true and created_at < now() - interval '30 days';
$$);
```

---

## 4. Admin-Rolle und Community-Maps

### 4.1 Tabelle und Regeln

```sql
create table public.maps (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles on delete cascade,
  name         text not null check (char_length(name) between 3 and 40),
  definition   jsonb not null check (pg_column_size(definition) < 200000),  -- TrackDefinition aus src/tracks/types.ts
  status       text not null default 'draft' check (status in ('draft','submitted','published','rejected')),
  source       text not null default 'editor' check (source in ('editor','ai')),
  review_note  text,
  published_by uuid references public.profiles,
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.maps enable row level security;

-- Optional strenger: JSON-Schema-Prüfung mit Extension pg_jsonschema
-- alter table public.maps add constraint maps_schema check (extensions.jsonb_matches_schema('<schema>', definition));

create policy "maps read" on public.maps for select to authenticated
  using (status = 'published' or owner_id = (select auth.uid()) or public.is_admin());
create policy "maps insert own" on public.maps for insert to authenticated
  with check (owner_id = (select auth.uid())
              and status in ('draft','submitted')
              and (select (auth.jwt() ->> 'is_anonymous')::boolean) is false);   -- nur feste Konten
create policy "maps update own or admin" on public.maps for update to authenticated
  using (owner_id = (select auth.uid()) or public.is_admin())
  with check (owner_id = (select auth.uid()) or public.is_admin());
create policy "maps delete own or admin" on public.maps for delete to authenticated
  using ((owner_id = (select auth.uid()) and status <> 'published') or public.is_admin());

-- Statuswechsel absichern (Policies können alte/neue Werte nicht vergleichen → Trigger)
create or replace function public.maps_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    if new.status in ('published','rejected') or old.status = 'published' then
      raise exception 'only admins can publish or change published maps';
    end if;
    new.published_by := old.published_by; new.published_at := old.published_at; new.review_note := old.review_note;
    new.owner_id := old.owner_id;
  elsif new.status = 'published' and old.status <> 'published' then
    new.published_by := auth.uid(); new.published_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger maps_guard before update on public.maps for each row execute function public.maps_guard();
```

Admin wird **nur manuell** im SQL-Editor gesetzt:
`update public.profiles set role = 'admin' where id = '<eigene user id>';`
Admin-Konto muss ein festes Konto (E-Mail/OAuth mit MFA) sein, kein anonymes.

Client: Strecken aus `maps` werden vor dem Laden im Browser validiert (Zahlenbereiche, max. Anzahl Punkte, keine NaN, `startT` in [0,1), Bereiche `from/to` gültig) – **niemals** `eval`/`new Function`, nur `JSON`-Daten. Danach durch denselben `TrackBuilder` wie die eingebauten Strecken.

### 4.2 Edge Function `generate-track` (Claude API, nur Admins)

Secret setzen (nie ins Repo): `supabase secrets set ANTHROPIC_API_KEY=...` – der Key kommt aus der Claude Console. Funktion mit `verify_jwt = true` (Standard).

```ts
// supabase/functions/generate-track/index.ts
import { withSupabase } from 'npm:@supabase/server@1'
import Anthropic from 'npm:@anthropic-ai/sdk'

const ORIGIN = 'https://<github-user>.github.io'
const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'authorization, content-type, apikey' }
const client = new Anthropic()   // liest ANTHROPIC_API_KEY aus den Secrets

const trackSchema = {            // vereinfachte JSON-Schema-Fassung von TrackDefinition
  type: 'object', additionalProperties: false,
  required: ['name', 'theme', 'points', 'width', 'startT', 'gravel', 'asphaltRunoff', 'bankedCorners', 'chicanes', 'overtaking', 'pitLane'],
  properties: {
    name: { type: 'string' }, theme: { type: 'string', enum: ['alpenring', 'coast', 'country', 'desert', 'mountain', 'speed', 'street'] },
    points: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
    width: { type: 'number' }, startT: { type: 'number' },
    // gravel, asphaltRunoff, bankedCorners, chicanes, overtaking, pitLane … analog zu src/tracks/types.ts
  },
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
    const { data: admin } = await ctx.supabase.rpc('is_admin')
    if (!admin) return new Response('forbidden', { status: 403, headers: cors })
    // Rate-Limit: z. B. max. 20 Generierungen pro Admin und Tag (Zähltabelle ai_requests)
    const { prompt } = await req.json()
    if (typeof prompt !== 'string' || prompt.length > 2000) return new Response('bad prompt', { status: 400, headers: cors })

    const msg = await client.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: trackSchema } },
      system: 'Du entwirfst geschlossene Rennstrecken für Circuit Rush. Koordinaten in Metern, 40–200 Punkte, '
            + 'keine Selbstüberschneidung, Kurvenradien ≥ 25 m, Länge 2–7 km. Antworte nur mit dem JSON.',
      messages: [{ role: 'user', content: prompt }],
    })
    if (msg.stop_reason === 'refusal') return new Response('refused', { status: 422, headers: cors })
    const text = msg.content.find(b => b.type === 'text')?.text ?? ''
    const definition = JSON.parse(text)
    // serverseitig nochmals prüfen (Geometrie, Bereiche), dann als Entwurf speichern
    const { data, error } = await ctx.supabase.from('maps')
      .insert({ owner_id: ctx.userClaims!.id, name: definition.name, definition, status: 'draft', source: 'ai' })
      .select().single()
    if (error) return new Response(error.message, { status: 400, headers: cors })
    return Response.json(data, { headers: cors })
  }),
}
```

Ablauf für den Admin: Admin-Seite im Spiel (nur sichtbar wenn `is_admin()`), Prompt eingeben → Entwurf erscheint → Vorschau fahren → „Veröffentlichen". KI-Strecken immer als `draft`, nie direkt `published`. Das ist auch der Weg, um Strecken von Spielern freizugeben: Spieler reicht ein (`submitted`), Admin prüft und veröffentlicht.

---

## 5. Architektur (Text-Diagramm)

```
                    GitHub Pages (statisch, HTTPS)
                    index.html + JS-Bundle + Assets
                    enthält NUR: SUPABASE_URL + Publishable Key
                                 │
         ┌───────────────────────┼─────────────────────────────────┐
         │ Browser A (Host)      │ Browser B          Browser C    │
         │ - eigenes Auto (Rapier, 60 Hz)                          │
         │ - Bots (BotDriver)    │ - eigenes Auto     - eigenes Auto
         │ - RaceManager (autoritativ)                             │
         │ - RemoteCar-Proxies (kinematisch, interpoliert)         │
         └──────┬────────────────┴──────────┬──────────────┬───────┘
                │ WebSocket (wss)           │              │
                ▼                           ▼              ▼
   ┌────────────────────────── Supabase (eu-central-1) ─────────────────────────┐
   │ Auth: anonym + Turnstile, optional E-Mail/OAuth   → JWT (is_anonymous)       │
   │ Realtime (privat, RLS auf realtime.messages):                               │
   │   lobby:<id>          Presence (Mitglieder, bereit) + Chat                  │
   │   lobby:<id>:host     start / race(2 Hz) / bots(10 Hz) / kick   ← nur Host  │
   │   lobby:<id>:p:<uid>  car (10 Hz)                                ← nur <uid>│
   │ Postgres (RLS überall): profiles, lobbies, lobby_members, race_results, maps│
   │   RPCs: create/join/leave/start_lobby, heartbeat, claim_host, submit_result │
   │   Cron: Lobbys + anonyme Nutzer aufräumen                                   │
   │ Edge Function generate-track (nur Admin) ──► Claude API (Key = Secret)      │
   └─────────────────────────────────────────────────────────────────────────────┘
```

---

## 6. Nachrichtenformate

Kurze Schlüssel, Zahlen gerundet (Position cm, Quaternion 3 Nachkommastellen). Alles wird beim Empfang geprüft: Typ, `Number.isFinite`, Wertebereich, Länge von Arrays; ungültig → verwerfen. Nie Strings aus Nachrichten per `innerHTML` einsetzen.

| Kanal / Event | Absender | Rate | Payload (JSON) | Grösse |
|---|---|---|---|---|
| `p:<uid>` / `car` | jeder Spieler | 10 Hz (5 Hz im Stand) | `{"t":83125,"s":812,"p":[12.31,0.42,-88.07],"q":[0,0.383,0,0.924],"v":[31.2,0,-4.1],"w":-0.21,"g":0.8,"b":0,"tr":0.4172,"f":3}` – t Rennzeit ms, s Sequenz, p Position, q Rotation, v Geschwindigkeit, w Lenkung, g/b Gas/Bremse, tr Streckenparameter, f Bitflags (Bremslicht, Boxengasse, Schaden-Stufe) | ~160 B |
| `host` / `bots` | Host | 10 Hz | `{"t":83125,"c":[[1,x,y,z,qx,qy,qz,qw,vx,vy,vz,w,tr],[2,…]]}` | ~90 B je Bot |
| `host` / `race` | Host | 2 Hz | `{"t":83000,"o":[[uid|botId,lap,pos,gapMs],…]}` | < 1 KB |
| `host` / `lap` | Host | Ereignis | `{"id":"<uid>","lap":2,"ms":71234,"best":70980}` | |
| `host` / `finish` | Host | Ereignis | `{"id":"<uid>","pos":1,"total":215400}` | |
| `host` / `start` | DB (`realtime.send`) | einmal | `{"start_at":"2026-12-16T18:00:06.000Z"}` | |
| `host` / `kick` | Host | Ereignis | `{"id":"<uid>","reason":"cheat"}` | |
| `lobby` / `chat` | Mitglied | max. 1/s pro Spieler (clientseitig + Empfänger drosselt) | `{"m":"gg"}` (≤ 120 Zeichen) | |
| `lobby` Presence | jeder | bei Änderung | `{"name":"Flavio","car":"gt-red","color":"#d22","ready":true,"v":"4.0.0"}` | |

`v` = Spielversion; bei Abweichung zeigt die Lobby „Bitte neu laden".

---

## 7. Umsetzungsschritte

1. **Supabase-Projekt** in eu-central-1 anlegen; Spend Cap an; Auth: Anonymous Sign-ins an, Turnstile an, Site URL = GitHub-Pages-URL, Redirect-Allowlist nur diese URL; Realtime: „Allow public access" aus.
2. **Migrationen** (`supabase/migrations/…sql`) mit Abschnitt 3.2–3.6 und 4.1; `supabase db push`. Security Advisor muss grün sein.
3. **Client-Modul `src/net/`**: `supabase.ts` (Client), `Auth.ts` (anonym + Name), `Lobby.ts` (RPCs, Presence, Heartbeat, Host-Wechsel), `NetRace.ts` (Senden 10 Hz aus `Game.tick`, Empfangen, Plausibilität), `RemoteCar.ts` (Puffer, Hermite, kinematischer Rapier-Körper, Rendering mit bestehendem `CarModel`).
4. **Game.ts anpassen**: Modus `online`; `cars[0]` = eigenes Auto wie bisher; Fremdspieler als `RemoteCar` (keine `BotDriver`); Bots nur beim Host aktiv, sonst `RemoteCar` aus `bots`-Nachricht; Countdown aus `start_at`; `RaceManager` nimmt Fahrernamen aus Profilen statt fester Liste; Ergebnisse aus Host-Snapshot.
5. **UI**: Online-Menü (Name, Erstellen, Code eingeben, öffentliche Liste), Lobby-Raum, Verbindungsanzeige (Ping, „Host gewechselt"), Ergebnis mit „Nochmal".
6. **Env**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` als GitHub-Actions-Variablen (sind öffentlich, aber nicht hart im Code), Build-Workflow reicht sie an Vite.
7. **Tests**: 2–3 Browserfenster lokal (verschiedene Profile/Inkognito, damit unterschiedliche Sessions), künstliche Latenz/Paketverlust in DevTools; Host-Tab schliessen → Host-Wechsel; RLS-Tests per REST mit fremdem JWT (muss scheitern: fremdes Profil ändern, Rolle setzen, Map veröffentlichen, in fremden Spielerkanal senden).
8. **Admin/Maps**: Tabelle `maps`, Admin-Seite, danach Edge Function `generate-track`.
9. **Rechtliches**: Datenschutzerklärung ergänzen (Abschnitt 8.3) bevor Online live geht.

---

## 8. Sicherheits-Checkliste (OWASP-orientiert)

### 8.1 Backend (Supabase)
- [ ] RLS auf allen Tabellen; Security Advisor + Performance Advisor ohne Warnungen.
- [ ] Keine Client-Schreibrechte ausser `profiles.display_name` und eigene `maps` (Status per Trigger geschützt).
- [ ] `security definer` nur mit `set search_path = ''`, `execute` nur für `authenticated`.
- [ ] Realtime privat, „Allow public access" aus, Policies wie 3.4.
- [ ] Service-/Secret-Key nur in Edge-Function-Secrets; `.env` in `.gitignore`; Secret-Scanning (GitHub Push Protection oder gitleaks) im Repo an.
- [ ] Auth: Captcha (Turnstile), Rate-Limits geprüft, E-Mail-Bestätigung an, Leaked-Password-Protection an (bei E-Mail-Login), MFA für Admin.
- [ ] Edge Function: JWT-Prüfung an, Admin-Check, Eingabelänge begrenzen, CORS nur GitHub-Pages-Origin, Tageslimit für KI-Aufrufe, Fehlertexte ohne interne Details.
- [ ] Spend Cap an, Nutzungswarnungen per Mail; Realtime Reports beobachten.
- [ ] Backups (Pro: tägliche Backups) / Migrationen im Repo versioniert.

### 8.2 Frontend (GitHub Pages)
- [ ] **XSS:** Anzeigenamen, Chat, Lobby- und Map-Namen nur über `textContent` ausgeben, nie `innerHTML`. Prüfen, ob `Menus.ts`/`Hud.ts` heute Templates mit `innerHTML` bauen – dann für Fremddaten umstellen.
- [ ] **CSP** per `<meta http-equiv="Content-Security-Policy">` (GitHub Pages erlaubt keine eigenen Header): `default-src 'self'; connect-src 'self' https://<ref>.supabase.co wss://<ref>.supabase.co; script-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:`. (`frame-ancestors` geht per Meta-Tag nicht – Clickjacking ist bei einem Spiel ohne kritische Aktionen ein geringes Risiko.)
- [ ] Alle Netzwerkdaten validieren (Typ, endlich, Bereich, Arraylängen), Nachrichten pro Absender drosseln, unbekannte Absender ignorieren.
- [ ] Community-Maps nur als JSON-Daten, vor dem Laden validieren, Grenzwerte für Punktzahl/Grösse (Schutz vor „Browser einfrieren").
- [ ] Abhängigkeiten: Dependabot an, `npm audit` im CI, `package-lock.json` committen (ist schon so).
- [ ] Namensfilter (Schimpfwörter-Liste) + Host kann kicken; Meldefunktion später.
- [ ] Kein Tracking/Analytics ohne Einwilligung.

### 8.3 Rechtliches (Hinweise, keine Rechtsberatung)
- Mit Online-Funktion werden personenbezogene Daten verarbeitet (IP-Adresse, Nutzer-ID, Anzeigename, ggf. E-Mail). Datenschutzerklärung muss nennen: Supabase (Auftragsverarbeiter, DPA im Dashboard abschliessbar, Region Frankfurt), Cloudflare Turnstile, GitHub Pages (Hosting, Server-Logs), Zweck, Rechtsgrundlage (Vertragserfüllung/berechtigtes Interesse), Speicherdauer (anonyme Konten 30 Tage, Lobbys 2 h), Betroffenenrechte, Kontakt.
- Konto löschen anbieten (RPC `delete_my_account` → löscht `auth.users`-Eintrag über Edge Function mit Secret-Key, Kaskade löscht Profile/Ergebnisse/Maps).
- Impressum/Kontaktangabe je nach Land (DE: § 5 DDG bei geschäftsmässigen Angeboten; CH: nDSG verlangt Datenschutzerklärung, Impressumspflicht über UWG bei kommerziellen Angeboten).
- Nutzerinhalte (Namen, Chat, Maps): Nutzungsbedingungen mit Verhaltensregeln und Hinweis, dass Inhalte gelöscht werden können; Moderation durch Admin.
- `localStorage` für Session und Einstellungen ist technisch notwendig → kein Cookie-Banner nötig, solange kein Tracking dazukommt; in der Datenschutzerklärung erwähnen.

---

## 9. Risiken

| Risiko | Auswirkung | Gegenmassnahme |
|---|---|---|
| Nachrichtenlimits Free-Plan (100/s, 2 Mio./Monat) | Kanäle werden geschlossen, Projekt kann bei massiver Überschreitung eingeschränkt werden | Max. 3–4 Menschen/Lobby auf Free, adaptive Sendefrequenz, Stern-Topologie, Pro-Plan für den Echtbetrieb |
| Unklare Zählweise des Sekundenlimits (Fan-out ja/nein), widersprüchliche Pro-Zahlen (500 vs. 2 500) | Planung ungenau | Früh mit 4 Clients messen (Realtime Reports), Fehler `Too many messages per second` abfangen und Sendefrequenz halbieren |
| Latenz 50–150 ms + 120 ms Puffer | Fremdautos sind sichtbar „in der Vergangenheit", Kontakte unscharf | Ghost-Modus, weiche Kollisionen, Positionsberechnung über Host |
| Kein Server → Client-autoritativ | Cheats (Speedhack, Teleport) möglich | Host-Plausibilität, Kick, Ergebnisse als „nicht verifiziert"; echte Ranglisten nur Einzelspieler oder später Server-Validierung |
| Host verlässt Rennen | Bots/Rennstand weg | `claim_host`, Snapshot-Übernahme |
| Missbrauch anonymer Anmeldung | DB-Wachstum, Spam | Turnstile, IP-Rate-Limit, Cron-Löschung |
| Böswillige Map-JSON | Absturz/Freeze | Validierung, Grössenlimit, nur Admin veröffentlicht |
| KI-Kosten / Key-Leak | Kosten | Key nur als Secret, nur Admin, Tageslimit, Console-Ausgabenlimit |
| Determinismus Rapier über Browser | Unterschiede bei Bots nach Host-Wechsel | Kein Lockstep nötig – nur Zustand übertragen, nie Eingaben |
| Supabase pausiert Free-Projekte nach 7 Tagen Inaktivität | Online-Modus plötzlich weg | Pro-Plan oder regelmässige Nutzung; Spiel muss offline (Einzelspieler) weiter funktionieren und Online-Fehler sauber anzeigen |

---

## 10. Quellen

- Supabase Realtime Limits: https://supabase.com/docs/guides/realtime/limits
- Realtime Quotas: https://supabase.com/docs/guides/realtime/quotas
- Realtime Pricing: https://supabase.com/docs/guides/realtime/pricing
- Manage Realtime Messages usage (Zählweise): https://supabase.com/docs/guides/platform/manage-your-usage/realtime-messages
- Realtime Settings (Max events per second): https://supabase.com/docs/guides/realtime/settings
- Broadcast (send, httpSend, self/ack, realtime.send, broadcast_changes): https://supabase.com/docs/guides/realtime/broadcast
- Presence: https://supabase.com/docs/guides/realtime/presence
- Realtime Authorization (RLS auf realtime.messages, private Kanäle): https://supabase.com/docs/guides/realtime/authorization
- Realtime Protocol (Fehlermeldungen, Heartbeat): https://supabase.com/docs/guides/realtime/protocol
- Realtime Benchmarks: https://supabase.com/docs/guides/realtime/benchmarks
- Anonymous Sign-Ins: https://supabase.com/docs/guides/auth/auth-anonymous
- Anonyme Nutzer umwandeln: https://supabase.com/docs/guides/auth/auth-anonymous/convert
- Captcha (Turnstile): https://supabase.com/docs/guides/auth/auth-captcha
- Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase Cron: https://supabase.com/docs/guides/cron/quickstart
- Edge Functions Auth (`withSupabase`, verify_jwt): https://supabase.com/docs/guides/functions/auth
- Edge Functions Secrets: https://supabase.com/docs/guides/functions/secrets
- pg_jsonschema: https://supabase.com/docs/guides/database/extensions/pg_jsonschema
- Claude API Structured Outputs: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
- Gaffer on Games – Snapshot Interpolation: https://gafferongames.com/post/snapshot_interpolation/
- Valve – Source Multiplayer Networking: https://developer.valvesoftware.com/wiki/Source_Multiplayer_Networking
- Rapier – Rigid-body types (kinematic): https://rapier.rs/docs/user_guides/javascript/rigid_bodies
- OWASP Top 10: https://owasp.org/www-project-top-ten/
