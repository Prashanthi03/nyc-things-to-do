# 🗺️ Things to Do: NYC & Americas

A bright, fun, New-York-themed web app for finding things to do across the five
boroughs **and Jersey City**, plus a bucket list of **the iconic sights across the
Americas**, from Niagara Falls and the Grand Canyon to Machu Picchu.

**Features**
- **292 curated spots** across 9 categories (incl. 💕 Date Night); spots can belong to
  several categories at once.
- **Explore** is a split view: a scannable index grouped by borough (or category)
  on the left, and a detail panel for the selected spot on the right. Start with
  highlights or switch to all 292; the search box covers everything.
- **Look**: one blended theme mixing Brooklyn-brownstone peach, Sex and the City
  pinks and Friends purple. **Plan** is its own page: a day builder with a
  stop-by-stop itinerary, next to your saved plan.
- **Filters**: mood, budget, area, time, and **travel time from Jersey City** (an
  offline public-transit estimate from Van Vorst St — approximate, not live routing).
- **🎲 Surprise Me** — a random pick (skips places you've already visited).
- **✨ Plan my day** (in the Plan tab) — tell it one spot / half day / full day and
  it builds a clustered itinerary from unvisited spots; save it to your plan.
  Once your plan has stops, **💡 Nearby To Add** suggests spots close to them;
  adding one slots it in right after the stop it's nearest to.
- **💕 Date Night** — 55 must-try restaurants across NYC and Jersey City (no
  steakhouses or pork-focused menus, very little seafood), each with cuisine,
  budget, vibe, dress code and booking info, plus dessert stops and lots of free
  and cheap date-worthy parks, waterfronts, bookshops and shows. On the Plan
  page, switch to **💕 Dates Only** to plan a **☀️ Half-Day Date**, **🌇 Date
  Evening** or **🌙 Date Night (Outdoors)**: a restaurant plus the closest spots
  that suit that time of day, all within your budget.
- **＋ Add your own** — autocomplete recognizes ~600 known places (the 292 shown
  plus a 326-place knowledge base) and auto-fills categories, area, budget, mood,
  time, and a description; remove spots you added anytime.
- **Visited** toggle on every spot with a progress counter.
- **💜 PV Recommended** — tap **🤍 PV Recommend** on any spot to keep a list of
  favourites to pass on. **💜 PV Picks** in Explore shows the list, with
  **📋 Copy List** (picks grouped by borough, ready to paste into a message) and
  **🔗 Share Link** (anyone who opens the link sees your picks, even though marks
  are saved per browser).
- **🌎 Iconic Americas** — its own tab of 754 classic tourist sights across the US
  (every state, Alaska and Hawaii), Canada, Mexico, Central America, the Caribbean
  and South America: national parks, natural wonders, landmarks, bridges,
  monuments, ancient sites, beaches, mountains and **🎢 theme parks** (all four
  Disney World parks, Disneyland, Universal, Six Flags, Cedar Point and more). Each card has a photo, its
  state/province and country, its category and vibes, a one-line description
  and how far it is from Jersey City. Group by **🗺️ Country & State**,
  **✈️ Distance** (Road Trip / Short Flight / Cross-Country / Long Haul),
  **🏷️ Category** or **✨ Vibe**; search and filter by vibe, category, region and
  **📍 state / province**.
  Mark **✅ Been There** (with a "been to N of M" counter), add places to your
  **⭐ Bucket List**, and open **🗺️ Live Info** on Google Maps.
- **🍽️ Eat Nearby** on every spot: famous food within walking distance, with
  cuisine, budget, walk time, reputation and whether you need a reservation, plus
  a **⭐ Live Rating** link to Google Maps for current ratings and hours.
- **📍 Also Nearby** and distance-aware plans: stops are chained nearest-first and
  every hop says how far it is and whether to walk, take transit or the ferry.

It's a **single self-contained `index.html`** — all HTML, CSS, and JavaScript
inline, no frameworks, no build step. The NYC side makes **no network requests**;
the only ones are the Iconic Americas photos, fetched from Wikipedia. Open it
anywhere.

## Try it locally

Just open the file in any browser:

- Double-click `index.html`, or
- drag it into a browser window.

That's it — it works fully offline this way.

## Publish it publicly (GitHub Pages)

1. Create a repo on your GitHub (e.g. `nyc-things-to-do`) and push these files:
   ```bash
   git remote add origin https://github.com/<your-username>/nyc-things-to-do.git
   git push -u origin main
   ```
2. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a
   branch**, pick `main` and `/ (root)`, then **Save**.
3. After a minute your public link is live at:
   `https://<your-username>.github.io/nyc-things-to-do/`

Anyone on the internet can open that link — no login, no install. Share away. 🎉

## How your data works (per-device for now)

Your **Visited** marks, **PV picks**, the spots **you add**, and your Iconic Americas **Been There**
and **Bucket List** picks are saved in *your own browser*
using `localStorage`. That means:

- ✅ No accounts, no servers, totally private to you, works offline.
- ⚠️ It's **per browser, per device** — your phone and your laptop keep separate
  lists, and friends who open your link get their own copy to mark up.

A later version can add optional **cloud sync + a personal login** so one list
follows you everywhere (and everyone can share a growing list). The code is
structured for that: the `Store` and `enrich` modules are the single seams those
features plug into.

### Offline, precisely

- Opened **from disk** (`file://`): fully offline, always.
- Served **from GitHub Pages**: the *first* visit needs the internet to fetch the
  one file; after that your browser caches it. (There's no service worker — that
  would break the single-file design.)
- **Iconic Americas photos** are the one exception: each card loads the lead photo
  from the place's Wikipedia article (or a hand-picked Wikimedia Commons photo
  when the article has no free one) when you scroll near it, about 50 places per
  request. A **📷 Wikimedia**
  credit on each photo links to its file page (photographer and licence). Your
  browser remembers which photo goes with which place, so each place is looked up
  once; a lookup that fails (offline, server busy) is tried again next time.
  Until then the card shows a colourful emoji postcard; everything else on the
  tab still works.

## Adding your own spots

Type a place name and the app suggests a **category, area, budget, mood, and time**
for you — you can change any of it before saving. Suggestions come from a built-in
knowledge base of well-known NYC/JC spots plus keyword rules, all **offline**.
Duplicates (same place, same category) are detected automatically.

## Developing

All the app's logic lives in one marked block inside `index.html`
(`/* ==LOGIC-START== */ … /* ==LOGIC-END== */`). The tests extract that exact
block and run it under Node — so there's **no build step** and `index.html` stays
the single source of truth.

```bash
node --test test/
```

Requires Node 16+ (uses only the built-in test runner — no `npm install`).

## What's inside

- `index.html` — the whole app (ship this).
- `test/` — logic, Iconic Americas and data-integrity tests.
- `DESIGN.md` — the design doc.
