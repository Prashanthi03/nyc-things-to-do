'use strict';
// Iconic Americas logic: grouping, search and filters, distance bands, saved
// marks, and the pure parts of the Wikipedia photo lookup.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadLogic } = require('./extract');

const P = (id, o) => Object.assign({ id, name: id, country: 'United States', region: 'New York', near: 'NYC', kind: 'landmark', vibes: ['views'],
  emoji: '📍', blurb: 'x', wiki: id }, o);
const fixture = [
  P('liberty', { name: 'Statue of Liberty', kind: 'monument', vibes: ['history', 'views'], lat: 40.6892, lng: -74.0445 }),
  P('niagara-us', { name: 'Niagara Falls', kind: 'wonder', vibes: ['epic-nature'], near: 'Buffalo', lat: 43.0828, lng: -79.0742 }),
  P('bean', { name: 'Cloud Gate (The Bean)', region: 'Illinois', near: 'Chicago', vibes: ['big-city'], lat: 41.8827, lng: -87.6233 }),
  P('canyon', { name: 'Grand Canyon', region: 'Arizona', kind: 'park', vibes: ['epic-nature', 'adventure'], lat: 36.0544, lng: -112.1401 }),
  P('alamo', { name: 'The Alamo', region: 'Texas', kind: 'historic', vibes: ['history'], lat: 29.4260, lng: -98.4861 }),
  P('banff', { name: 'Banff National Park', country: 'Canada', region: 'Alberta', kind: 'park', vibes: ['epic-nature'], lat: 51.1784, lng: -115.5708 }),
  P('chichen', { name: 'Chichén Itzá', country: 'Mexico', region: 'Yucatán', kind: 'historic', vibes: ['history'], lat: 20.6843, lng: -88.5678 }),
  P('machu', { name: 'Machu Picchu', country: 'Peru', region: 'Cusco', kind: 'historic', vibes: ['history', 'adventure'], lat: -13.1631, lng: -72.5450 }),
];

test('amMiles measures straight-line miles from Jersey City; amBand buckets them at the band edges', () => {
  const { amMiles, amBand } = loadLogic();
  assert.ok(amMiles(fixture[0]) <= 2, 'Statue of Liberty is next door');
  const niagara = amMiles(fixture[1]);
  assert.ok(niagara > 295 && niagara < 315, 'Niagara ~306 mi, got ' + niagara);
  assert.equal(amMiles({ name: 'nowhere' }), null);
  assert.equal(amBand(0).key, 'road');
  assert.equal(amBand(350).key, 'road', 'Niagara (~306 mi) is a road trip');
  assert.equal(amBand(351).key, 'short');
  assert.equal(amBand(1000).key, 'short');
  assert.equal(amBand(2500).key, 'cross');
  assert.equal(amBand(2501).key, 'long');
});

test('grouping by country & state: US, Canada, Mexico, then South America; states sorted with sub-groups', () => {
  const { amGroup } = loadLogic();
  const g = amGroup(fixture, 'place');
  assert.deepEqual(g.map((x) => x.key), ['United States', 'Canada', 'Mexico', 'Peru']);
  assert.equal(g[3].label, 'Peru · South America');
  assert.deepEqual(g[0].subs.map((s) => s.label), ['Arizona', 'Illinois', 'New York', 'Texas']);
  assert.deepEqual(g[0].subs[2].items.map((p) => p.id), ['niagara-us', 'liberty']);
  assert.equal(g[0].items.length, 5);
});

test('grouping by distance goes nearest band first and nearest place first within a band', () => {
  const { amGroup } = loadLogic();
  const g = amGroup(fixture, 'distance');
  assert.deepEqual(g.map((x) => x.key), ['road', 'short', 'cross', 'long']);
  assert.deepEqual(g[0].items.map((p) => p.id), ['liberty', 'niagara-us']);
  assert.deepEqual(g[1].items.map((p) => p.id), ['bean']);
  assert.ok(g[3].items.some((p) => p.id === 'machu'));
});

test('grouping by category and by vibe; a place with two vibes appears in both', () => {
  const { amGroup } = loadLogic();
  const kinds = amGroup(fixture, 'kind');
  assert.deepEqual(kinds.map((x) => x.key), ['park', 'wonder', 'landmark', 'monument', 'historic']);
  assert.deepEqual(kinds[0].items.map((p) => p.id), ['banff', 'canyon']);
  const vibes = amGroup(fixture, 'vibe');
  const ids = (k) => vibes.find((x) => x.key === k).items.map((p) => p.id);
  assert.ok(ids('history').includes('machu') && ids('adventure').includes('machu'));
  assert.equal(vibes.find((x) => x.key === 'romantic'), undefined, 'empty groups are dropped');
});

test('amFilter: every search word must match; accents and case are ignored; state, country, vibe and kind are searchable', () => {
  const { amFilter } = loadLogic();
  const ids = (f) => amFilter(fixture, f).map((p) => p.id).sort();
  assert.deepEqual(ids({ q: 'chichen itza' }), ['chichen']);
  assert.deepEqual(ids({ q: 'ARIZONA' }), ['canyon']);
  assert.deepEqual(ids({ q: 'bean' }), ['bean']);
  assert.deepEqual(ids({ q: 'peru' }), ['machu']);
  assert.deepEqual(ids({ q: 'chicago' }), ['bean'], 'nearby town');
  assert.deepEqual(ids({ q: 'national parks' }), ['banff', 'canyon'], 'category label');
  assert.deepEqual(ids({ q: 'history mexico' }), ['chichen']);
  assert.deepEqual(ids({ q: 'zzz' }), []);
  assert.equal(amFilter(fixture, { q: '   ' }).length, fixture.length);
});

test('amFilter: vibe, category and region filters combine with Bucket List Only and Hide Been There', () => {
  const { amFilter } = loadLogic();
  const marks = { been: ['canyon', 'liberty'], bucket: ['machu', 'canyon'] };
  const ids = (f) => amFilter(fixture, f, marks).map((p) => p.id).sort();
  assert.deepEqual(ids({ vibe: 'epic-nature' }), ['banff', 'canyon', 'niagara-us']);
  assert.deepEqual(ids({ kind: 'historic' }), ['alamo', 'chichen', 'machu']);
  assert.deepEqual(ids({ region: 'south' }), ['machu']);
  assert.deepEqual(ids({ region: 'us', kind: 'park' }), ['canyon']);
  assert.deepEqual(ids({ bucketOnly: true }), ['canyon', 'machu']);
  assert.deepEqual(ids({ bucketOnly: true, hideBeen: true }), ['machu']);
  assert.equal(ids({ hideBeen: true }).length, fixture.length - 2);
});

test('state filter: keyed by country and state, listed by country, narrowed by region', () => {
  const { amFilter, amStates, amStateKey } = loadLogic();
  const georgiaUS = P('ga-us', { region: 'Georgia', lat: 33.7, lng: -84.4 });
  const all = fixture.concat([georgiaUS]);
  assert.equal(amStateKey(georgiaUS), 'United States|Georgia');
  assert.deepEqual(amFilter(all, { state: 'United States|Arizona' }).map((p) => p.id), ['canyon']);
  assert.deepEqual(amFilter(all, { state: 'United States|New York' }).map((p) => p.id).sort(), ['liberty', 'niagara-us']);
  assert.deepEqual(amFilter(all, { state: 'United States|Arizona', kind: 'historic' }), []);
  const groups = amStates(all);
  assert.deepEqual(groups.map((g) => g.country), ['United States', 'Canada', 'Mexico', 'Peru']);
  assert.deepEqual(groups[0].states.map((s) => s.label), ['Arizona', 'Georgia', 'Illinois', 'New York', 'Texas']);
  assert.deepEqual(groups[0].states.find((s) => s.label === 'New York'), { key: 'United States|New York', label: 'New York', count: 2 });
  assert.deepEqual(amStates(all, 'south').map((g) => g.country), ['Peru']);
  assert.deepEqual(amStates(all, 'south')[0].states, [{ key: 'Peru|Cusco', label: 'Cusco', count: 1 }]);
});

test('amRegionOf knows every country the data checker allows, and nothing else', () => {
  const { amRegionOf, AM_REGIONS } = loadLogic();
  assert.equal(amRegionOf('Peru').key, 'south');
  assert.equal(amRegionOf('Bermuda').key, 'caribbean');
  assert.equal(amRegionOf('Atlantis'), null);
  const all = AM_REGIONS.flatMap((r) => r.countries);
  assert.equal(new Set(all).size, all.length, 'a country is listed twice');
});

test('reconcile v2 → v3: adds Iconic Americas marks, keeps NYC marks, drops unknown and duplicate ids', () => {
  const { reconcile, SEED } = loadLogic();
  const am = [{ id: 'grand-canyon' }, { id: 'machu-picchu' }];
  const v2 = reconcile({ schemaVersion: 2, visited: ['statue-of-liberty'], plan: [], customItems: [] }, SEED, {}, am);
  assert.equal(v2.schemaVersion, 4);
  assert.deepEqual(v2.visited, ['statue-of-liberty']);
  assert.deepEqual(v2.americas, { been: [], bucket: [] });
  const v3 = reconcile({ schemaVersion: 3, visited: [], plan: [], customItems: [],
    americas: { been: ['grand-canyon', 'grand-canyon', 'gone'], bucket: ['machu-picchu', 7] } }, SEED, {}, am);
  assert.deepEqual(v3.americas, { been: ['grand-canyon'], bucket: ['machu-picchu'] });
  const junk = reconcile({ visited: [], plan: [], customItems: [], americas: 'nope' }, SEED, {}, am);
  assert.deepEqual(junk.americas, { been: [], bucket: [] });
});

test('makeStore keeps Iconic Americas marks across a save and reload', () => {
  const { makeStore, SEED, AMERICAS } = loadLogic();
  const data = {};
  const storage = { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
  const s1 = makeStore(storage);
  const st = s1.load(SEED, {});
  assert.deepEqual(st.americas, { been: [], bucket: [] });
  st.americas.been.push(AMERICAS[0].id);
  s1.save(st);
  assert.deepEqual(makeStore(storage).load(SEED, {}).americas.been, [AMERICAS[0].id]);
});

test('photo URLs: lead image by exact title (500px, redirects followed), search fallback, and the article link', () => {
  const { amTitleUrl, amSearchUrl, amArticleUrl } = loadLogic();
  const t = amTitleUrl('Chichén Itzá');
  assert.ok(t.startsWith('https://en.wikipedia.org/w/api.php?'));
  assert.ok(t.includes('origin=*') && t.includes('redirects=1') && t.includes('prop=pageimages') && t.includes('pithumbsize=500'));
  assert.ok(t.endsWith('titles=Chich%C3%A9n%20Itz%C3%A1'));
  assert.ok(amTitleUrl('AC/DC').endsWith('titles=AC%2FDC'));
  const s = amSearchUrl('Cloud Gate Illinois');
  assert.ok(s.startsWith('https://en.wikipedia.org/w/api.php?'));
  assert.ok(s.includes('origin=*') && s.endsWith('gsrsearch=Cloud%20Gate%20Illinois'));
  assert.equal(amArticleUrl('Old Faithful'), 'https://en.wikipedia.org/wiki/Old_Faithful');
});

test('amPickThumb accepts the thumb.wikimedia.org host Wikipedia now returns (real response shape)', () => {
  const { amPickThumb, isWikimediaImage } = loadLogic();
  // Captured from en.wikipedia.org on 2026-12-01: photos now come from thumb.wikimedia.org.
  const real = { batchcomplete: '', query: { pages: { 46989: { pageid: 46989, ns: 0, title: 'Grand Canyon', thumbnail: {
    source: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/Canyon_River_Tree_%28165872763%29.jpeg/500px-Canyon_River_Tree_%28165872763%29.jpeg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    width: 500, height: 321 } } } } };
  assert.equal(amPickThumb(real), real.query.pages[46989].thumbnail.source);
  assert.equal(amPickThumb({ type: 'standard', thumbnail: { source: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/aa/X.jpg/330px-X.jpg' } }) !== null, true);
  assert.equal(amPickThumb({ query: { pages: { '-1': { ns: 0, title: 'Nope', missing: '' } } } }), null, 'missing article');
  assert.equal(isWikimediaImage('https://upload.wikimedia.org/a.jpg'), true);
  assert.equal(isWikimediaImage('https://thumb.wikimedia.org/a.jpg'), true);
  assert.equal(isWikimediaImage('https://thumb.wikimedia.org.evil.example/a.jpg'), false);
  assert.equal(isWikimediaImage('https://evilwikimedia.org/a.jpg'), false);
  assert.equal(isWikimediaImage('http://thumb.wikimedia.org/a.jpg'), false);
});

test('amPickThumb reads summary and search responses and accepts only Wikimedia image URLs', () => {
  const { amPickThumb } = loadLogic();
  const img = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/X.jpg/330px-X.jpg';
  assert.equal(amPickThumb({ type: 'standard', thumbnail: { source: img } }), img);
  assert.equal(amPickThumb({ type: 'disambiguation', thumbnail: { source: img } }), null);
  assert.equal(amPickThumb({ type: 'standard' }), null);
  assert.equal(amPickThumb({ thumbnail: { source: 'https://evil.example/x.jpg' } }), null);
  assert.equal(amPickThumb({ thumbnail: { source: 'javascript:alert(1)' } }), null);
  assert.equal(amPickThumb({ query: { pages: { 12: { index: 2 }, 34: { index: 1, thumbnail: { source: img } } } } }), img);
  assert.equal(amPickThumb({ query: { pages: { 12: { index: 1 } } } }), null);
  assert.equal(amPickThumb(null), null);
  assert.equal(amPickThumb('nope'), null);
});

test('makePhotoCache remembers photos and "no photo", survives reloads, and works when storage throws', () => {
  const { makePhotoCache } = loadLogic();
  const data = {};
  const storage = { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
  const c = makePhotoCache(storage);
  assert.equal(c.get('Grand Canyon'), undefined);
  c.set('Grand Canyon', 'https://upload.wikimedia.org/a.jpg');
  c.set('Nowhere', null);
  const again = makePhotoCache(storage);
  assert.equal(again.get('Grand Canyon'), 'https://upload.wikimedia.org/a.jpg');
  assert.equal(again.get('Nowhere'), null);
  assert.equal(again.get('constructor'), undefined, 'prototype keys are not cache hits');
  const broken = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
  const mem = makePhotoCache(broken);
  mem.set('A', 'https://upload.wikimedia.org/b.jpg');
  assert.equal(mem.get('A'), 'https://upload.wikimedia.org/b.jpg');
  const bad = makePhotoCache({ getItem: () => '{not json', setItem: () => {} });
  assert.equal(bad.get('A'), undefined);
  assert.equal(makePhotoCache(null).get('A'), undefined);
});

test('makePhotoCache batches writes, flushes on demand, and refuses non-Wikimedia URLs (even from an edited cache)', () => {
  const { makePhotoCache } = loadLogic();
  const data = {};
  let writes = 0;
  const storage = { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { writes++; data[k] = v; } };
  const jobs = [];
  const c = makePhotoCache(storage, null, (fn) => jobs.push(fn));
  for (let i = 0; i < 50; i++) c.set('T' + i, 'https://upload.wikimedia.org/' + i + '.jpg');
  assert.equal(writes, 0, 'nothing written until the batch runs');
  assert.equal(jobs.length, 1, 'one batch scheduled for many sets');
  jobs[0]();
  assert.equal(writes, 1);
  c.set('Evil', 'https://evil.example/x.jpg');
  assert.equal(c.get('Evil'), null);
  c.flush();
  assert.equal(writes, 2);
  c.flush();
  assert.equal(writes, 2, 'flush with nothing pending is a no-op');
  data['nyc-todo:americas-img:v2'] = JSON.stringify({ A: 'javascript:alert(1)', B: 'https://upload.wikimedia.org/b.jpg', C: null });
  const edited = makePhotoCache(storage);
  assert.equal(edited.get('A'), undefined);
  assert.equal(edited.get('B'), 'https://upload.wikimedia.org/b.jpg');
  assert.equal(edited.get('C'), null);
});

test('search fallback only accepts a hit whose article title names the place', () => {
  const { amPickThumb, amTitleMatches } = loadLogic();
  const img = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/aa/X.jpg/330px-X.jpg';
  const bean = { name: 'Cloud Gate (The Bean)', wiki: 'Cloud Gate' };
  assert.equal(amTitleMatches('Cloud Gate', bean), true);
  assert.equal(amTitleMatches('The Cloud Gate sculpture', bean), true);
  assert.equal(amTitleMatches('Chichén Itzá', { name: 'Chichen Itza', wiki: 'Chichen Itza' }), true);
  assert.equal(amTitleMatches('Millennium Park', bean), false);
  assert.equal(amTitleMatches('', bean), false);
  const hit = (title) => ({ query: { pages: { 1: { index: 1, title, thumbnail: { source: img } } } } });
  assert.equal(amPickThumb(hit('Cloud Gate'), bean), img);
  assert.equal(amPickThumb(hit('Chicago'), bean), null, 'a different article is not this place');
  assert.equal(amPickThumb({ thumbnail: { source: img } }, bean), img, 'summaries are already the right article');
});

test('batched lookups: up to 50 names per request, answers mapped back through normalized titles and redirects', () => {
  const { amTitleUrl, amCommonsFileUrl, amPickBatch } = loadLogic();
  const u = amTitleUrl(['Grand Canyon', 'Alamo Mission', 'Nope Nope']);
  assert.ok(u.includes('pilimit=3') && u.endsWith('titles=' + encodeURIComponent('Grand Canyon|Alamo Mission|Nope Nope')));
  assert.ok(amCommonsFileUrl(['A.jpg', 'B c.jpg']).endsWith('titles=' + encodeURIComponent('File:A.jpg|File:B c.jpg')));
  const img = (n) => 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/aa/' + n + '.jpg/500px-' + n + '.jpg';
  // Shape of a real batched response: normalization, a redirect, a page without a photo, a missing page.
  const res = { query: {
    normalized: [{ from: 'grand canyon', to: 'Grand canyon' }],
    redirects: [{ from: 'Grand canyon', to: 'Grand Canyon' }, { from: 'Alamo Mission', to: 'Alamo Mission in San Antonio' }],
    pages: {
      1: { title: 'Grand Canyon', thumbnail: { source: img('GC') } },
      2: { title: 'Alamo Mission in San Antonio', thumbnail: { source: img('Alamo') } },
      3: { title: 'Chrysler Building' },
      '-1': { title: 'Nope Nope', missing: '' },
      4: { title: 'File:A.jpg', imageinfo: [{ thumburl: img('A') }] },
      5: { title: 'Evil', thumbnail: { source: 'https://evil.example/x.jpg' } },
    } } };
  const out = amPickBatch(res, ['grand canyon', 'Alamo Mission', 'Chrysler Building', 'Nope Nope', 'File:A.jpg', 'Evil', 'Never Asked']);
  assert.equal(out['grand canyon'], img('GC'));
  assert.equal(out['Alamo Mission'], img('Alamo'));
  assert.equal(out['Chrysler Building'], null);
  assert.equal(out['Nope Nope'], null);
  assert.equal(out['File:A.jpg'], img('A'));
  assert.equal(out.Evil, null, 'only Wikimedia image hosts');
  assert.equal(out['Never Asked'], null);
  assert.deepEqual(Object.keys(amPickBatch(null, ['X'])), ['X']);
});

test('hand-picked Commons photos: file lookup URL, cache key, and reading imageinfo', () => {
  const { amCommonsFileUrl, amPhotoKey, amPickThumb, amPhotoCredit } = loadLogic();
  const u = amCommonsFileUrl('Chrysler Building - 05.jpg');
  assert.ok(u.startsWith('https://commons.wikimedia.org/w/api.php?') && u.includes('origin=*') && u.includes('prop=imageinfo') && u.includes('iiurlwidth=500'));
  assert.ok(u.endsWith('titles=File%3AChrysler%20Building%20-%2005.jpg'));
  assert.equal(amPhotoKey({ wiki: 'Chrysler Building', photo: 'Chrysler Building - 05.jpg' }), 'File:Chrysler Building - 05.jpg');
  assert.equal(amPhotoKey({ wiki: 'Grand Canyon' }), 'Grand Canyon');
  const thumb = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/71/Chrysler_Building_-_05.jpg/500px-Chrysler_Building_-_05.jpg';
  const res = { query: { pages: { 123: { ns: 6, title: 'File:Chrysler Building - 05.jpg', imageinfo: [{ thumburl: thumb, url: 'https://upload.wikimedia.org/x.jpg' }] } } } };
  assert.equal(amPickThumb(res), thumb);
  assert.equal(amPhotoCredit(thumb), 'https://commons.wikimedia.org/wiki/File:Chrysler_Building_-_05.jpg');
  assert.equal(amPickThumb({ query: { pages: { '-1': { ns: 6, title: 'File:Gone.jpg', missing: '' } } } }), null);
});

test('amPhotoCredit links a thumbnail to its file page (author and licence)', () => {
  const { amPhotoCredit } = loadLogic();
  assert.equal(amPhotoCredit('https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Grand_Canyon_view.jpg/330px-Grand_Canyon_view.jpg'),
    'https://commons.wikimedia.org/wiki/File:Grand_Canyon_view.jpg');
  assert.equal(amPhotoCredit('https://upload.wikimedia.org/wikipedia/en/thumb/1/12/Logo.png/250px-Logo.png'), 'https://en.wikipedia.org/wiki/File:Logo.png');
  assert.equal(amPhotoCredit('https://upload.wikimedia.org/wikipedia/commons/3/3f/Plain.jpg'), 'https://commons.wikimedia.org/wiki/File:Plain.jpg');
  assert.equal(amPhotoCredit('https://thumb.wikimedia.org/wikipedia/commons/thumb/3/31/Canyon_River_Tree_%28165872763%29.jpeg/500px-Canyon_River_Tree_%28165872763%29.jpeg?utm_source=en.wikipedia.org'),
    'https://commons.wikimedia.org/wiki/File:Canyon_River_Tree_%28165872763%29.jpeg');
  assert.equal(amPhotoCredit('https://evil.example/wikipedia/commons/thumb/a/ab/X.jpg'), null);
  assert.equal(amPhotoCredit(null), null);
});

test('amMapsUrl searches Google Maps for the place, its state and country', () => {
  const { amMapsUrl } = loadLogic();
  assert.equal(amMapsUrl(fixture[3]), 'https://www.google.com/maps/search/?api=1&query=Grand%20Canyon%2C%20Arizona%2C%20United%20States');
});
