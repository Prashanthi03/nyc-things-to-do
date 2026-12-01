'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadLogic } = require('./extract');

const CATS = ['iconic', 'museums', 'parks', 'food', 'neighborhoods', 'shows', 'hidden', 'free', 'date'];
const BUD = ['free', '$', '$$', '$$$'];
const TIME = ['quick', 'half', 'full'];
const MOODS = ['chill', 'adventurous', 'romantic', 'foodie', 'artsy', 'touristy', 'outdoorsy', 'lively'];

test('seed has 200+ well-formed items with unique ids', () => {
  const { SEED } = loadLogic();
  assert.ok(SEED.length >= 200, 'seed too small: ' + SEED.length);
  const ids = new Set();
  for (const it of SEED) {
    assert.ok(it.id && !ids.has(it.id), 'dup or missing id: ' + it.id);
    ids.add(it.id);
    assert.ok(Array.isArray(it.categories) && it.categories.length >= 1, 'categories on ' + it.id);
    for (const c of it.categories) assert.ok(CATS.includes(c), 'bad category ' + c + ' on ' + it.id);
    assert.ok(BUD.includes(it.budget), 'bad budget on ' + it.id + ': ' + it.budget);
    assert.ok(TIME.includes(it.time), 'bad time on ' + it.id + ': ' + it.time);
    assert.ok(Array.isArray(it.moods) && it.moods.length >= 1, 'moods on ' + it.id);
    for (const m of it.moods) assert.ok(MOODS.includes(m), 'bad mood ' + m + ' on ' + it.id);
    assert.ok(it.name && it.emoji && it.area && it.blurb, 'missing field on ' + it.id);
  }
});

test('names are unique after normalization (dedup invariant)', () => {
  const { SEED, normalizeKey } = loadLogic();
  const keys = new Set();
  for (const it of SEED) {
    const k = normalizeKey(it.name);
    assert.ok(!keys.has(k), 'duplicate normalized name: ' + it.name);
    keys.add(k);
  }
});

test('coverage: all 9 categories (incl. date) present and Jersey City included', () => {
  const { SEED } = loadLogic();
  for (const c of CATS) assert.ok(SEED.some(i => i.categories.includes(c)), 'missing category ' + c);
  assert.ok(SEED.some(i => i.area === 'Jersey City'), 'no Jersey City spot');
});

// Spot ids from the live v1 site; people's saved Visited/Plan marks point at these.
const V1_IDS = ['statue-of-liberty', 'empire-state', 'top-of-the-rock', 'brooklyn-bridge', 'times-square', 'one-world', 'grand-central',
  'rockefeller-center', 'the-met', 'moma', 'amnh', 'guggenheim', 'whitney', 'intrepid', 'tenement-museum', 'brooklyn-museum',
  'central-park', 'prospect-park', 'high-line', 'brooklyn-bridge-park', 'washington-square', 'bryant-park', 'liberty-state-park',
  'joes-pizza', 'katzs', 'chelsea-market', 'levain', 'xian-famous-foods', 'smorgasburg', 'grove-street-dining', 'greenwich-village',
  'soho', 'williamsburg', 'chinatown', 'harlem', 'dumbo', 'little-italy', 'broadway-show', 'blue-note', 'comedy-cellar',
  'lincoln-center', 'apollo-theater', 'beacon-theatre', 'the-cloisters', 'roosevelt-tram', 'green-wood', 'city-island',
  'mana-contemporary', 'little-island', 'elevated-acre', 'staten-island-ferry', 'the-battery', 'exchange-place-walk', 'fort-tryon-park'];

test('every v1 spot id still resolves to a shown spot (directly or via V1_RENAMES)', () => {
  const { SEED, V1_RENAMES } = loadLogic();
  assert.equal(V1_IDS.length, 54);
  const ids = new Set(SEED.map(i => i.id));
  const lost = V1_IDS.filter(id => !ids.has(id) && !ids.has(V1_RENAMES[id]));
  assert.deepEqual(lost, []);
});

test('no two shown spots share a name or alias, and KB_EXTRA never repeats one', () => {
  const { SEED, KB_EXTRA, normalizeKey } = loadLogic();
  const loose = s => normalizeKey(s).replace(/^the /, '');
  const owner = {};
  for (const it of SEED) {
    for (const k of [it.name].concat(it.aliases || []).map(loose)) {
      assert.ok(!owner[k] || owner[k] === it.id, 'shown duplicate "' + k + '": ' + owner[k] + ' vs ' + it.id);
      owner[k] = it.id;
    }
  }
  for (const it of KB_EXTRA) {
    for (const k of [it.name].concat(it.aliases || []).map(loose)) assert.ok(!owner[k], 'KB repeats shown spot: ' + it.name);
  }
});

test('every V1_RENAMES target is a shown spot', () => {
  const { SEED, V1_RENAMES } = loadLogic();
  const ids = new Set(SEED.map(i => i.id));
  assert.deepEqual(Object.keys(V1_RENAMES).filter(k => !ids.has(V1_RENAMES[k])), []);
});

test('common names for well-known spots are recognized, generic phrases are not', () => {
  const { SEED, enrich, addCustomItem } = loadLogic();
  for (const name of ['The Battery', 'The Vessel', 'Vessel', 'The Edge', 'Tramway']) {
    assert.equal(enrich(name).source, 'kb', name + ' should be recognized');
    assert.equal(addCustomItem([], { name, categories: ['iconic'] }, SEED).ok, false, name + ' should be a duplicate');
  }
  for (const name of ['Pottery Class', 'Public Library', 'Botanical Garden', 'The Park', 'The Garden']) {
    assert.equal(addCustomItem([], { name, categories: ['hidden'] }, SEED).ok, true, name + ' should be addable');
  }
});

// Rough lat/lng boxes per borough: they overlap, but catch gross geocoding errors.
const BOXES = {
  'Jersey City': [40.66, 40.77, -74.12, -74.02],
  Manhattan: [40.68, 40.88, -74.03, -73.90],
  Brooklyn: [40.56, 40.74, -74.05, -73.83],
  Queens: [40.54, 40.81, -73.97, -73.70],
  'The Bronx': [40.78, 40.92, -73.94, -73.76],
  'Staten Island': [40.49, 40.65, -74.26, -74.05],
  'Harbor Islands': [40.67, 40.71, -74.05, -74.01],
};
test('every place has coordinates inside its own borough', () => {
  const { SEED, KB_EXTRA, boroughOf } = loadLogic();
  const bad = [];
  for (const it of SEED.concat(KB_EXTRA)) {
    if (typeof it.lat !== 'number' || typeof it.lng !== 'number') { bad.push(it.name + ': no coordinates'); continue; }
    const box = BOXES[boroughOf(it.area)];
    if (!box) continue;
    const [la1, la2, ln1, ln2] = box;
    if (it.lat < la1 || it.lat > la2 || it.lng < ln1 || it.lng > ln2) bad.push(it.name + ' (' + it.area + ') at ' + it.lat + ',' + it.lng);
  }
  assert.deepEqual(bad, []);
});

test('every food place has a cuisine', () => {
  const { SEED, KB_EXTRA } = loadLogic();
  const missing = SEED.concat(KB_EXTRA).filter(i => i.categories.includes('food') && !i.cuisine).map(i => i.name);
  assert.deepEqual(missing, []);
});

test('Eat Nearby finds food for most shown spots, and Chinatown gets Chinatown food', () => {
  const { SEED, KB_EXTRA, nearbyFood } = loadLogic();
  const pool = SEED.concat(KB_EXTRA);
  const withFood = SEED.filter(s => nearbyFood(s, pool).length > 0).length;
  assert.ok(withFood / SEED.length > 0.85, 'only ' + withFood + ' of ' + SEED.length + ' spots have nearby food');
  const ct = SEED.find(s => s.name === 'Chinatown');
  const picks = nearbyFood(ct, pool);
  assert.ok(picks.length >= 3 && picks[0].meters < 600, 'Chinatown should have close food picks');
});

test('stale or unsafe spots are not listed', () => {
  const { SEED, KB_EXTRA } = loadLogic();
  const bad = /breuer|rubin museum|dead horse bay|freedom tunnel|westlight rooftop garden/i;
  assert.deepEqual(SEED.concat(KB_EXTRA).filter(i => bad.test(i.name)).map(i => i.name), []);
});

test('every shown spot lands in a real borough group (none in Elsewhere)', () => {
  const { SEED, boroughOf } = loadLogic();
  const stray = SEED.filter(i => boroughOf(i.area) === 'Elsewhere').map(i => i.name + ' (' + i.area + ')');
  assert.deepEqual(stray, []);
});

test('a curated subset is flagged featured for Browse', () => {
  const { SEED } = loadLogic();
  const featured = SEED.filter(i => i.featured);
  assert.ok(featured.length >= 40 && featured.length <= 100, 'featured count off: ' + featured.length);
});

test('KB_EXTRA adds 250+ recognized places, well-formed and disjoint from SEED', () => {
  const { SEED, KB_EXTRA, normalizeKey } = loadLogic();
  assert.ok(KB_EXTRA.length >= 250, 'KB_EXTRA too small: ' + KB_EXTRA.length);
  const seedNames = new Set(SEED.map(s => normalizeKey(s.name)));
  for (const it of KB_EXTRA) {
    assert.ok(Array.isArray(it.categories) && it.categories.length >= 1, 'categories on ' + it.name);
    for (const c of it.categories) assert.ok(CATS.includes(c), 'bad category ' + c + ' on ' + it.name);
    assert.ok(BUD.includes(it.budget) && TIME.includes(it.time), 'enum on ' + it.name);
    assert.ok(it.name && it.area && it.blurb, 'missing field on ' + it.name);
    assert.ok(!seedNames.has(normalizeKey(it.name)), 'KB_EXTRA overlaps SEED: ' + it.name);
  }
});

test('enrich recognizes a KB_EXTRA-only place and fills a blurb', () => {
  const { enrich, KB_EXTRA } = loadLogic();
  const sample = KB_EXTRA[0];
  const e = enrich(sample.name);
  assert.equal(e.source, 'kb');
  assert.deepEqual(e.categories, sample.categories);
  assert.ok(e.blurb.length > 0);
});

test('network requests: none, except Wikipedia photo lookups inside the Iconic Americas photo loader', () => {
  const fs = require('node:fs');
  const html = fs.readFileSync(require('./extract').HTML_PATH, 'utf8');
  const START = '/* ==PHOTO-START== */', END = '/* ==PHOTO-END== */';
  const a = html.indexOf(START), b = html.indexOf(END);
  assert.ok(a !== -1 && b > a, 'photo loader markers missing');
  assert.equal(html.indexOf(START, a + 1), -1, 'only one photo loader block');
  const outside = html.slice(0, a) + html.slice(b);
  const loader = html.slice(a, b);
  const loads = [/<script[^>]+src=/i, /<link\b/i, /<img\b/i, /<iframe\b/i, /@import/i, /url\(\s*['"]?https?:/i,
    /\bfetch\(/, /XMLHttpRequest/, /new\s+WebSocket/, /navigator\.sendBeacon/, /\.innerHTML\s*=/, /el\('img'/, /createElement\(['"]img/];
  assert.deepEqual(loads.filter(re => re.test(outside)).map(String), [], 'a network load outside the photo loader');
  // The loader only fetches the two Wikipedia API URL builders and names no other origin.
  assert.deepEqual(loader.match(/https?:\/\/[^'"\s)]+/g) || [], []);
  assert.deepEqual((loader.match(/fetch\(([^)]*)\)/g) || []), ['fetch(url)']);
  // getJson is only ever handed the three Wikipedia/Commons API URL builders.
  const calls = (loader.match(/getJson\([^;]*?\)\)/g) || []).filter((c) => !c.startsWith('getJson(url'));
  assert.deepEqual(calls.sort(), ['getJson(amSearchUrl(place.name + \' \' + place.region))', 'getJson(isFile ? amCommonsFileUrl(names) : amTitleUrl(names))'].sort());
  for (const re of [/XMLHttpRequest/, /WebSocket/, /sendBeacon/, /innerHTML/]) assert.ok(!re.test(loader), String(re));
});

test('every food place has a reputation and a reservation policy', () => {
  const { SEED, KB_EXTRA } = loadLogic();
  const bad = SEED.concat(KB_EXTRA).filter(i => i.categories.includes('food') &&
    (!['legendary', 'acclaimed', 'local'].includes(i.reputation) || !['required', 'recommended', 'walk-in'].includes(i.reservation))).map(i => i.name);
  assert.deepEqual(bad, []);
});

const isDateEatery = (i) => i.categories.includes('date') && i.categories.includes('food') && !i.categories.includes('neighborhoods') && !i.dessert;

test('Date Night restaurants: full details, and no steakhouses, pork-focused or (beyond one) seafood places', () => {
  const { SEED, KB_EXTRA } = loadLogic();
  const eats = SEED.filter(isDateEatery);
  assert.ok(eats.length >= 35, 'only ' + eats.length + ' Date Night restaurants');
  const bad = eats.filter((i) => !i.cuisine || !i.reputation || !i.reservation || !['casual', 'smart-casual', 'dressy'].includes(i.dress) ||
    !i.vibe || !Array.isArray(i.dateWhen) || !i.dateWhen.includes('night')).map((i) => i.name);
  assert.deepEqual(bad, [], 'missing details');
  const meaty = /steak|chophouse|pork|barbecue|\bbbq\b|burger|charcuterie|meat/i;
  assert.deepEqual(eats.filter((i) => meaty.test(i.name + ' ' + i.cuisine + ' ' + i.blurb)).map((i) => i.name), []);
  const seafood = eats.filter((i) => /seafood|sushi|oyster|fish|omakase/i.test(i.cuisine)).map((i) => i.name);
  assert.ok(seafood.length <= 1, 'too much seafood: ' + seafood.join(', '));
  // Recognized places carry their categories when added, so they follow the rules too.
  const kbDates = KB_EXTRA.filter(isDateEatery).filter((i) => meaty.test(i.name + ' ' + i.cuisine + ' ' + i.blurb) || /seafood|oyster/i.test(i.cuisine));
  assert.deepEqual(kbDates.map((i) => i.name), []);
});

test('Date Night restaurants cover Manhattan, Brooklyn, Queens and Jersey City, with lunch options', () => {
  const { SEED, boroughOf } = loadLogic();
  const eats = SEED.filter(isDateEatery);
  const per = {};
  eats.forEach((i) => { per[boroughOf(i.area)] = (per[boroughOf(i.area)] || 0) + 1; });
  for (const [b, min] of [['Manhattan', 15], ['Brooklyn', 5], ['Queens', 2], ['Jersey City', 4]]) assert.ok((per[b] || 0) >= min, b + ': ' + (per[b] || 0));
  assert.ok(eats.filter((i) => i.dateWhen.includes('day')).length >= 15, 'too few lunch spots for a half-day date');
});

test('every Date Night activity says when it suits a date and whether it is outdoors', () => {
  const { SEED } = loadLogic();
  const bad = SEED.filter((i) => i.categories.includes('date') && !isDateEatery(i))
    .filter((i) => !Array.isArray(i.dateWhen) || !i.dateWhen.length || i.dateWhen.some((w) => !['day', 'evening', 'night'].includes(w)) || typeof i.outdoor !== 'boolean')
    .map((i) => i.name);
  assert.deepEqual(bad, []);
});

test('a Date Night (Outdoors) plan from most Manhattan, Brooklyn and Jersey City restaurants has an outdoor stop', () => {
  const { SEED, generatePlan, boroughOf } = loadLogic();
  const eats = SEED.filter((i) => isDateEatery(i) && ['Manhattan', 'Brooklyn', 'Jersey City'].includes(boroughOf(i.area)));
  const lonely = eats.filter((r) => {
    const plan = generatePlan(SEED.filter((s) => s === r || !isDateEatery(s)), { scope: 'date-night' }, () => 0, SEED);
    return plan.length < 2;
  }).map((r) => r.name);
  assert.ok(lonely.length <= 2, 'no outdoor stop near: ' + lonely.join(', '));
});

test('Date Night dessert stops: a vibe and timing, indoors, never counted as a meal', () => {
  const { SEED } = loadLogic();
  const sweets = SEED.filter((i) => i.dessert);
  assert.ok(sweets.length >= 4, 'only ' + sweets.length + ' dessert stops');
  const bad = sweets.filter((i) => !i.categories.includes('date') || !i.categories.includes('food') || !i.vibe || !Array.isArray(i.dateWhen) || i.outdoor !== false).map((i) => i.name);
  assert.deepEqual(bad, []);
});

test('plenty of free and low-budget dates, including in Jersey City', () => {
  const { SEED, boroughOf } = loadLogic();
  const cheap = SEED.filter((i) => i.categories.includes('date') && (i.budget === 'free' || i.budget === '$'));
  assert.ok(cheap.length >= 80, 'only ' + cheap.length + ' free/$ date spots');
  assert.ok(cheap.filter((i) => boroughOf(i.area) === 'Jersey City').length >= 10, 'too few cheap Jersey City dates');
  assert.ok(SEED.filter((i) => isDateEatery(i) && i.budget === '$').length >= 8, 'too few $ date meals');
});

test('shown spots use plain neighborhood names that map to a borough and a travel time', () => {
  const { SEED, boroughOf } = loadLogic();
  assert.deepEqual(SEED.filter((i) => i.area.includes(',')).map((i) => i.name + ' (' + i.area + ')'), []);
  assert.deepEqual(SEED.filter((i) => boroughOf(i.area) === 'Elsewhere').map((i) => i.name + ' (' + i.area + ')'), []);
});

// --- Iconic Americas catalog ---
const US_STATES = ['Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii',
  'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota',
  'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire', 'New Jersey', 'New Mexico', 'New York', 'North Carolina',
  'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah',
  'Vermont', 'Virginia', 'Washington', 'West Virginia', 'Wisconsin', 'Wyoming', 'Washington, D.C.'];
const CA_PROVINCES = ['Alberta', 'British Columbia', 'Manitoba', 'New Brunswick', 'Newfoundland and Labrador', 'Nova Scotia', 'Ontario',
  'Prince Edward Island', 'Quebec', 'Saskatchewan', 'Northwest Territories', 'Nunavut', 'Yukon'];

test('Iconic Americas: 450+ well-formed places with valid kinds, vibes, short blurbs and plain wiki titles', () => {
  const { AMERICAS, AM_KIND, AM_VIBE } = loadLogic();
  assert.ok(AMERICAS.length >= 450, 'only ' + AMERICAS.length + ' places');
  const need = ['id', 'name', 'country', 'region', 'near', 'kind', 'vibes', 'emoji', 'blurb', 'wiki', 'lat', 'lng'];
  const bad = AMERICAS.filter((p) => need.some((k) => p[k] === undefined || p[k] === '') || !AM_KIND[p.kind] ||
    !Array.isArray(p.vibes) || !p.vibes.length || p.vibes.length > 3 || p.vibes.some((v) => !AM_VIBE[v]) ||
    p.blurb.length > 120 || /_|%[0-9A-F]{2}|https?:/.test(p.wiki) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.id) ||
    (p.photo !== undefined && (typeof p.photo !== 'string' || /^File:|https?:|\//.test(p.photo))) ||
    Object.keys(p).some((k) => !need.concat(['photo', 'nyc']).includes(k))).map((p) => p.name);
  assert.deepEqual(bad, []);
});

test('Iconic Americas: ids, names and wiki articles are unique', () => {
  const { AMERICAS, foldKey } = loadLogic();
  const dupes = (xs) => xs.filter((x, i) => xs.indexOf(x) !== i);
  assert.deepEqual(dupes(AMERICAS.map((p) => p.id)), []);
  assert.deepEqual(dupes(AMERICAS.map((p) => foldKey(p.name).replace(/^the /, ''))), []);
  assert.deepEqual(dupes(AMERICAS.map((p) => p.wiki.toLowerCase())), []);
});

test('Iconic Americas: every country has a region and coordinates inside that country', () => {
  const { AMERICAS, amRegionOf } = loadLogic();
  const { BOX } = require('./country-boxes');
  assert.deepEqual(AMERICAS.filter((p) => !amRegionOf(p.country)).map((p) => p.name + ' (' + p.country + ')'), []);
  const outside = AMERICAS.filter((p) => !(BOX[p.country] || []).some((b) => p.lat >= b[0] && p.lat <= b[1] && p.lng >= b[2] && p.lng <= b[3]));
  assert.deepEqual(outside.map((p) => p.name), []);
});

test('Iconic Americas: every US state, D.C. and every Canadian province and territory is covered', () => {
  const { AMERICAS } = loadLogic();
  const regions = (c) => new Set(AMERICAS.filter((p) => p.country === c).map((p) => p.region));
  const us = regions('United States'), ca = regions('Canada');
  assert.deepEqual(US_STATES.filter((s) => !us.has(s)), [], 'missing US states');
  assert.deepEqual([...us].filter((s) => !US_STATES.includes(s)), [], 'US region names must be full state names');
  assert.deepEqual(CA_PROVINCES.filter((s) => !ca.has(s)), [], 'missing provinces');
  assert.deepEqual([...ca].filter((s) => !CA_PROVINCES.includes(s)), [], 'Canadian region names must be full province names');
});

test('Iconic Americas: every region of the Americas is well represented', () => {
  const { AMERICAS, amRegionOf } = loadLogic();
  const n = {};
  AMERICAS.forEach((p) => { const k = amRegionOf(p.country).key; n[k] = (n[k] || 0) + 1; });
  const min = { us: 200, canada: 45, mexico: 25, central: 12, caribbean: 20, south: 60 };
  assert.deepEqual(Object.keys(min).filter((k) => !(n[k] >= min[k])).map((k) => k + ': ' + (n[k] || 0)), []);
});

test('Iconic Americas: the classics are all there', () => {
  const { AMERICAS } = loadLogic();
  const names = AMERICAS.map((p) => p.name);
  const must = [/^Niagara Falls/, /Empire State Building/, /Statue of Liberty/, /Golden Gate Bridge/, /^Grand Canyon/, /Cloud Gate/, /^Yosemite/,
    /^Yellowstone/, /Mount Rushmore/, /Machu Picchu/, /Christ the Redeemer/, /Chich[eé]n Itz[aá]/, /CN Tower/, /Banff/, /Iguaz[uú] Falls/,
    /Horseshoe Falls/, /Panama Canal/, /Gal[aá]pagos/, /Torres del Paine/, /Hollywood Sign/, /Las Vegas Strip/, /Walt Disney World/];
  assert.deepEqual(must.filter((re) => !names.some((n) => re.test(n))).map(String), []);
});

test('Iconic Americas: NYC links point at real Explore spots', () => {
  const { AMERICAS, SEED } = loadLogic();
  const ids = new Set(SEED.map((s) => s.id));
  const links = AMERICAS.filter((p) => p.nyc);
  assert.ok(links.length >= 5, 'expected the NYC classics to link to Explore');
  assert.deepEqual(links.filter((p) => !ids.has(p.nyc)).map((p) => p.name), []);
});

test('Iconic Americas: a Theme Parks category with the big Disney, Universal and Six Flags parks', () => {
  const { AMERICAS, AM_KIND } = loadLogic();
  assert.ok(AM_KIND.theme, 'theme kind exists');
  const theme = AMERICAS.filter((p) => p.kind === 'theme').map((p) => p.name);
  assert.ok(theme.length >= 35, 'only ' + theme.length + ' theme parks');
  const must = ['Walt Disney World', 'Magic Kingdom', 'EPCOT', "Disney's Hollywood Studios", "Disney's Animal Kingdom", 'Disneyland', 'Disney California Adventure',
    'Universal Studios Florida', 'Universal Islands of Adventure', 'Universal Epic Universe', 'Universal Studios Hollywood', 'Six Flags Great Adventure',
    'Six Flags Magic Mountain', 'Cedar Point', "Knott's Berry Farm", "Canada's Wonderland"];
  assert.deepEqual(must.filter((n) => !theme.includes(n)), []);
});
