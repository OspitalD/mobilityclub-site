import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const ROOT = process.env.ROOT || '/Users/damienospital/Projects/mc-worktrees/site-jeu-refonte';
const OUT = process.env.OUT || 'out';
const DIRS = (process.env.DIRS ?? '').split(',');
await import(ROOT + '/tests/_kit-blobs-mock.mjs');
process.env.PAYPAL_CLIENT_ID = 'id'; process.env.PAYPAL_CLIENT_SECRET = 'secret'; process.env.RESEND_API_KEY = 're_test';
const { handler } = await import(ROOT + '/netlify/functions/jeu-cle.js');
const { chromium } = await import('playwright');

const commandes = [];
const vraiFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 't' }), { status: 200 });
  if (u.includes('paypal')) { commandes.push(JSON.parse(opts.body || '{}')); return new Response(JSON.stringify({ id: 'O1', links: [{ rel: 'payer-action', href: 'https://paypal.test/ok' }] }), { status: 201 }); }
  return vraiFetch(url, opts);
};
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const srv = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  let f = join(ROOT, p); if (!extname(f) && existsSync(f + '.html')) f += '.html';
  if (!existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(readFileSync(f));
}).listen(0);
const BASE = `http://localhost:${srv.address().port}`;

const enHeure = async (t, fn) => { const r = Date.now; Date.now = () => t; try { return await fn(); } finally { Date.now = r; } };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] });
const CAS = [['15-12', '2026-12-15T10:30:00+01:00', 79], ['17-12', '2026-12-17T00:01:00+01:00', 119]];
const TAILLES = [['1366', 1366, 768], ['375', 375, 812], ['320', 320, 568]];
const n = (s) => s.replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();
for (const dir of DIRS) for (const [nom, iso, prix] of CAS) for (const [tn, w, h] of TAILLES) {
  test(`/jeu${dir ? '?dir=' + dir : ''} ${nom} ${tn}px`, async () => {
    const T = Date.parse(iso);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    const page = await ctx.newPage(); await page.clock.install({ time: T });
    await page.route('**/.netlify/functions/jeu-cle**', async (route) => {
      const rq = route.request(); const u = new URL(rq.url());
      const r = await enHeure(T, () => handler({ httpMethod: rq.method(), queryStringParameters: Object.fromEntries(u.searchParams), body: rq.postData() || '' }));
      await route.fulfill({ status: r.statusCode, contentType: 'application/json', body: r.body });
    });
    await page.route('https://paypal.test/**', (r) => r.fulfill({ contentType: 'text/html', body: '<h1>PayPal (simulé)</h1>' }));
    const erreurs = []; page.on('pageerror', (e) => erreurs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
    await page.goto(BASE + '/jeu' + (dir ? '?dir=' + dir : '')); await page.waitForTimeout(1500);
    const etat = await page.evaluate(() => {
      const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent || e.getClientRects().length).map((e) => e.innerText);
      return { dir: document.documentElement.dataset.dir, periode: document.documentElement.dataset.periode, cle: vis('.cle').length, prixHeros: vis('main .h-prix .prix'), prixA: vis('.dernier-appel .h-prix .prix'),
        titreA: vis('#t-dernier span'), boutons: vis('#acheter, #acheter-2'), debord: document.documentElement.scrollWidth - innerWidth,
        faq: [...document.querySelectorAll('.faq li b')].map((b) => b.innerText) };
    });
    console.log(`\n[${dir || '-'} ${nom} ${tn}] ${JSON.stringify({ ...etat, faq: etat.faq.map((q) => q.slice(0, 28)) })}`);
    assert.deepEqual(erreurs, []);
    assert.equal(etat.debord, 0, 'pas de débordement horizontal');
    if (dir) assert.equal(etat.dir, dir, 'direction posée');
    assert.equal(etat.cle, 0, '« Clé : 79 € » invisible');
    assert.deepEqual(etat.prixHeros.map(n), [`${prix} €`]); assert.deepEqual(etat.prixA.map(n), [`${prix} €`]);
    assert.equal(etat.titreA.length, 1);
    if (prix === 79) assert.match(n(etat.titreA[0]), /Mercredi 16\/12 à 23 h 59/); else assert.doesNotMatch(etat.titreA[0], /\d/);
    assert.deepEqual(etat.boutons.map(n), [`Payer ${prix} € avec PayPal`, `Payer ${prix} € avec PayPal`]);
    // Captures par section
    for (const [cle, sel] of [['entete', 'main.heros-jeu'], ['B', 'section.probleme'], ['FAQ', 'section[aria-labelledby="t-faq"]'], ['A', 'section.dernier-appel']]) {
      await page.locator(sel).screenshot({ path: `${OUT}/e2e-${dir || 'pr62'}-${nom}-${tn}-${cle}.png` });
    }
    // Achat par le bouton du bas
    assert.equal(await page.locator('#acheter-2').isDisabled(), true);
    commandes.length = 0;
    await page.check('#renonce-achat-2');
    assert.equal(await page.locator('#acheter').isDisabled(), true, 'la case du bas ne débloque pas le bouton du haut');
    await page.click('#acheter-2'); await page.waitForURL('https://paypal.test/**');
    const pu = commandes.at(-1).purchase_units[0];
    console.log(`[${dir || '-'} ${nom} ${tn}] PAYPAL (bouton du bas): ${pu.amount.value} ${pu.custom_id.slice(0, 13)}`);
    assert.equal(pu.amount.value, prix.toFixed(2));
    await ctx.close();
  });
}
for (const dir of DIRS) test(`${dir || 'pr62'} : page ouverte le 16/12 à 23 h 59, le dernier appel passe seul à 119 € à minuit`, async () => {
  let T = Date.parse('2026-12-16T23:59:30+01:00');
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage(); await page.clock.install({ time: T });
  await page.route('**/.netlify/functions/jeu-cle**', async (route) => {
    const rq = route.request(); const u = new URL(rq.url());
    const r = await enHeure(T, () => handler({ httpMethod: rq.method(), queryStringParameters: Object.fromEntries(u.searchParams), body: rq.postData() || '' }));
    await route.fulfill({ status: r.statusCode, contentType: 'application/json', body: r.body });
  });
  await page.goto(BASE + '/jeu' + (dir ? '?dir=' + dir : '')); await page.waitForTimeout(400);
  T += 120000; await page.clock.fastForward('02:00'); await page.waitForTimeout(600);
  const b = n(await page.locator('#acheter-2').innerText()); const h = n(await page.locator('#acheter').innerText()); assert.equal(h, 'Payer 119 € avec PayPal'); const t = n(await page.locator('#t-dernier').innerText());
  console.log(`[minuit] bas : ${b} | titre : ${t}`);
  assert.equal(b, 'Payer 119 € avec PayPal'); assert.doesNotMatch(t, /\d/);
  await ctx.close();
});
for (const dir of DIRS) for (const [tn, w, h] of TAILLES) test(`/jeu${dir ? '?dir=' + dir : ''} mouvement réduit ${tn}px : lisible, prix et boutons visibles, aucune erreur`, async () => {
  const T = Date.parse('2026-12-15T10:30:00+01:00');
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, reducedMotion: 'reduce' });
  const page = await ctx.newPage(); await page.clock.install({ time: T });
  await page.route('**/.netlify/functions/jeu-cle**', async (route) => {
    const rq = route.request(); const u = new URL(rq.url());
    const r = await enHeure(T, () => handler({ httpMethod: rq.method(), queryStringParameters: Object.fromEntries(u.searchParams), body: rq.postData() || '' }));
    await route.fulfill({ status: r.statusCode, contentType: 'application/json', body: r.body });
  });
  const erreurs = []; page.on('pageerror', (e) => erreurs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.goto(BASE + '/jeu' + (dir ? '?dir=' + dir : '')); await page.waitForTimeout(1200);
  const e = await page.evaluate(() => {
    const vis = (s) => [...document.querySelectorAll(s)].filter((x) => x.offsetParent || x.getClientRects().length);
    const op = (el) => { let o = 1; for (let x = el; x; x = x.parentElement) o *= +getComputedStyle(x).opacity; return o; };
    const cibles = vis('h1, h2, .prix, #acheter, #acheter-2, .faq b');
    return { debord: document.documentElement.scrollWidth - innerWidth, min: Math.min(...cibles.map(op)), n: cibles.length, h1: document.querySelector('h1').getBoundingClientRect().top };
  });
  await page.screenshot({ path: `${OUT}/reduit-${dir}-${tn}.png` });
  console.log(`[réduit ${dir} ${tn}] ${JSON.stringify(e)}`);
  assert.deepEqual(erreurs, []); assert.equal(e.debord, 0); assert.ok(e.min > 0.99, 'textes pleinement opaques'); assert.ok(e.n > 10); assert.ok(e.h1 >= 0 && e.h1 < h);
  await ctx.close();
});
test('fin', async () => { await browser.close(); srv.close(); });
