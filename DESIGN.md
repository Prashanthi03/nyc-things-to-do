# Things to Do: NYC & Americas — Design Doc

*Status: current (v4) · Standalone personal project, published on GitHub Pages*

## Intent
A bright, fun, New York–themed web app the owner shares **publicly** with
friends and family. It helps people find things to do across NYC's five boroughs
and Jersey City, decide what to do, plan a day, mark what they've done, and add
their own spots. A separate **🌎 Iconic Americas** tab is a bucket list of the
classic tourist sights across the Americas (v4).

## Goals
- Delightful, readable, unmistakably-NYC look.
- Explore a curated catalog; get a random pick; plan a day; track Visited.
- Add your own spots with offline smart suggestions; remove them later.
- One **self-contained `index.html`**: all HTML/CSS/JS inline, works from disk
  or GitHub Pages, phone and laptop. Zero network requests, with **one scoped
  exception**: Iconic Americas photos are looked up on Wikipedia (see Photos). A
  data test enforces that nothing else loads anything.

## Non-goals (for now)
- No shared or synced state: each browser on each device keeps its own data.
- No accounts, no live maps or routing, no external APIs beyond the Wikipedia
  photo lookup.
- No live LLM/search lookup for Add (a public static file can't hold an API key).

## Approach
Single `index.html`, vanilla HTML/CSS/JS, no frameworks or CDNs, no build step.
The script has these marked blocks:
- `/* ==LOGIC-START== */ … /* ==LOGIC-END== */`: pure, DOM-free logic and data.
  The Node test harness extracts this exact block and runs it, so tests exercise
  the shipped code.
- `/* ==UI-START== */ … /* ==UI-END== */`: DOM rendering and event wiring.
  Inside it, `/* ==PHOTO-START== */ … /* ==PHOTO-END== */` holds the photo
  loader, the only code allowed to make network requests.
- `// ==AMERICAS-DATA-START==` … `// ==AMERICAS-DATA-END==` (inside the logic
  block): the generated Iconic Americas catalog (see below).

## Data

### Catalog (`SEED`, 292 shown spots)
Each spot: `id` (hand-authored slug), `name`, `categories[]` (1–3), `emoji`,
`area`, `budget` (`free` | `$` | `$$` | `$$$`), `moods[]` (1–3), `time`
(`quick` | `half` | `full`), `blurb`, optional `aliases[]`, and `featured`
(67 curated highlights).

**Categories (9), a spot can have several:** 🗽 Iconic · 🎨 Museums · 🌳 Parks ·
🍕 Food · 🏙️ Neighborhoods · 🎭 Nightlife (`shows`) · 💎 Hidden Gems · 🆓 Free ·
💕 Date Night (key `date`, so saved data carries over).

**Moods:** chill, adventurous, romantic, foodie, artsy, touristy, outdoorsy, lively.

**Coverage:** all five boroughs plus Jersey City (34 shown spots). Stale or
unsafe places are excluded (e.g. Dead Horse Bay, the Freedom Tunnel).

### Add-recognition library (`KB_EXTRA`, 326 places)
Same shape as SEED, never shown in Explore. Together with SEED it gives the Add
form about 600 recognizable places. No KB entry repeats a shown spot's name or
alias (data test).

### Locations and food details
Every shown and recognized place has `lat`/`lng` (checked against a rough box
for its borough by a data test). Every food place also has `cuisine`,
`reputation` (legendary / acclaimed / local) and `reservation` (required /
recommended / walk-in). Live star ratings are not stored: they change and can't
be fetched without a network call, so the UI links to Google Maps instead.
Places that have moved were updated; ones that may have closed were removed.

### Date Night details
- **Restaurants (55):** must-try picks in Manhattan, Brooklyn, Queens, the
  Bronx, Staten Island and Jersey City. Rules (data tests): no steakhouses or
  pork-, burger- or meat-focused places, at most one seafood place (also checked
  for recognized places, which keep their tags when added), and every
  one has `cuisine`, `reputation`, `reservation`, `dress` (casual /
  smart-casual / dressy), a short `vibe` and `dateWhen` (`day` only if it
  serves lunch or brunch). Facts were checked against late-2026 listings where
  possible; coordinates for new places are street-address estimates (~50 m).
- **Activities:** every other Date Night spot has `dateWhen` (day / evening /
  night) and `outdoor`; winter rinks, summer kayaking and other seasonal spots
  have `seasonal` and are left out of date plans (still browsable).
- **Dessert stops (5):** `dessert: true` food spots (Levain, Veniero's,
  Ferrara…). They can fill a non-outdoor stop but are never the meal.
- **Budget:** 85+ Date Night spots are free or $, including 10+ in Jersey City
  (data test).

### Per-person state (localStorage)
`{ schemaVersion: 4, visited: [ids], plan: [ordered ids], customItems: [spots],
pv: [ids], americas: { been: [ids], bucket: [ids] } }` under key `nyc-todo:v1`
(v3 added `americas`, v4 added `pv`; older data upgrades in place). Photo lookups are cached separately
under `nyc-todo:americas-img:v1` (article title → photo URL, or `null` when the
article has no photo). Custom spot ids are machine-generated
(`c_<timestamp>_<rand>`), never derived from the name, so they can't collide
with a seed slug.

### Names and duplicates
- `normalizeKey(name)`: lowercase, strip punctuation, collapse spaces.
- `looseKey(name)`: `normalizeKey` minus a leading "The".
- **Add** refuses a name whose loose key matches any shown or custom spot's name
  **or alias** ("Lady Liberty", "The Battery" → already listed).
- Generic one-word aliases ("park", "garden", "village"…) were removed so they
  don't block legitimate custom names like "The Park".

### Load-time reconciliation (`reconcile`, runs on every load)
1. **Upgrade old saved data:** v1 custom spots (single `category`, scalar mood)
   become arrays; names coerced to strings; unknown categories dropped;
   entries without id/name dropped.
2. **Renames:** `V1_RENAMES` (31 entries) maps every v1 seed id and every
   merged-away duplicate id onto its current spot, so Visited/Plan marks from
   the live v1 site carry over. Verified end-to-end in a browser.
3. **Merge:** a custom spot whose **name** matches a shown spot merges into it
   (seed wins, marks migrate). Not by alias, so a user's own "The Park" and its
   notes survive. Custom spots sharing a name merge with each other.
4. **Clean up:** drop ids that match no live spot; de-dup `visited` (set) and
   `plan` (first position wins).
5. **PV picks** go through the same renames, custom-spot merges, orphan drop
   and de-dup as Visited.
6. **Iconic Americas marks:** create `americas` when missing (or malformed);
   keep only ids that still name a place, de-duped.

All lookup maps are prototype-free (`Object.create(null)`), so a spot named
"Constructor" can't collide with `Object` keys.

### Storage safety
`safeStorage(window)` guards even reading `window.localStorage` (it throws when
site data is blocked). `makeStore` wraps every read/write; on failure it keeps
an in-memory session and the UI shows a "this browser isn't saving changes"
notice instead of a blank page or silent data loss.

## Features

### Explore (split explorer)
- **Left: index.** Search box (name, area or category over all spots),
  **⭐ Highlights** (featured + your own spots + all Jersey City spots) or
  **🗽 All**, grouped **by borough** (Jersey City first, then Manhattan, Brooklyn,
  Queens, The Bronx, Staten Island, Harbor Islands) or **by category**.
  Collapsible sticky group headers (ignored while searching). Filters: mood,
  budget, area, time needed, travel time from Van Vorst St (≤ 20/30/45/60 min).
- **Right: detail.** Big emoji and name, category badges, facts (where, budget,
  time needed, travel estimate), description, vibes, ✅ Mark Visited,
  🗓️ Add To Plan, 🗑️ Delete My Spot (custom only, with Undo), and
  **🍽️ Eat Nearby** and **📍 Also Nearby** (see Distances). Food rows show
  cuisine · budget · walk time, then reputation · reservations · vibe, and a
  ⭐ Live Rating ↗ link (Google Maps search, opens in a new tab). A row that is
  itself a shown spot links to it.
- **Phones (≤ 860px):** list and detail are separate screens with a Back button;
  the header compacts into one swipeable row.

### Plan (its own page)
- **Left: Plan My Day.** A 🗺️ Everything / 💕 Dates Only toggle. Everything:
  choose 🎯 One Spot / 🌤️ Half Day / 🌆 Full Day
  (1/3/5 stops) plus optional mood, area and budget. `generatePlan` draws only
  from **unvisited** spots, then chains them nearest-neighbor by real distance;
  picks without a location still fill the plan. Without coordinates it falls
  back to same area → same borough → the rest. Shuffle, or Add All To My Plan.
- **Dates Only:** ☀️ Half-Day Date (daytime spot → lunch → afternoon spot),
  🌇 Date Evening (outdoor golden-hour spot → dinner → after-dinner stop) or
  🌙 Date Night (Outdoors) (dinner → two outdoor after-dark stops). The
  restaurant is drawn first and the Area/Budget options apply to it (the budget
  also caps every other stop, so a $ date stays cheap); each other
  slot takes the closest unvisited spot that suits it, on the restaurant's side
  of the water and within 4 km, preferring a kind of stop not already in the
  plan. Each stop is labelled with its role. A restaurant with little nearby
  gives a shorter "destination meal" plan, with a hint.
- **Right: Your Saved Plan** with a "N of M done" counter; move up/down, remove.
  Below it, **💡 Nearby To Add** (`suggestNearPlan`): up to 5 spots not in the
  plan, on the same landmass as a stop and within 1.5 km, closest first, each
  saying which stop it's near. Seasonal spots sort last and are labelled. A plan
  without a meal gets one meal idea; a plan with one gets no second restaurant
  (desserts are fine). With Dates Only on, only Date Night spots within the Date
  Budget. ＋ Add inserts it right after
  that stop. Adding a spot from Explore shows a toast pointing here.
- Both are numbered **stop timelines**. Between stops, `hopInfo` gives the
  distance and mode (see Distances); if a stop can't be located, `hopKind`
  falls back to 🚶 same neighborhood / 🚇 within a borough / 🚆 cross-borough.
  Each stop lists its 3 closest food spots.
- Tap a stop to expand it in place (description, vibes, Mark Visited,
  Add/Remove, 🧭 See In Explore).

### Surprise Me
Picks a random **unvisited** spot matching the visible filters (Explore's, or
the planner's on the Plan page) and opens it in Explore. Messages distinguish
"you've visited everything", "nothing matches these filters" (with Clear
Filters), and "nothing left".

### Add A Spot
Modal form. The name field is an accessible combobox: autocomplete over shown,
recognized and custom places (arrow keys + Enter). Picking a match, or leaving
the field, runs `enrich(name)`:
1. library hit by name or alias → categories, area, budget, mood, time,
   description;
2. else keyword heuristics ("…park" → Parks/free, "…museum" → Museums…);
3. else safe defaults.

Fields the user already changed are never overwritten. Enter submits; a stray
backdrop click won't discard typed details; focus is trapped in the dialog and
moves to the new spot afterwards. `enrich` is the single seam a live lookup
could replace later.

### Iconic Americas (its own tab)
The classic, iconic tourist sights across the Americas: places people travel
across the country for, not neighbourhood picks. One short card per place.

**Catalog (`AMERICAS`, 754 places).** Each place: `id`, `name`, `country`,
`region` (full state/province/department name), `near` (gateway city/town),
`kind`, `vibes[]` (1–3), `emoji`, `blurb` (one sentence, ≤ 120 chars), `wiki`
(English Wikipedia article title, used for the photo), optional `photo` (a
hand-picked Wikimedia Commons file name, used instead), `lat`/`lng`, and optional
`nyc` (the SEED id when the place is also an NYC Explore spot, e.g. the Statue
of Liberty; the card gets a 🧭 In NYC Explore button).
- **Coverage:** every US state, D.C., Alaska and Hawaii; every Canadian province
  and territory; Mexico; all seven Central American countries; the well-known
  Caribbean islands and Bermuda; every South American country.
- **Kinds (`AM_KIND`):** 🏞️ National Parks · 🌋 Natural Wonders · 🏙️ City
  Landmarks · 🌉 Bridges & Engineering · 🗿 Monuments & Memorials · 🏛️ Ancient
  & Historic · 🏖️ Beaches & Islands · 🏔️ Mountains & Glaciers · 🎢 Theme Parks
  (Disney, Universal, Six Flags, SeaWorld, Cedar Point… 43) · 🎨 Museums & Culture.
- **Vibes (`AM_VIBE`):** 🌲 Epic Nature · 🌃 Big City · 📜 History & Culture ·
  🧗 Adventure · 🌴 Beach & Chill · 💕 Romantic · 👨‍👩‍👧 Family Fun · 📸 Iconic Views.
- **Regions (`AM_REGIONS`):** United States, Canada, Mexico, Central America,
  Caribbean & Bermuda, South America, each listing its countries in display
  order.
- **How it was built:** written per region into `.data/americas_*.json`
  (gitignored), checked by `.data/check_americas.js` (fields, kinds, vibes,
  coordinates inside the country), then `.data/merge_americas.js --write`
  de-duplicates by name and by Wikipedia article, skips ids listed in
  `.data/americas_drop.json` (review removals), reports places under 250 m
  apart for a human decision, adds the `nyc` links and writes the sorted block
  into `index.html`. Written without live lookups, so coordinates are approximate
  (good to a few km, plenty for distance bands).

**Page.** A toolbar (progress, search, group-by, toggles, filters) above a card
grid (1 column on phones, auto-fill ≥ 250px wider). Surprise Me and Add A Spot
are hidden on this tab because they act on the NYC list.
- **Group by** (`amGroup`): 🗺️ **Country & State** (country groups in region
  order, split by state/province), ✈️ **Distance** from Van Vorst St, Jersey City
  (straight line: 🚗 Road Trip ≤ 350 mi so Niagara counts, 🛫 Short Flight ≤ 1,000,
  ✈️ Cross-Country ≤ 2,500, 🌍 Long Haul; nearest first), 🏷️ **Category**, or
  ✨ **Vibe** (a place shows under each of its vibes). Collapsible sticky headers.
- **Search and filters** (`amFilter`): every word must match the name, state,
  country, gateway town, region, category or vibe, ignoring case and accents
  ("chichen itza"). Filters: vibe, category, region and 📍 state / province
  (`amStates`: grouped by country, narrowed to the chosen region; keyed
  `country|state` because names like "Georgia" repeat); toggles ⭐ Bucket List
  Only and 🙈 Hide Been There.
- **Card:** photo (or postcard), distance chip, name, "state · country · near
  town", category badge and vibe chips, the blurb, ✅ Been There and ⭐ Bucket
  List toggles (`aria-pressed`; updated in place so the grid doesn't jump, or
  re-filtered when ⭐ Bucket List Only / 🙈 Hide Been There would now hide the
  card), 🧭 In
  NYC Explore when linked, 🗺️ Live Info ↗ (Google Maps search) and 📖 Wikipedia ↗.
- **Progress:** "You've been to N of M · ⭐ K on your bucket list".

**Photos.** Each card first renders a **postcard**: its emoji on a gradient in
its category colour. When the card scrolls within ~600px of view
(`IntersectionObserver`; cached photos go through it too, and the `<img>` is
`loading="lazy"`), its lookup joins a queue. Every ~60 ms the loader sends
**batched** queries of up to 50 places (`pilimit=50`), at most 2 at a time:
- articles: MediaWiki `action=query&prop=pageimages&pithumbsize=500&redirects=1`
  by exact title (`amTitleUrl`); `amPickBatch` maps answers back through the
  API's normalized titles and redirects;
- hand-picked photos: Commons `prop=imageinfo&iiurlwidth=500` by file name
  (`amCommonsFileUrl`), for the ~16 articles whose lead image isn't free;
- an article with no photo gets one MediaWiki search for "name state", accepted
  only if the hit's title names the place (`amTitleMatches`).

**HTTP 429** (rate limited) pauses the queue for 15 s and retries the batch.
Photos come from `upload.wikimedia.org` or (since late 2026) `thumb.wikimedia.org`;
`isWikimediaImage` accepts only those two hosts, and the cache drops anything
else on load. A real answer (photo, "no photo", or 404) is cached per browser
under `nyc-todo:americas-img:v2` (v1 was discarded because it held false "no
photo" answers from before `thumb.wikimedia.org` was allowed), batched into one
write per second and flushed on `pagehide`; network and other HTTP errors are
not cached, so they are retried next time. The photo fades in over the postcard
with a **📷 Wikimedia** credit linking to the image's file page (`amPhotoCredit`:
author and licence); if the image fails, the postcard stays. Cloud Gate and
Carhenge are copyrighted artworks with no free photo, so they keep their
postcards. Search input is debounced (150 ms).

### 💜 PV Recommended
A personal list of favourite NYC spots to recommend to friends.
- **🤍 PV Recommend / 💜 PV Recommended** toggle in the detail pane
  (`aria-pressed`); picked rows show 💜.
- **💜 PV Picks N** is a third list mode in Explore (beside Highlights and All);
  search, filters and grouping still apply.
- **📋 Copy List** copies `pvListText`: picks grouped by borough (Jersey City
  first), one line each with area and blurb, plus the share link. Uses the
  Clipboard API, falls back to `execCommand('copy')`, and if both fail shows the
  text in a dialog to copy by hand.
- **🔗 Share Link** (`pvShareUrl`): the page URL with `#pv=id1,id2…` (up to
  300). On phones it opens the system share sheet. Only catalog spots travel;
  custom spots only exist in one browser, so they appear in Copy List only.
- Opening a link with `#pv=` (`parsePvHash`: renamed ids followed, unknown ones
  dropped) shows a **shared view**: a banner, only those spots, the first one
  open. **See All Spots** clears the hash and returns to Highlights. The
  friend's own data is untouched.

### Visited and progress
Toggle anywhere; the header of the index shows "You've Visited N Spots" and
"N of total".

### Travel time
`travelTime(area)`: offline **public-transit estimate from Van Vorst St, Jersey
City** (by Grove St PATH). Looks up the neighborhood part of the area
case-insensitively in a ~100-entry table, else falls back to a per-borough
default. An estimate, not live routing; the UI labels it as such.

### Distances
- `locate(item)`: the place's own coordinates, else the average of known places
  in its area (for custom spots). An area that is only a borough name gives no
  location, so nothing pretends to be precise.
- `distanceMeters`: haversine. `walkGroup` keeps walks on one landmass:
  Brooklyn + Queens share one, Roosevelt Island and the harbor islands are their
  own, each borough otherwise.
- `hopInfo`: ≤ 1300 m on the same landmass → 🚶 walk at 80 m/min; to or from a
  harbor island → ⛴️ take the ferry; otherwise 🚇 transit ≈ 8 min + 3 min/km.
- `nearbyFood` / `nearbySpots`: same landmass, within 1.2 km (widened to 2.4 km
  if fewer than 3), nearest first, excluding the spot itself.

## Look and accessibility
- **One theme ("NYC Sweetheart")**: Brooklyn-brownstone peach, Sex and the City
  blush pinks, Friends purple with yellow-frame cream; peach → pink → lavender
  header; dotted background with scattered emoji "sprinkles".
- WCAG AA contrast enforced by a test for every text pair (body, panels, buttons,
  header across its gradient, tabs).
- Category shown by emoji + label, never color alone. Visible double-ring focus
  indicator; focus restored to the same control after every re-render; ≥ 44px
  touch targets; live-region announcements for toasts and timeline changes;
  `prefers-reduced-motion` respected.
- All user text rendered with `textContent` / `setAttribute`, never `innerHTML`.

## Testing
`node --test test/` (Node 16, no dependencies):
- `test/americas.test.js` (20): distance and bands, all four groupings,
  search/filters and toggles, region lookup, v2 → v3 reconcile and save/reload
  of Been There/Bucket List, photo URL builders, `amPickThumb` (summary, search,
  disambiguation, both Wikimedia image hosts accepted and look-alikes rejected,
  search hits must name the place, batched answers mapped through redirects,
  Commons file photos), state filter,
  photo credit link, photo cache (reload, "no photo", storage failure, batched
  writes, edited-cache URLs refused), Google Maps link.
- `test/logic.test.js` (66): dedup, reconcile/migration, enrich, search,
  filters, Surprise, plan generation and nearest-neighbor ordering, date plans,
  budget caps, desserts, nearby-to-add suggestions,
  distances,
  walk/ferry rules, Eat Nearby, hop labels, travel time,
  borough mapping, storage failure, theme contrast.
- `test/pv.test.js` (4): PV picks through reconcile (renames, merges,
  orphans, v3 upgrade), save/reload, share link round trip, copy-list text.
- `test/data.test.js` (32): catalog shape and size, coordinates inside each
  borough, food details present, Date Night rules and coverage,
  dessert stops, free/low-budget coverage, Eat Nearby coverage, network loads only
  inside the photo loader and only to Wikipedia, unique
  names/aliases,
  KB/catalog disjointness, every v1 id resolves, rename targets exist, stale
  spots absent, borough coverage, key names recognized and generic ones not.
  Iconic Americas: 450+ well-formed places, unique ids/names/articles,
  coordinates inside each country (`test/country-boxes.js`), every US state and
  Canadian province/territory covered, minimum counts per region, the classics
  present, NYC links valid, Theme Parks category with the big parks.

UI changes are verified in a headless browser at phone and laptop widths.
Each batch went through an independent review before release.

## Future
- **Phase C:** optional cloud sync + per-person login (e.g. Firebase/Supabase)
  behind the `Store` seam, and a live LLM/search lookup behind `enrich`
  (the backend would hold the key).
- **"Submit" (open question):** what it should do and for whom (personal sync
  across devices vs. one shared list). A static page can't write to the GitHub
  repo without a backend or an exposed token.

## Files
- `index.html`: the whole app (ship this).
- `test/`: logic, Iconic Americas and data tests (`extract.js` is the harness,
  `country-boxes.js` the coordinate boxes).
- `README.md`: features and how to publish on GitHub Pages.
- `DESIGN.md`: this document.
