// Le site refait (22/12/2026) : quatre portes, pas de prix trop tôt, liens vivants, paiement au bon prix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import './_kit-blobs-mock.mjs';
const { periode, prixIllimite, prixPublic } = await import('../netlify/lib/jeu-lancement.js');
const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const la = (f) => existsSync(new URL(`../${f}`, import.meta.url));
const PAGES = ['index.html', 'gratuit.html', 'inscription.html', 'avis.html', 'demo/index.html'];

test('accueil : exactement quatre portes', () => assert.deepEqual([...lire('index.html').matchAll(/data-porte="(\w+)"/g)].map((m) => m[1]), ['gratuit', 'demo', 'inscription', 'youtube']));
test('aucun prix avant la page du jeu, jamais de prix barré ni de « jours d’essai »', () => {
  for (const f of PAGES) {
    const s = lire(f); assert.doesNotMatch(s, /<s>|<del>|line-through|réduction|au lieu de|jours d.essai|[−-]\s?40\s?€/i, f);
    if (f !== 'demo/index.html') assert.doesNotMatch(s, /\d\s*(&nbsp;)?€/, f);
  }
  const d = lire('demo/index.html'); assert.doesNotMatch(d.slice(d.indexOf('<body'), d.indexOf('class="jeu"')), /€/);
});
test('tous les liens et fichiers locaux existent', () => {
  for (const f of PAGES) for (const [, u] of lire(f).matchAll(/(?:href|src|data-ferme|data-ouvre|data-fini)="(\/[^"#?]*)/g)) {
    if (u === '/') continue; const p = u.slice(1); assert.ok(la(p) && !p.endsWith('/') || la(`${p}.html`) || la(`${p}index.html`), `${f} → ${u}`);
  }
});
test('paiement : prix affichés = prix du serveur, case de renonciation, garantie et CGV', () => {
  const now = Date.now(); assert.equal(periode(now), 'ferme');
  const s = lire('demo/index.html'); const achat = s.slice(s.indexOf('class="achat"'), s.indexOf('</section>', s.indexOf('class="achat"')));
  assert.match(achat, new RegExp(`data-acheter="acheter">Payer ${Number(prixPublic(now))}&nbsp;€`)); assert.match(achat, new RegExp(`data-acheter="acheter_illimite">Payer ${Number(prixIllimite(now))}&nbsp;€`));
  assert.match(achat, /id="accord"/); assert.match(achat, /renonce au délai légal/); assert.match(achat, /remboursé 14&nbsp;jours/); assert.match(achat, /href="\/cgv-jeu"/);
});
test('rien de la maquette ne reste', () => { for (const f of [...PAGES, 'demo/demo.js']) assert.doesNotMatch(lire(f), /claude|_blob|\.dc\.html|support\.js/i, f); });

test('la librairie ouvre l’app, jamais l’ancien minuteur, et la page et le mail disent la même chose', async () => {
  const lib = await import('../netlify/lib/liste-mail.js');
  const page = lire('gratuit.html');
  assert.equal(lib.LIBRAIRIE, 'https://app.mobilityclub.co/?vers=librairie');
  assert.ok(page.includes(`href="${lib.LIBRAIRIE}"`));
  for (const t of [page, lib.mailLibrairie('a@b.fr').html]) { assert.ok(!/mobilitytimer|\b130\b/.test(t)); assert.match(t, /plus de 200 exercices/i); }
});

test('le lien de la bio : /bio mène à l’accueil avec une source que la page et le serveur connaissent', () => {
  const toml = lire('netlify.toml'); for (const de of ['/bio', '/bio/']) assert.ok(toml.includes(`from = "${de}"\n  to = "/?de=bio"\n  status = 302`), de);
  for (const f of ['assets/site/site.js', 'netlify/functions/track-site-event.js']) assert.match(lire(f), /SOURCES = (new Set\()?\['bio'\]/, f);
});
