// Page /illimite (décision Damien 12/12, dates du 14/12 : « Illimité s'arrête aussi le 16/12 »), heure de Paris :
//   avant le lun. 14/12 00 h 00   → achat direct refusé (comme le jeu)
//   14/12 → mer. 16/12 23 h 59    → 350 €, paiement unique
//   à partir du jeu. 17/12 00 h 00 → 500 €
// L'offre de 10 min après le jeu suit le même total (prix de l'Illimité à son ouverture − prix payé).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stores, magasin } from './_kit-blobs-mock.mjs';

process.env.PAYPAL_CLIENT_ID = 'id';
process.env.PAYPAL_CLIENT_SECRET = 'secret';
process.env.RESEND_API_KEY = 're_test';
const lib = await import('../netlify/lib/jeu-lancement.js');
const { handler } = await import('../netlify/functions/jeu-cle.js');

const P = (iso) => Date.parse(iso); // dates écrites à l'heure de Paris (+01:00)
const DIM_13_2359 = P('2026-12-13T23:59:59+01:00');
const LUN_14_0000 = P('2026-12-14T00:00:00+01:00');
const MER_16_2359 = P('2026-12-16T23:59:59+01:00');
const JEU_17_0000 = P('2026-12-17T00:00:00+01:00');
const H = 60 * 60 * 1000;

const commandes = [];
const mails = [];
let captureMontant = '79.00';
let captureCustom = null;
let captureId = 'CAP-D1';
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('https://api.resend.com/')) { mails.push(JSON.parse(opts.body)); return new Response('{"id":"m"}'); }
  if (u.endsWith('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 't' }), { status: 200 });
  if (u.endsWith('/capture')) {
    return new Response(JSON.stringify({
      status: 'COMPLETED',
      payer: { email_address: 'payeur@example.com' },
      purchase_units: [{ payments: { captures: [{ id: captureId, status: 'COMPLETED', custom_id: captureCustom, amount: { value: captureMontant, currency_code: 'EUR' } }] } }],
    }), { status: 201 });
  }
  const body = JSON.parse(opts.body || '{}');
  commandes.push(body);
  return new Response(JSON.stringify({ id: 'ORDERDIRECT1', links: [{ rel: 'payer-action', href: 'https://paypal.test/ok' }] }), { status: 201 });
};

const poster = (body) => handler({ httpMethod: 'POST', body: JSON.stringify(body) }).then((r) => ({ status: r.statusCode, d: JSON.parse(r.body) }));
const lireGet = (q) => handler({ httpMethod: 'GET', queryStringParameters: q }).then((r) => ({ status: r.statusCode, d: JSON.parse(r.body) }));
const a = (n) => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: n }); };
const reset = () => { stores.clear(); commandes.length = 0; mails.length = 0; mock.timers.reset(); };
const cleDe = (email) => { const e = magasin(lib.STORE).get(`${lib.PREFIX_CLE}${lib.empreinte(email)}`); return e.kind === 'json' ? e.v : JSON.parse(String(e.v)); };
const REP = { prenom: 'Léa', email: 'lea@example.com', q1: 'Je zappe', q2: 'Un rappel', source: 'avent' };
const unite = () => commandes.at(-1).purchase_units[0];


const MAR_15 = P('2026-12-15T12:00:00+01:00');
const venteIllim = (id) => magasin(lib.STORE).get(`${lib.PREFIX_VENTE}illimite-${id}`).v;

test('prix de l\'Illimité : 350 € jusqu\'au 16/12 23 h 59 (+ minute de grâce), puis 500 €', () => {
  assert.equal(lib.prixIllimite(DIM_13_2359), 350);
  assert.equal(lib.prixIllimite(LUN_14_0000), 350);
  assert.equal(lib.prixIllimite(MER_16_2359), 350);
  assert.equal(lib.prixIllimite(JEU_17_0000 + 30_000, lib.GRACE_MS), 350);
  assert.equal(lib.prixIllimite(JEU_17_0000), 500);
  assert.deepEqual([...lib.PRIX_ILLIM_POSSIBLES].sort((x, y) => x - y), [201, 231, 271, 350, 351, 381, 421, 500]);
});

test('GET ?etat=1 donne aussi le prix de l\'Illimité', async () => {
  reset(); a(MAR_15); assert.equal((await lireGet({ etat: '1' })).d.prix_illimite, 350);
  a(JEU_17_0000); assert.equal((await lireGet({ etat: '1' })).d.prix_illimite, 500);
});

test('achat direct avant le 14/12 : refusé (409), rien chez PayPal', async () => {
  reset(); a(DIM_13_2359);
  const r = await poster({ action: 'acheter_illimite', renonciation: true });
  assert.equal(r.status, 409);
  assert.equal(r.d.error, 'pas_encore_ouvert');
  assert.equal(commandes.length, 0);
});

test('achat direct exige la renonciation (L221-28)', async () => {
  reset(); a(MAR_15);
  assert.equal((await poster({ action: 'acheter_illimite' })).status, 400);
  assert.equal(commandes.length, 0);
});

test('achat direct du 14/12 au 16/12 : 350 €, custom_id MC-JEU-ILLIM-350, retour /jeu-cle, annulation /illimite', async () => {
  reset(); a(MAR_15);
  const r = await poster({ action: 'acheter_illimite', renonciation: true });
  assert.equal(r.status, 201);
  assert.equal(r.d.prix, 350);
  assert.equal(unite().amount.value, '350.00');
  assert.match(unite().custom_id, /^MC-JEU-ILLIM-350-/);
  const ctx = commandes.at(-1).payment_source.paypal;
  assert.equal(ctx.email_address, undefined);
  assert.match(ctx.experience_context.return_url, /\/jeu-cle\?paypal=return$/);
  assert.match(ctx.experience_context.cancel_url, /\/illimite\?paypal=cancel$/);
  const trace = magasin(lib.STORE).get(`${lib.PREFIX_COMMANDE}ORDERDIRECT1`).v;
  assert.equal(trace.direct, true);
  assert.ok(trace.renonciation_at);
});

test('clic à 23 h 59 du 16/12 : 350 € (minute de grâce) ; à partir du 17/12 : 500 €', async () => {
  reset(); a(JEU_17_0000 - 20_000);
  assert.equal((await poster({ action: 'acheter_illimite', renonciation: true })).d.prix, 350);
  a(JEU_17_0000 + 2 * 60_000);
  const r = await poster({ action: 'acheter_illimite', renonciation: true });
  assert.equal(r.d.prix, 500);
  assert.match(unite().custom_id, /^MC-JEU-ILLIM-500-/);
});

test('capture d\'un achat direct : vente Illimité enregistrée, PAS d\'offre de 10 min ensuite', async () => {
  reset(); a(MAR_15);
  await poster({ action: 'acheter_illimite', renonciation: true });
  captureCustom = unite().custom_id; captureMontant = '350.00'; captureId = 'CAP-I350';
  const c = await poster({ action: 'capture', order_id: 'ORDERDIRECT1' });
  assert.equal(c.status, 200);
  assert.equal(c.d.illimite, true);
  const v = venteIllim('CAP-I350');
  assert.equal(v.prix, 350);
  assert.equal(v.direct, true);
  assert.equal(v.deja_client, undefined);
});

test('montant capturé différent du prix : refusé', async () => {
  reset(); a(MAR_15);
  await poster({ action: 'acheter_illimite', renonciation: true });
  captureCustom = unite().custom_id; captureMontant = '271.00'; captureId = 'CAP-IFAUX';
  assert.equal((await poster({ action: 'capture', order_id: 'ORDERDIRECT1' })).status, 409);
});

test('client qui avait déjà le jeu et achète l\'Illimité en direct : vente marquée « deja_client » (écart à rembourser)', async () => {
  reset(); a(MAR_15);
  // Le 15/12, le jeu est à 79 € pour tout le monde.
  await poster({ action: 'acheter', renonciation: true });
  captureCustom = unite().custom_id; captureMontant = '79.00'; captureId = 'CAP-JEU1';
  await poster({ action: 'capture', order_id: 'ORDERDIRECT1' });
  await poster({ action: 'acheter_illimite', renonciation: true });
  captureCustom = unite().custom_id; captureMontant = '350.00'; captureId = 'CAP-I2';
  await poster({ action: 'capture', order_id: 'ORDERDIRECT1' });
  const v = venteIllim('CAP-I2');
  assert.equal(v.deja_client.length, 1);
  assert.equal(v.deja_client[0].prix, 79);
});

test('offre de 10 min : même total que l\'Illimité au moment où elle s\'ouvre (350 € puis 500 €), figé pendant ses 10 min', async () => {
  // Jeu à 79 € le 16/12 à 23 h 55 : offre ouverte avant minuit → 350 − 79 = 271 €,
  // même si on paie à 00 h 03.
  reset(); a(JEU_17_0000 - 5 * 60_000);
  await poster({ action: 'acheter', renonciation: true });
  captureCustom = unite().custom_id; captureMontant = '79.00'; captureId = 'CAP-J2355';
  const c = await poster({ action: 'capture', order_id: 'ORDERDIRECT1' });
  assert.equal((await poster({ action: 'illimite', u: c.d.illimite })).d.reste, 271);
  a(JEU_17_0000 + 3 * 60_000);
  assert.equal((await poster({ action: 'create_illimite', u: c.d.illimite, renonciation: true })).d.prix, 271);
  // Jeu à 149 € après le 17/12 : offre ouverte après minuit → 500 − 149 = 351 €, total 500 € comme en direct.
  a(JEU_17_0000 + 60 * 60_000);
  await poster({ action: 'acheter', renonciation: true });
  captureCustom = unite().custom_id; captureMontant = '149.00'; captureId = 'CAP-J149';
  const c2 = await poster({ action: 'capture', order_id: 'ORDERDIRECT1' });
  const o = (await poster({ action: 'illimite', u: c2.d.illimite })).d;
  assert.equal(o.illimite, 500);
  assert.equal(o.reste, 351);
  assert.equal(o.deja_paye + o.reste, lib.prixIllimite(Date.now()));
});

test('webhook : un Illimité direct à 350 € et à 500 € ouvre l\'accès à vie (montants reconnus)', () => {
  for (const p of [350, 500, 421, 381, 351]) {
    assert.equal(lib.prixIllimDuCustomId(`MC-JEU-ILLIM-${p}-x`), p);
    assert.ok(lib.montantIllimValide(`${p}.00`, p));
  }
  assert.equal(lib.prixIllimDuCustomId('MC-JEU-ILLIM-300-x'), null);
});

const lire = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sansCommentaires = (s) => s.replace(/^\s*\/\/.*$|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/gm, '');

test('page /illimite : prix par dates, achat direct au serveur, garantie, CGV, jamais de réduction ni de prix barré', () => {
  const s = lire('illimite.html');
  const t = sansCommentaires(s);
  assert.match(t, /350&nbsp;€ jusqu'au mercredi 16\/12 à 23&nbsp;h&nbsp;59<\/b>, puis 500&nbsp;€, paiement unique\./);
  assert.match(t, /data-p="ferme"[\s\S]*?<p class="prix">500&nbsp;€<\/p>/);
  assert.match(t, /action:'acheter_illimite', renonciation:true/);
  assert.match(t, /d\.prix_illimite/);
  assert.match(t, /Satisfait ou remboursé 14&nbsp;jours&nbsp;: si l’Illimité ne te convient pas, écris-moi dans les 14&nbsp;jours après l’achat, je te rembourse intégralement\./);
  assert.match(t, /<footer>[\s\S]*href="\/cgv-jeu"/);
  assert.doesNotMatch(t, /[−-]\s?\d+\s?€|<s>|<del>|<strike|line-through|réduction|achat est définitif/i);
});

test('une seule offre : le bloc « Deux façons de jouer » est sur /jeu et /illimite, avec un lien de l\'un à l\'autre', () => {
  const jeu = lire('jeu.html'); const ill = lire('illimite.html');
  for (const s of [jeu, ill]) assert.match(s, /Deux façons de jouer\./);
  assert.match(jeu, /class="m-aller" href="\/illimite"/);
  assert.match(ill, /class="m-aller" href="\/jeu"/);
  assert.match(jeu, /<div class="marche ici">/);
  assert.match(ill, /<div class="marche or ici">/);
});

test('« déjà dans l\'app » : seulement les morceaux vérifiés, aucune date de sortie sauf Habitude en janvier', () => {
  const t = sansCommentaires(lire('illimite.html'));
  const bloc = t.slice(t.indexOf('id="t-deja"'), t.indexOf('id="t-plus"'));
  for (const m of ['Tes charges et tes records', 'Ton programme dans l\'app', 'Tes sorties et tes pas', 'Ton poids']) assert.ok(bloc.includes(m), m);
  // Écartés : pilote (compléments, communauté, ligue, preuve), prototype (respiration), Parking (nutrition dis/écris/photo).
  assert.doesNotMatch(bloc, /compl[ée]ment|communaut|ligue|respiration|photo de ton assiette|frigo|courses/i);
  // Jamais de date de sortie, sauf Habitude en janvier.
  const dates = t.match(/(?<!\p{L})(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|2027)(?!\p{L})/giu) || [];
  assert.deepEqual([...new Set(dates.map((d) => d.toLowerCase()))], ['janvier']);
});

test('CGV : l\'Illimité acheté d\'un coup (350 € puis 500 €), l\'offre après le jeu au même total, sans promesse de remboursement du jeu', () => {
  const c = lire('cgv-jeu.html');
  assert.match(c, /350 € jusqu'au mercredi 16 décembre 2026 à 23 h 59, puis 500 € à partir du jeudi 17 décembre 2026 à 0 h 00/);
  assert.doesNotMatch(c, /21 décembre|22 décembre|18 décembre/);
  assert.match(c, /\(soit 421 € après un jeu à 79 €, 381 € après un jeu à 119 €, 351 € après un jeu à 149 €\)/);
  // Décision Damien 12/12 : aucune promesse de remboursement du jeu à qui achète ensuite l'Illimité, ni en CGV ni sur une page.
  for (const f of ['cgv-jeu.html', 'illimite.html', 'jeu.html', 'jeu-cle.html']) assert.doesNotMatch(lire(f), /payé pour le jeu|rembourse ce que tu as payé/, f);
  assert.match(c, /href="\/illimite"/);
});
