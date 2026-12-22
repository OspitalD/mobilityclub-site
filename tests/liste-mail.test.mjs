// Champs mail du site refait (22/12/2026) : inscription, consentement, mail de la librairie, versement dans Eden.
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stores, magasin } from './_kit-blobs-mock.mjs';

process.env.RESEND_API_KEY = 're_test';
const lib = await import('../netlify/lib/liste-mail.js');
const { default: handler, config } = await import('../netlify/functions/liste-mail.js');
const mails = []; let panne = false;
globalThis.fetch = async (u, o) => { assert.match(String(u), /^https:\/\/api\.resend\.com\//); if (panne) return new Response('{}', { status: 500 }); mails.push(JSON.parse(o.body)); return new Response('{"id":"m"}'); };
beforeEach(() => { stores.clear(); mails.length = 0; panne = false; });
const poster = async (b, method = 'POST') => { const r = await handler(new Request('https://x.test/api/liste-mail', { method, ...(method === 'POST' ? { body: typeof b === 'string' ? b : JSON.stringify(b) } : {}) })); return { s: r.status, d: await r.json() }; };
const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('chaque ressource inscrit la personne, avec la preuve du consentement', async () => {
  for (const source of ['bilan', 'librairie', 'exclusif']) assert.deepEqual((await poster({ email: ' Lea@Exemple.FR ', source })).s, 200);
  const { lot } = await lib.aVerser(lib.store());
  assert.deepEqual(lot.map((x) => x.email), Array(3).fill('lea@exemple.fr'));
  assert.deepEqual(new Set(lot.map((x) => x.tag)), new Set(Object.values(lib.SOURCES).map((x) => x.tag)));
});
test('le consentement gardé est le texte exact affiché sous chaque champ', () => {
  const pages = lire('gratuit.html') + lire('inscription.html');
  for (const [k, v] of Object.entries(lib.SOURCES)) { const f = pages.split(`data-liste="${k}"`)[1].split('</form>')[0]; assert.ok(f.includes(`<p class="note">${v.consentement}</p>`), k); }
});
test('seule la librairie envoie un mail, une fois par tranche de 10 min', async () => {
  assert.equal((await poster({ email: 'a@b.fr', source: 'bilan' })).d.mail, false); assert.equal(mails.length, 0);
  assert.equal((await poster({ email: 'a@b.fr', source: 'librairie' })).d.mail, true);
  assert.equal((await poster({ email: 'a@b.fr', source: 'librairie' })).d.mail, true);
  assert.equal(mails.length, 1); assert.ok(mails[0].html.includes(lib.LIBRAIRIE));
});
test('mail en panne : la personne est inscrite quand même, et la page ne promet pas de mail', async () => {
  panne = true; const r = await poster({ email: 'a@b.fr', source: 'librairie' });
  assert.deepEqual([r.s, r.d], [200, { ok: true, mail: false }]);
  assert.equal((await lib.aVerser(lib.store())).lot.length, 1);
});
test('refus : e-mail faux, ressource inconnue, robot, mauvais format', async () => {
  for (const email of ['', 'x', 'a@b', 'a b@c.fr', '<a@b.fr>', null, 'a@b.fr,c@d.fr']) assert.equal((await poster({ email, source: 'bilan' })).s, 400);
  for (const source of ['autre', 'constructor', undefined]) assert.equal((await poster({ email: 'a@b.fr', source })).s, 400);
  assert.equal((await poster({ email: 'a@b.fr', source: 'bilan', site: 'spam' })).s, 200);
  assert.equal((await poster('null')).s, 400); assert.equal((await poster('{')).s, 400); assert.equal((await poster('x'.repeat(2000))).s, 413); assert.equal((await poster(null, 'GET')).s, 405);
  assert.equal(magasin(lib.STORE).size, 0);
});
test('versement : 50 au plus, un contact marqué ne revient pas, une ressource de plus revient', async () => {
  const S = lib.store(); for (let i = 0; i < 53; i++) await lib.inscrire(S, { email: `m${i}@b.fr`, source: 'bilan' });
  const a = await lib.aVerser(S); assert.deepEqual([a.lot.length, a.reste], [50, 3]);
  assert.deepEqual(await lib.marquerVerses(S, [...a.lot.map((x) => x.ref), `${'0'.repeat(64)}/bilan`]), { marques: 50 });
  assert.equal((await lib.aVerser(S)).lot.length, 3);
  await lib.inscrire(S, { email: 'm0@b.fr', source: 'bilan' }); assert.equal((await lib.aVerser(S)).lot.length, 3);
  await lib.inscrire(S, { email: 'm0@b.fr', source: 'exclusif' }); assert.equal((await lib.aVerser(S)).lot.length, 4);
});
test('anti-abus : limite par adresse IP', () => { assert.equal(config.path, '/api/liste-mail'); assert.ok(config.rateLimit.windowLimit <= 10); });
