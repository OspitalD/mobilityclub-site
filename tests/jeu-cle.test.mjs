// Clé à 79 € du lancement du jeu (07/12/2026) : horloge de 72 h posée par la 1re réponse d'un e-mail,
// prix décidé par le serveur (79 € avant la fin, 119 € après), jamais rallongée.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { stores, magasin } from './_kit-blobs-mock.mjs';

process.env.PAYPAL_CLIENT_ID = 'id';
process.env.PAYPAL_CLIENT_SECRET = 'secret';
process.env.RESEND_API_KEY = 're_test';
const lib = await import('../netlify/lib/jeu-lancement.js');
const { handler } = await import('../netlify/functions/jeu-cle.js');

const T0 = Date.parse('2026-12-08T10:00:00Z');
const H = 60 * 60 * 1000;
const commandes = [];
const mails = [];
let captureMontant = '79.00';
let captureCustom = null;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('https://api.resend.com/')) { mails.push(JSON.parse(opts.body)); return new Response('{"id":"m"}'); }
  if (u.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 't' }), { status: 200 });
  if (u.endsWith('/capture')) {
    return new Response(JSON.stringify({
      status: 'COMPLETED',
      payer: { email_address: 'payeur@example.com' },
      purchase_units: [{ payments: { captures: [{ id: 'CAP-J1', status: 'COMPLETED', custom_id: captureCustom, amount: { value: captureMontant, currency_code: 'EUR' } }] } }],
    }), { status: 201 });
  }
  const body = JSON.parse(opts.body || '{}');
  commandes.push(body.purchase_units?.[0]);
  return new Response(JSON.stringify({ id: 'ORDERJEU123', links: [{ rel: 'payer-action', href: 'https://paypal.test/ok' }] }), { status: 201 });
};

const poster = (body) => handler({ httpMethod: 'POST', body: JSON.stringify(body) }).then((r) => ({ status: r.statusCode, d: JSON.parse(r.body) }));
const lire = (t) => handler({ httpMethod: 'GET', queryStringParameters: { t } }).then((r) => ({ status: r.statusCode, d: JSON.parse(r.body) }));
const a = (n) => mock.timers.enable({ apis: ['Date'], now: n });
const reset = () => { stores.clear(); commandes.length = 0; mails.length = 0; mock.timers.reset(); };
const REP = { prenom: 'Léa', email: 'Lea@Example.com ', q1: 'Je zappe', q2: 'Un rappel' };
const jetonDe = (email) => cleDe(email).jeton;
const cleDe = (email) => { const e = magasin(lib.STORE).get(`${lib.PREFIX_CLE}${lib.empreinte(email)}`); return e.kind === 'json' ? e.v : JSON.parse(String(e.v)); };

test('inscription : horloge de 72 h, mail avec le lien personnel', async () => {
  reset(); a(T0);
  const r = await poster({ action: 'inscrire', ...REP });
  assert.deepEqual(r.d, { ok: true, sent: true });
  const cle = cleDe('lea@example.com');
  assert.equal(Date.parse(cle.fin) - T0, 72 * H);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to[0], 'lea@example.com');
  assert.match(mails[0].html, new RegExp(`/jeu-cle\\?t=${cle.jeton}`));
  assert.doesNotMatch(mails[0].html, /−|barr/);
});

test('répondre de nouveau ne rallonge jamais l\'horloge ni ne change le jeton', async () => {
  reset(); a(T0);
  await poster({ action: 'inscrire', ...REP });
  const avant = cleDe('lea@example.com');
  mock.timers.setTime(T0 + 70 * H);
  const r = await poster({ action: 'inscrire', ...REP, q1: 'autre' });
  assert.deepEqual(r.d, { ok: true, sent: true });
  const apres = cleDe('lea@example.com');
  assert.equal(apres.fin, avant.fin);
  assert.equal(apres.jeton, avant.jeton);
  assert.equal(apres.reponses.length, 2);
});

test('GET : 79 € avant la fin, 119 € après (heure du serveur)', async () => {
  reset(); a(T0);
  await poster({ action: 'inscrire', ...REP });
  const t = jetonDe('lea@example.com');
  let g = await lire(t);
  assert.equal(g.d.prix, 79);
  assert.equal(g.d.prenom, 'Léa');
  mock.timers.setTime(T0 + 72 * H - 1000);
  assert.equal((await lire(t)).d.prix, 79);
  mock.timers.setTime(T0 + 72 * H + 1000);
  g = await lire(t);
  assert.equal(g.d.prix, 119);
  assert.equal((await lire('x'.repeat(32))).status, 404);
});

test('create : commande à 79 € pendant l\'horloge, 119 € après, custom_id MC-JEU-<prix>', async () => {
  reset(); a(T0);
  await poster({ action: 'inscrire', ...REP });
  const t = jetonDe('lea@example.com');
  const c = await poster({ action: 'create', t, renonciation: true });
  assert.equal(c.status, 201);
  assert.equal(commandes.at(-1).amount.value, '79.00');
  assert.match(commandes.at(-1).custom_id, /^MC-JEU-79-/);
  assert.equal(commandes.at(-1).items[0].name, 'Mobility Club — Le jeu + Habitude, à vie');
  mock.timers.setTime(T0 + 72 * H + 2 * 60 * 1000);
  await poster({ action: 'create', t, renonciation: true });
  assert.equal(commandes.at(-1).amount.value, '119.00');
  assert.match(commandes.at(-1).custom_id, /^MC-JEU-119-/);
});

test('create refuse un jeton inconnu et l\'absence de renonciation, sans rien créer chez PayPal', async () => {
  reset(); a(T0);
  assert.equal((await poster({ action: 'create', t: 'A'.repeat(32), renonciation: true })).status, 404);
  assert.equal((await poster({ action: 'create', t: 'pas-un-jeton', renonciation: true })).status, 404);
  await poster({ action: 'inscrire', ...REP });
  assert.equal((await poster({ action: 'create', t: jetonDe('lea@example.com') })).status, 400);
  assert.equal(commandes.length, 0);
});

test('capture : montant conforme au custom_id → vente enregistrée ; montant inattendu → 409', async () => {
  reset(); a(T0);
  await poster({ action: 'inscrire', ...REP });
  await poster({ action: 'create', t: jetonDe('lea@example.com'), renonciation: true });
  captureCustom = commandes.at(-1).custom_id;
  captureMontant = '79.00';
  const ok = await poster({ action: 'capture', order_id: 'ORDERJEU123' });
  assert.equal(ok.status, 200);
  assert.equal(magasin(lib.STORE).get(`${lib.PREFIX_VENTE}CAP-J1`).v.prix, 79);
  magasin(lib.STORE).delete(`${lib.PREFIX_VENTE}CAP-J1`);
  captureMontant = '40.00';
  assert.equal((await poster({ action: 'capture', order_id: 'ORDERJEU123' })).status, 409);
  assert.equal((await poster({ action: 'capture', order_id: 'INCONNUE123' })).status, 404);
});

test('connexion rapide : même réponse pour un e-mail inconnu, lien renvoyé à un inscrit (pas plus d\'1 mail / 2 min)', async () => {
  reset(); a(T0);
  assert.deepEqual((await poster({ action: 'connexion', email: 'inconnu@example.com' })).d, { ok: true, sent: true });
  assert.equal(mails.length, 0);
  await poster({ action: 'inscrire', ...REP });
  assert.equal(mails.length, 1);
  await poster({ action: 'connexion', email: 'lea@example.com' });
  assert.equal(mails.length, 1);
  mock.timers.setTime(T0 + 3 * 60 * 1000);
  await poster({ action: 'connexion', email: 'LEA@example.com' });
  assert.equal(mails.length, 2);
});

test('inscription invalide → 400, rien d\'enregistré', async () => {
  reset(); a(T0);
  assert.equal((await poster({ action: 'inscrire', ...REP, email: 'pas-un-mail' })).status, 400);
  assert.equal((await poster({ action: 'inscrire', ...REP, q2: '  ' })).status, 400);
  assert.equal(magasin(lib.STORE).size, 0);
});

// ── Illimité juste après la clé : 350 € moins ce qui vient d'être payé, 10 min, une seule fois ─────
const payerCle = async (decalage = 0) => {
  await poster({ action: 'inscrire', ...REP });
  if (decalage) mock.timers.setTime(Date.now() + decalage);
  await poster({ action: 'create', t: jetonDe('lea@example.com'), renonciation: true });
  captureCustom = commandes.at(-1).custom_id;
  captureMontant = commandes.at(-1).amount.value;
  const r = await poster({ action: 'capture', order_id: 'ORDERJEU123' });
  assert.equal(r.status, 200);
  assert.match(r.d.illimite, lib.JETON_RE);
  return r.d.illimite;
};
const payerIllim = async (u) => {
  const c = await poster({ action: 'create_illimite', u, renonciation: true });
  return c;
};

test('Illimité après 79 € : 271 €, custom_id MC-JEU-ILLIM-271, horloge de 10 min posée une seule fois', async () => {
  reset(); a(T0);
  const u = await payerCle();
  const o = await poster({ action: 'illimite', u });
  assert.equal(o.status, 200);
  assert.equal(o.d.reste, 271);
  assert.equal(o.d.deja_paye, 79);
  assert.equal(Date.parse(o.d.expire_at) - T0, 10 * 60 * 1000);
  mock.timers.setTime(T0 + 5 * 60 * 1000);
  assert.equal((await poster({ action: 'illimite', u })).d.expire_at, o.d.expire_at);
  const c = await payerIllim(u);
  assert.equal(c.status, 201);
  assert.equal(c.d.prix, 271);
  assert.equal(commandes.at(-1).amount.value, '271.00');
  assert.match(commandes.at(-1).custom_id, /^MC-JEU-ILLIM-271-/);
});

test('Illimité après 119 € : 231 €', async () => {
  reset(); a(T0);
  const u = await payerCle(73 * H);
  assert.equal(captureMontant, '119.00');
  const o = await poster({ action: 'illimite', u });
  assert.equal(o.d.reste, 231);
  await payerIllim(u);
  assert.equal(commandes.at(-1).amount.value, '231.00');
});

test('Illimité refusé après 10 min (+ 60 s de grâce), et sans ouverture préalable', async () => {
  reset(); a(T0);
  const u = await payerCle();
  assert.equal((await payerIllim(u)).status, 410);
  await poster({ action: 'illimite', u });
  mock.timers.setTime(T0 + 11 * 60 * 1000 + 1000);
  const n = commandes.length;
  assert.equal((await payerIllim(u)).status, 410);
  assert.equal((await poster({ action: 'illimite', u })).status, 410);
  assert.equal(commandes.length, n);
  assert.equal((await poster({ action: 'illimite', u: 'B'.repeat(32) })).status, 404);
});

test('un seul Illimité par vente jeu ; montant inattendu à la capture → 409', async () => {
  reset(); a(T0);
  const u = await payerCle();
  await poster({ action: 'illimite', u });
  await payerIllim(u);
  captureCustom = commandes.at(-1).custom_id;
  captureMontant = '79.00';
  assert.equal((await poster({ action: 'capture', order_id: 'ORDERJEU123' })).status, 409);
  captureMontant = '271.00';
  const ok = await poster({ action: 'capture', order_id: 'ORDERJEU123' });
  assert.equal(ok.status, 200);
  assert.equal(ok.d.illimite, true);
  assert.equal((await payerIllim(u)).status, 409);
  assert.equal((await poster({ action: 'illimite', u })).status, 409);
});

test('source : seule une étiquette propre est gardée', async () => {
  const { nettoyerSource } = await import('../netlify/lib/jeu-lancement.js');
  assert.equal(nettoyerSource('avent'), 'avent');
  assert.equal(nettoyerSource('AVENT'), 'avent');
  assert.equal(nettoyerSource('<script>'), null);
  assert.equal(nettoyerSource(''), null);
  assert.equal(nettoyerSource('a'.repeat(21)), null);
});
