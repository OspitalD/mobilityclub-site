// Page /testeur (30/12/2026) : le jeu au prix public, Salle offerte, places comptées par le serveur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stores, magasin } from './_kit-blobs-mock.mjs';
process.env.PAYPAL_CLIENT_ID = 'id'; process.env.PAYPAL_CLIENT_SECRET = 'secret';
const lib = await import('../netlify/lib/jeu-lancement.js');
const { handler } = await import('../netlify/functions/jeu-cle.js');
let n = 0, captures = 0; const commandes = new Map(); let derniere;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.endsWith('/v1/oauth2/token')) return Response.json({ access_token: 't' });
  const m = /orders\/(\w+)\/capture$/.exec(u);
  if (m) { captures++; const c = commandes.get(m[1]); return Response.json({ status: 'COMPLETED', payer: { email_address: `${m[1].toLowerCase()}@example.com` }, purchase_units: [{ payments: { captures: [{ id: `CAP-${m[1]}`, status: 'COMPLETED', custom_id: c.custom_id, amount: { value: c.amount.value } }] } }] }, { status: 201 }); }
  derniere = JSON.parse(opts.body); const id = `ORDERTEST${++n}`; commandes.set(id, derniere.purchase_units[0]);
  return Response.json({ id, links: [{ rel: 'payer-action', href: 'https://paypal.test/ok' }] }, { status: 201 });
};
const poster = (b) => handler({ httpMethod: 'POST', body: JSON.stringify(b) }).then((r) => ({ s: r.statusCode, d: JSON.parse(r.body) }));
const places = () => handler({ httpMethod: 'GET', queryStringParameters: { etat: 'testeurs' } }).then((r) => JSON.parse(r.body));
const acheter = async () => { const r = await poster({ action: 'acheter', testeur: true, renonciation: true }); return { ...r, id: `ORDERTEST${n}` }; };

test('2 places dans le premier groupe, puis complet : la commande de trop est arrêtée avant l’encaissement', async () => {
  stores.clear();
  assert.deepEqual(await places(), { groupe: 1, places: 2, prix: lib.prixPublic() });
  const [a, b, c] = [await acheter(), await acheter(), await acheter()];
  assert.equal(a.s, 201); assert.equal(a.d.prix, lib.prixPublic());
  assert.match(derniere.purchase_units[0].custom_id, new RegExp(`^MC-JEU-${lib.prixPublic()}-`)); // l'accès au jeu s'ouvre comme d'habitude
  assert.equal(derniere.purchase_units[0].items[0].name, lib.LIBELLE_TESTEUR);
  assert.match(derniere.payment_source.paypal.experience_context.cancel_url, /\/testeur\?paypal=cancel$/);
  const ra = await poster({ action: 'capture', order_id: a.id });
  assert.deepEqual(ra.d, { ok: true, prix: lib.prixPublic(), testeur: true }); // pas d'offre Illimité
  assert.equal((await places()).places, 1);
  assert.equal((await poster({ action: 'capture', order_id: a.id })).s, 200); // page rechargée : une seule place prise
  assert.equal((await places()).places, 1);
  await poster({ action: 'capture', order_id: b.id });
  const avant = captures;
  assert.deepEqual(await poster({ action: 'capture', order_id: c.id }), { s: 409, d: { error: 'complet' } });
  assert.equal(captures, avant);
  assert.equal((await poster({ action: 'capture', order_id: b.id })).s, 200); // un testeur déjà pris n'est pas refusé
  assert.deepEqual((await acheter()).d, { error: 'complet' });
  assert.equal([...magasin(lib.STORE).keys()].filter((k) => k.startsWith(lib.PREFIX_TESTEUR)).length, 2);
  // Deuxième groupe ouvert par le réglage, sans republier : 3 places de plus.
  await lib.store().setJSON(lib.REGLAGE_TESTEURS, { groupe: 2, places: 5 });
  assert.deepEqual(await places(), { groupe: 2, places: 3, prix: lib.prixPublic() });
  assert.equal((await acheter()).s, 201);
});
test('place continue : elle reste ouverte après chaque achat, et se ferme par le réglage', async () => {
  stores.clear();
  await lib.store().setJSON(lib.REGLAGE_TESTEURS, { groupe: 2, continu: true });
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(await places(), { groupe: 2, places: 1, continu: true, prix: lib.prixPublic() });
    const a = await acheter(); assert.equal(a.s, 201);
    assert.equal((await poster({ action: 'capture', order_id: a.id })).s, 200);
  }
  assert.equal([...magasin(lib.STORE).keys()].filter((k) => k.startsWith(lib.PREFIX_TESTEUR)).length, 4);
  await lib.store().setJSON(lib.REGLAGE_TESTEURS, { groupe: 2, places: 0 });
  assert.equal((await places()).places, 0); assert.deepEqual((await acheter()).d, { error: 'complet' });
});
test('un achat normal ne prend pas de place de testeur', async () => {
  stores.clear();
  await poster({ action: 'acheter', renonciation: true });
  const r = await poster({ action: 'capture', order_id: `ORDERTEST${n}` });
  assert.equal(r.d.testeur, undefined); assert.ok(r.d.illimite); assert.equal((await places()).places, 2);
});
test('la page affiche le prix du serveur', () => {
  const s = readFileSync(new URL('../testeur.html', import.meta.url), 'utf8'); const p = lib.prixPublic();
  assert.match(s, new RegExp(`id="montant">${p}&nbsp;€`)); assert.match(s, new RegExp(`Payer ${p}&nbsp;€`)); assert.ok(s.includes(`${String(p / 4).replace('.', ',')}&nbsp;€`));
});
