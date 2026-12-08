// Offrir le jeu (carte cadeau de Noël, 79 €, 07/12/2026) : prix serveur fermé après le 24/12 23 h 59 Paris,
// montant exact à la capture, code unique sans caractères ambigus, envoi planifié une seule fois, activation une
// seule fois, webhook MC-CADEAU idempotent qui n'ouvre aucun accès.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { stores, magasin } from './_kit-blobs-mock.mjs';

process.env.PAYPAL_CLIENT_ID = 'id';
process.env.PAYPAL_CLIENT_SECRET = 'secret';
process.env.PAYPAL_WEBHOOK_ID = 'wh';
process.env.RESEND_API_KEY = 're_test';
process.env.DASHBOARD_ADMIN_TOKEN = 'tok-dashboard';
process.env.JEU_ORIGIN = 'https://site.test';
const lib = await import('../netlify/lib/cadeau.js');
const { handler } = await import('../netlify/functions/offrir.js');
const { handler: webhook } = await import('../netlify/functions/paypal-to-skool.js');
const tache = (await import('../netlify/functions/offrir-envoi.js')).default;

const commandes = [];
const mails = [];
const provisions = [];
const ventesCadeau = [];
let captureMontant = '79.00';
let captureCustom = null;
let captureId = 'CAP-C1';
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('https://api.resend.com/')) { mails.push(JSON.parse(opts.body)); return new Response('{"id":"m"}'); }
  if (u.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 't' }), { status: 200 });
  if (u.endsWith('/verify-webhook-signature')) return new Response(JSON.stringify({ verification_status: 'SUCCESS' }), { status: 200 });
  if (u.includes('/admin-provision-user')) { provisions.push(JSON.parse(opts.body)); return new Response('{"ok":true}'); }
  if (u.includes('/admin-vente-cadeau')) { ventesCadeau.push(JSON.parse(opts.body)); return new Response('{"ok":true}'); }
  if (u.endsWith('/capture')) {
    return new Response(JSON.stringify({
      status: 'COMPLETED',
      purchase_units: [{ payments: { captures: [{ id: captureId, status: 'COMPLETED', custom_id: captureCustom, amount: { value: captureMontant, currency_code: 'EUR' } }] } }],
    }), { status: 201 });
  }
  if (u.includes('/v2/checkout/orders') && (opts.method || 'GET') === 'GET') return new Response('{}', { status: 404 });
  const body = JSON.parse(opts.body || '{}');
  commandes.push(body.purchase_units?.[0]);
  return new Response(JSON.stringify({ id: 'ORDERCADEAU1', links: [{ rel: 'payer-action', href: 'https://paypal.test/ok' }] }), { status: 201 });
};

const poster = (body) => handler({ httpMethod: 'POST', body: JSON.stringify(body) }).then((r) => ({ status: r.statusCode, d: JSON.parse(r.body) }));
const lire = (q) => handler({ httpMethod: 'GET', queryStringParameters: q }).then((r) => ({ status: r.statusCode, d: JSON.parse(r.body) }));
const a = (iso) => mock.timers.enable({ apis: ['Date'], now: Date.parse(iso) });
const reset = () => { stores.clear(); commandes.length = 0; mails.length = 0; provisions.length = 0; ventesCadeau.length = 0; captureId = 'CAP-C1'; captureMontant = '79.00'; mock.timers.reset(); };
const S = () => magasin(lib.STORE);
const val = (k) => { const e = S().get(k); return !e ? null : e.kind === 'json' ? e.v : JSON.parse(String(e.v)); };
const cadeaux = () => [...S().keys()].filter((k) => k.startsWith(lib.PREFIX_CADEAU));
const FORM = {
  action: 'create',
  acheteur_prenom: 'Hugo', acheteur_email: 'Hugo@Example.com',
  destinataire_prenom: 'Léa', destinataire_email: 'lea@example.com',
  mot: 'Joyeux Noël, on bouge ensemble.', renonciation: true,
};
const acheter = async (extra = {}) => {
  const c = await poster({ ...FORM, ...extra });
  assert.equal(c.status, 201);
  captureCustom = commandes.at(-1).custom_id;
  const r = await poster({ action: 'capture', order_id: 'ORDERCADEAU1' });
  assert.equal(r.status, 200);
  return r.d.code;
};
const evenement = (montant = '79.00', id = captureId) => ({
  id: 'WH-C1',
  event_type: 'PAYMENT.CAPTURE.COMPLETED',
  resource: { id, custom_id: captureCustom, amount: { value: montant, currency_code: 'EUR' }, supplementary_data: { related_ids: { order_id: 'ORDERCADEAU1' } } },
});
const HEADERS = { 'paypal-auth-algo': 'a', 'paypal-cert-url': 'c', 'paypal-transmission-id': 'i', 'paypal-transmission-sig': 's', 'paypal-transmission-time': 't' };
const appelWebhook = (ev) => webhook({ httpMethod: 'POST', headers: HEADERS, body: JSON.stringify(ev) }).then((r) => ({ status: r.statusCode, d: JSON.parse(r.body) }));

test('prix serveur : 79 € le 24/12 à 23 h 59 Paris, offre fermée (410) une seconde après minuit, sans rien créer chez PayPal', async () => {
  reset(); a('2026-12-24T22:59:30Z');
  assert.equal((await lire({ etat: '1' })).d.ouverte, true);
  const c = await poster(FORM);
  assert.equal(c.status, 201);
  assert.equal(c.d.prix, 79);
  assert.equal(commandes.at(-1).amount.value, '79.00');
  assert.match(commandes.at(-1).custom_id, /^MC-CADEAU-[0-9a-f-]{36}$/);
  mock.timers.setTime(Date.parse('2026-12-24T23:00:01Z'));
  const n = commandes.length;
  assert.equal((await poster(FORM)).status, 410);
  assert.equal((await lire({ etat: '1' })).d.ouverte, false);
  assert.equal(commandes.length, n);
});

test('formulaire : date par défaut le 24/12 à 8 h Paris ; date hors fenêtre, mot > 280 ou sans renonciation → 400', async () => {
  reset(); a('2026-12-10T12:00:00Z');
  await poster(FORM);
  assert.equal(val(`${lib.PREFIX_COMMANDE}ORDERCADEAU1`).envoi_at, '2026-12-24T07:00:00.000Z');
  for (const extra of [{ envoi: '2026-12-25' }, { envoi: '2026-12-09' }, { envoi: 'demain' }, { mot: 'x'.repeat(281) }, { renonciation: false }, { destinataire_email: 'pas-un-mail' }]) {
    assert.equal((await poster({ ...FORM, ...extra })).status, 400, JSON.stringify(extra).slice(0, 40));
  }
  assert.equal((await poster({ ...FORM, mot: 'é'.repeat(280), envoi: '2026-12-10' })).status, 201);
  assert.equal(lib.instantEnvoi('maintenant', Date.parse('2026-12-10T12:00:00Z')).envoi_at, '2026-12-10T12:00:00.000Z');
});

test('capture : montant faux → 409 et aucun cadeau ; 79,00 → code, mail acheteur avec PDF + lien carte, aucun accès ouvert', async () => {
  reset(); a('2026-12-10T12:00:00Z');
  await poster(FORM);
  captureCustom = commandes.at(-1).custom_id;
  captureMontant = '40.00';
  assert.equal((await poster({ action: 'capture', order_id: 'ORDERCADEAU1' })).status, 409);
  captureMontant = '79.01';
  assert.equal((await poster({ action: 'capture', order_id: 'ORDERCADEAU1' })).status, 409);
  assert.equal(cadeaux().length, 0);
  assert.equal(mails.length, 0);
  captureMontant = '79.00';
  const r = await poster({ action: 'capture', order_id: 'ORDERCADEAU1' });
  assert.equal(r.status, 200);
  assert.match(r.d.code, lib.CODE_RE);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to[0], 'hugo@example.com');
  assert.match(mails[0].html, new RegExp(`/carte-cadeau\\?c=${r.d.code}`));
  assert.doesNotMatch(mails[0].html, /−|barr/);
  assert.equal(mails[0].attachments.length, 1);
  assert.match(Buffer.from(mails[0].attachments[0].content, 'base64').subarray(0, 8).toString('latin1'), /^%PDF-1\.4/);
  assert.equal(provisions.length, 0);
  // Capture rejouée : même code, pas de second mail.
  assert.equal((await poster({ action: 'capture', order_id: 'ORDERCADEAU1' })).d.code, r.d.code);
  assert.equal(mails.length, 1);
  assert.equal(cadeaux().length, 1);
  const carte = await lire({ c: r.d.code.toLowerCase() });
  assert.equal(carte.d.destinataire, 'Léa');
  assert.equal(carte.d.utilise, false);
});

test('code cadeau : 8 caractères, sans 0/O/1/I, uniques', () => {
  const vus = new Set();
  for (let i = 0; i < 5000; i++) {
    const c = lib.nouveauCode();
    assert.match(c, /^[A-Z2-9]{8}$/);
    assert.doesNotMatch(c, /[0O1I]/);
    vus.add(c);
  }
  assert.equal(vus.size, 5000);
  assert.equal(lib.normaliserCode(' k7mx-3qpa '), 'K7MX3QPA');
});

test('envoi planifié : rien avant la date, puis UN seul mail au destinataire même si la tâche tourne deux fois (ou en même temps)', async () => {
  reset(); a('2026-12-10T12:00:00Z');
  const code = await acheter({ envoi: '2026-12-20' });
  assert.equal(mails.length, 1); // confirmation acheteur seulement
  mock.timers.setTime(Date.parse('2026-12-20T06:59:00Z'));
  await tache();
  assert.equal(mails.length, 1);
  mock.timers.setTime(Date.parse('2026-12-20T08:05:00Z'));
  await Promise.all([tache(), tache()]);
  await tache();
  const auDestinataire = mails.filter((m) => m.to[0] === 'lea@example.com');
  assert.equal(auDestinataire.length, 1);
  assert.equal(auDestinataire[0].subject, 'Hugo t’a offert le jeu');
  assert.match(auDestinataire[0].html, new RegExp(`/activer\\?c=${code}`));
  assert.match(auDestinataire[0].html, /on bouge ensemble/);
  assert.ok(val(`${lib.PREFIX_CADEAU}${code}`).envoye_at);
  assert.equal(S().has(`${lib.PREFIX_FILE}${code}`), false);
  assert.equal(provisions.length, 0);
});

test('envoi « maintenant » : parti dès la capture, la tâche ne le renvoie pas', async () => {
  reset(); a('2026-12-10T12:00:00Z');
  await acheter({ envoi: 'maintenant' });
  await tache();
  assert.equal(mails.filter((m) => m.to[0] === 'lea@example.com').length, 1);
});

test('activation : une seule fois ; accès ouvert comme MC-JEU (provision + mail « jeu ») ; code inconnu / déjà utilisé → message', async () => {
  reset(); a('2026-12-10T12:00:00Z');
  const code = await acheter();
  assert.equal((await poster({ action: 'activer', c: 'ZZZZZZZZ', email: 'lea@example.com' })).status, 404);
  assert.equal((await poster({ action: 'activer', c: 'pas-un-code', email: 'lea@example.com' })).status, 404);
  const ok = await poster({ action: 'activer', c: code, email: 'Lea@Example.com' });
  assert.equal(ok.status, 200);
  assert.equal(provisions.length, 1);
  assert.equal(provisions[0].email, 'lea@example.com');
  assert.equal(provisions[0].tier, 'programme');
  // Possessions (lot 2) : la vente rattachée est celle du PAIEMENT du cadeau (`cadeau:<capture>`), produit jeu.
  assert.equal(provisions[0].vente.id, 'cadeau:CAP-C1');
  assert.equal(provisions[0].vente.produit, 'jeu');
  assert.equal(provisions[0].vente.source, 'cadeau');
  assert.ok(!JSON.stringify(provisions[0].vente).includes('@'), 'jamais d\'e-mail dans la vente');
  assert.equal(mails.at(-1).subject, 'Bienvenue dans le jeu');
  assert.ok(magasin('acces_app').has(`cadeau-${code}`));
  const autre = await poster({ action: 'activer', c: code, email: 'voleur@example.com' });
  assert.equal(autre.status, 409);
  assert.equal(autre.d.meme_email, false);
  const memeEmail = await poster({ action: 'activer', c: code, email: 'lea@example.com' });
  assert.equal(memeEmail.status, 409);
  assert.equal(memeEmail.d.meme_email, true);
  assert.equal(provisions.length, 1);
  assert.equal((await lire({ c: code })).d.utilise, true);
  // Activé avant la date d'envoi : le mail au destinataire ne part plus.
  mock.timers.setTime(Date.parse('2026-12-24T09:00:00Z'));
  await tache();
  assert.equal(mails.filter((m) => m.to[0] === 'lea@example.com' && /offert/.test(m.subject)).length, 0);
});

test('activation simultanée par deux e-mails : un seul gagne', async () => {
  reset(); a('2026-12-10T12:00:00Z');
  const code = await acheter();
  const [x, y] = await Promise.all([
    poster({ action: 'activer', c: code, email: 'a@example.com' }),
    poster({ action: 'activer', c: code, email: 'b@example.com' }),
  ]);
  assert.deepEqual([x.status, y.status].sort(), [200, 409]);
  assert.equal(provisions.length, 1);
});

test('webhook MC-CADEAU : enregistre le cadeau une seule fois, même code que la capture, et n\'ouvre AUCUN accès', async () => {
  reset(); a('2026-12-10T12:00:00Z');
  // Webhook AVANT la capture côté page.
  await poster(FORM);
  captureCustom = commandes.at(-1).custom_id;
  const w1 = await appelWebhook(evenement());
  assert.equal(w1.status, 200);
  assert.equal(w1.d.cadeau, true);
  const w2 = await appelWebhook(evenement());
  assert.equal(w2.d.deja, true);
  // Possessions (lot 2) : la vente du cadeau part au registre de l'app dès le paiement, sans membre ni e-mail.
  assert.ok(ventesCadeau.length >= 1);
  assert.deepEqual(ventesCadeau[0].vente, { id: 'cadeau:CAP-C1', produit: 'cadeau-jeu', montant: 79, devise: 'EUR', source: 'cadeau', canal_id: captureCustom, paye_at: ventesCadeau[0].vente.paye_at });
  assert.equal(provisions.length, 0, 'aucun accès ouvert au paiement');
  assert.equal(cadeaux().length, 1);
  const code = val(`${lib.PREFIX_VENTE}CAP-C1`).code;
  assert.equal(mails.filter((m) => m.to[0] === 'hugo@example.com').length, 1);
  // La capture côté page arrive ensuite : même code, pas de second mail.
  const r = await poster({ action: 'capture', order_id: 'ORDERCADEAU1' });
  assert.equal(r.d.code, code);
  assert.equal(cadeaux().length, 1);
  assert.equal(mails.filter((m) => m.to[0] === 'hugo@example.com').length, 1);
  assert.equal(provisions.length, 0);
  assert.equal(magasin('acces_app').size, 0);
  assert.equal(magasin('lifetime_pass_2026').size, 0);
  // Montant faux : ignoré, rien d'écrit.
  const faux = await appelWebhook(evenement('40.00', 'CAP-C2'));
  assert.equal(faux.d.ignore, 'cadeau_montant');
  assert.equal(S().has(`${lib.PREFIX_VENTE}CAP-C2`), false);
});

test('possessions : capture côté page = vente cadeau écrite à l\'app même sans webhook ; app en panne → paiement quand même OK', async () => {
  reset(); a('2026-12-10T12:00:00Z');
  await acheter();
  assert.equal(ventesCadeau.length, 1, 'la capture côté page écrit la vente');
  assert.equal(ventesCadeau[0].vente.id, 'cadeau:CAP-C1');
  assert.equal(ventesCadeau[0].vente.produit, 'cadeau-jeu');
  reset(); a('2026-12-10T12:00:00Z');
  const fetchOk = globalThis.fetch;
  globalThis.fetch = async (url, opts) => (String(url).includes('/admin-vente-cadeau') ? new Response('ko', { status: 404 }) : fetchOk(url, opts));
  const code = await acheter();
  globalThis.fetch = fetchOk;
  assert.ok(code, 'le code cadeau est rendu malgré l\'app absente');
});

test('possessions : webhook cadeau avec app absente (404) → le mail de l\'acheteur part quand même, puis 500 pour rejouer', async () => {
  reset(); a('2026-12-10T12:00:00Z');
  await poster(FORM);
  captureCustom = commandes.at(-1).custom_id;
  const fetchOk = globalThis.fetch;
  globalThis.fetch = async (url, opts) => (String(url).includes('/admin-vente-cadeau') ? new Response('ko', { status: 404 }) : fetchOk(url, opts));
  const w = await appelWebhook(evenement());
  globalThis.fetch = fetchOk;
  assert.equal(w.status, 500);
  assert.equal(mails.filter((m) => m.to[0] === 'hugo@example.com').length, 1);
  const w2 = await appelWebhook(evenement());
  assert.equal(w2.status, 200);
  assert.equal(mails.filter((m) => m.to[0] === 'hugo@example.com').length, 1, 'pas de second mail au rejeu');
});
