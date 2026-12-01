// Écritures conditionnelles contre la VRAIE bibliothèque @netlify/blobs (10.7.9) et un faux serveur HTTP qui applique
// If-Match / If-None-Match comme Netlify (tests/_blobs-serveur-reel.mjs). Aucun mock.module dans ce fichier.
//
// Défaut corrigé (prouvé le 30/11) : `setJSON(cle, valeur, { onlyIfMatch | onlyIfNew })` abandonne la condition en
// silence. Deux acheteurs simultanés pouvaient recevoir la même place du Kit Fonctionnalités, le même rang du Kit App
// Sexy, ou s'écraser dans l'inventaire des accès à vie. Chaque test ci-dessous fait passer un écrivain concurrent
// ENTRE la lecture et l'écriture du code de prod (crochet `avantPut`) : sans vraie condition, il est écrasé.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { creerServeur } from './_blobs-serveur-reel.mjs';
import { ecrireSiEtag, ecrireSiNouveau } from '../netlify/lib/blobs-conditionnel.js';
import { attribuerPlace } from '../netlify/lib/kit-fonctionnalites.js';
import { attribuerRang } from '../netlify/lib/kit-app-sexy.js';
import { reserverTicket } from '../netlify/lib/lifetime-ticketing.js';

let srv;
beforeEach(() => { srv = creerServeur(); srv.attacher(); });
afterEach(() => srv.detacher());

test('CANARI : la vraie setJSON n\'envoie ni If-Match ni If-None-Match, la vraie set les envoie', async () => {
  const S = srv.store('canari');
  const etag = srv.poser('canari', 'x/1', { v: 1 });
  srv.poser('canari', 'x/2', { v: 1 });
  const r1 = await S.setJSON('x/1', { v: 2 }, { onlyIfMatch: '"etag-faux"' });
  const r2 = await S.setJSON('x/2', { v: 2 }, { onlyIfNew: true });
  assert.deepEqual([r1.modified, r2.modified], [true, true], 'setJSON ignore les deux conditions (corrigée dans la bibliothèque ? alors simplifier blobs-conditionnel.js)');
  assert.equal(srv.puts.at(-1).entetes['if-none-match'], undefined);
  assert.equal(srv.puts.at(-2).entetes['if-match'], undefined);
  const r3 = await S.set('x/1', JSON.stringify({ v: 3 }), { onlyIfMatch: etag });
  assert.equal(r3.modified, false, 'set applique If-Match : l\'etag a changé avec le setJSON ci-dessus');
  assert.equal(srv.puts.at(-1).entetes['if-match'], etag);
  assert.equal((await S.set('x/2', '{}', { onlyIfNew: true })).modified, false);
  assert.equal(srv.puts.at(-1).entetes['if-none-match'], '*');
});

test('module : ecrireSiNouveau / ecrireSiEtag refusent sur conflit, et un 403 sans etag n\'est pas une réussite', async () => {
  const S = srv.store('m');
  assert.deepEqual(await ecrireSiNouveau(S, 'a', { v: 1 }), { ok: true, etag: '"e1"' });
  assert.deepEqual(await ecrireSiNouveau(S, 'a', { v: 2 }), { ok: false, raison: 'conflit' });
  assert.deepEqual(await ecrireSiEtag(S, 'a', { v: 3 }, '"perime"'), { ok: false, raison: 'conflit' });
  assert.equal((await ecrireSiEtag(S, 'a', { v: 3 }, '"e1"')).ok, true);
  srv.echecPut = () => 403;
  assert.deepEqual(await ecrireSiNouveau(S, 'b', { v: 1 }), { ok: false, raison: 'non_ecrit' });
  assert.equal(srv.lireJSON('m', 'a').v, 3);
});

test('Kit Fonctionnalités : un acheteur concurrent prend la place 1 pendant la réservation → on passe à la 2, il garde la 1', async () => {
  let fait = false;
  srv.avantPut = async (cle, store) => {
    if (store !== 'kit_fonctionnalites' || cle !== 'places/1' || fait) return;
    fait = true;
    srv.poser('kit_fonctionnalites', 'places/1', { email: 'autre@x.fr', capture_id: 'CAP-AUTRE', at: 'x' });
  };
  const rang = await attribuerPlace('moi@x.fr', 'CAP-MOI');
  assert.equal(rang, 2, 'la place 1 était prise : on ne l\'écrase pas');
  assert.equal(srv.lireJSON('kit_fonctionnalites', 'places/1').capture_id, 'CAP-AUTRE', 'l\'acheteur concurrent garde sa place');
  assert.equal(srv.lireJSON('kit_fonctionnalites', 'places/2').capture_id, 'CAP-MOI');
  const put = srv.puts.find((p) => p.cle === 'places/1');
  assert.equal(put.entetes['if-none-match'], '*', 'la condition PART vraiment au serveur');
});

test('Kit App Sexy : un acheteur concurrent prend le rang 1 pendant la réservation → on passe au 2, il garde le 1', async () => {
  let fait = false;
  srv.avantPut = async (cle, store) => {
    if (store !== 'kit_app_sexy' || cle !== 'rangs/1' || fait) return;
    fait = true;
    srv.poser('kit_app_sexy', 'rangs/1', { email: 'autre@x.fr', at: 'x' });
  };
  const rang = await attribuerRang('moi@x.fr');
  assert.equal(rang, 2);
  assert.equal(srv.lireJSON('kit_app_sexy', 'rangs/1').email, 'autre@x.fr');
  assert.equal(srv.lireJSON('kit_app_sexy', 'rangs/2').email, 'moi@x.fr');
});

test('Accès à vie : une réservation concurrente écrite entre lecture et écriture de l\'inventaire n\'est pas écrasée', async () => {
  const STORE = 'lifetime_ticket_inventory_2026';
  const now = Date.now();
  await reserverTicket({ ticket: 1, token: '11111111-1111-1111-1111-111111111111', now });
  const avant = srv.lireJSON(STORE, 'inventory');
  const reservees = (tiers) => Object.entries(tiers).filter(([, e]) => e?.status === 'reserved').map(([k, e]) => `${k}:${e.token.slice(0, 1)}`).sort();
  const tier = Object.keys(avant.tiers).find((t) => avant.tiers[t]['01']?.token?.startsWith('1111'));
  assert.ok(tier, 'la première réservation est écrite');

  let fait = false;
  srv.avantPut = async (cle, store) => {
    if (store !== STORE || fait) return;
    fait = true;
    const inv = srv.lireJSON(STORE, 'inventory');
    inv.tiers[tier]['03'] = { ...inv.tiers[tier]['01'], token: '33333333-3333-3333-3333-333333333333' };
    srv.poser(STORE, 'inventory', inv);
  };
  await reserverTicket({ ticket: 2, token: '22222222-2222-2222-2222-222222222222', now });
  const apres = srv.lireJSON(STORE, 'inventory').tiers[tier];
  assert.deepEqual(reservees(apres), ['01:1', '02:2', '03:3'], 'la réservation concurrente (03) survit à la nôtre (02)');
  const puts = srv.puts.filter((p) => p.store === STORE);
  assert.ok(puts.at(-1).entetes['if-match'], 'l\'écriture de l\'inventaire part avec If-Match');
});
