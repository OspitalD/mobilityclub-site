// Bascule de prix du lancement du jeu (décision Damien 11/12/2026), horloge simulée, heure de Paris :
//   jusqu'au jeu. 17/12 23 h 59      → clé personnelle de 72 h à 79 € (questionnaire), sinon 119 €
//   ven. 18/12 00 h 00 → lun. 21/12 23 h 59 → 79 € pour tout le monde, achat direct sans clé
//   à partir du mar. 22/12 00 h 00   → 119 €, paiement unique
// Le prix vérifié côté serveur suit ces dates : c'est ce qu'on teste ici, pas l'affichage.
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
const JEU_17_2359 = P('2026-12-17T23:59:59+01:00');
const VEN_18_0000 = P('2026-12-18T00:00:00+01:00');
const LUN_21_2359 = P('2026-12-21T23:59:59+01:00');
const MAR_22_0000 = P('2026-12-22T00:00:00+01:00');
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
      purchase_units: [{ payments: { captures: [{ id: 'CAP-D1', status: 'COMPLETED', custom_id: captureCustom, amount: { value: captureMontant, currency_code: 'EUR' } }] } }],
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

test('période : bornes exactes à l\'heure de Paris', () => {
  assert.equal(lib.periode(JEU_17_2359), 'cle');
  assert.equal(lib.periode(VEN_18_0000), 'ouvert');
  assert.equal(lib.periode(LUN_21_2359), 'ouvert');
  assert.equal(lib.periode(MAR_22_0000), 'ferme');
  assert.equal(lib.prixPublic(JEU_17_2359), 119);
  assert.equal(lib.prixPublic(VEN_18_0000), 79);
  assert.equal(lib.prixPublic(LUN_21_2359), 79);
  assert.equal(lib.prixPublic(MAR_22_0000), 119);
  // 60 s de grâce pour un clic à 23 h 59 : la commande reste à 79 €, jamais au-delà.
  assert.equal(lib.prixPublic(MAR_22_0000 + 30 * 1000, lib.GRACE_MS), 79);
  assert.equal(lib.prixPublic(MAR_22_0000 + 61 * 1000, lib.GRACE_MS), 119);
});

test('GET ?etat=1 : la page /jeu lit la période et le prix à l\'heure du serveur', async () => {
  reset();
  for (const [t, periode, prix] of [[JEU_17_2359, 'cle', 119], [VEN_18_0000, 'ouvert', 79], [MAR_22_0000, 'ferme', 119]]) {
    a(t);
    const r = await lireGet({ etat: '1' });
    assert.equal(r.status, 200);
    assert.equal(r.d.periode, periode);
    assert.equal(r.d.prix, prix);
    assert.equal(r.d.fermeture, '2026-12-22T00:00:00+01:00');
  }
});

test('1. jusqu\'au 17/12 23 h 59 : rien ne change, clé de 72 h à 79 €, achat direct refusé', async () => {
  reset(); a(JEU_17_2359 - 24 * H);
  await poster({ action: 'inscrire', ...REP });
  const cle = cleDe(REP.email);
  assert.equal(Date.parse(cle.fin) - Date.now(), 72 * H);
  assert.equal(cle.reponses[0].source, 'avent');
  assert.equal(cle.source, 'avent');
  assert.match(mails[0].html, /79 €<\/b> jusqu'au <b>/);

  const direct = await poster({ action: 'acheter', renonciation: true });
  assert.equal(direct.status, 409);
  assert.equal(direct.d.error, 'pas_encore_ouvert');
  assert.equal(commandes.length, 0);

  a(JEU_17_2359);
  const r = await poster({ action: 'create', t: cle.jeton, renonciation: true });
  assert.equal(r.d.prix, 79);
  assert.match(unite().custom_id, /^MC-JEU-79-/);
});

test('1 bis. avant le 18/12, une clé expirée retombe à 119 € (comportement d\'avant)', async () => {
  reset(); a(P('2026-12-10T10:00:00+01:00'));
  await poster({ action: 'inscrire', ...REP });
  const { jeton } = cleDe(REP.email);
  a(JEU_17_2359);
  assert.equal((await lireGet({ t: jeton })).d.prix, 119);
  assert.equal((await poster({ action: 'create', t: jeton, renonciation: true })).d.prix, 119);
});

test('2. du 18/12 00 h 00 au 21/12 23 h 59 : 79 € pour tout le monde, sans clé ni questionnaire', async () => {
  for (const t of [VEN_18_0000, P('2026-12-20T15:00:00+01:00'), LUN_21_2359]) {
    reset(); a(t);
    const r = await poster({ action: 'acheter', renonciation: true });
    assert.equal(r.status, 201);
    assert.equal(r.d.prix, 79);
    assert.equal(unite().amount.value, '79.00');
    assert.match(unite().custom_id, /^MC-JEU-79-/);
    // Pas d'e-mail imposé : PayPal donne celui du payeur. Retour vers l'écran de bienvenue (capture + Illimité).
    const paypal = commandes.at(-1).payment_source.paypal;
    assert.equal(paypal.email_address, undefined);
    assert.match(paypal.experience_context.return_url, /\/jeu-cle\?paypal=return$/);
    assert.match(paypal.experience_context.cancel_url, /\/jeu\?paypal=cancel$/);
    const trace = magasin(lib.STORE).get(`${lib.PREFIX_COMMANDE}ORDERDIRECT1`).v;
    assert.equal(trace.direct, true);
    assert.ok(trace.renonciation_at);
  }
});

test('2 bis. pendant l\'ouverture, une clé expirée remonte à 79 €, fin affichée = lundi 21/12 23 h 59', async () => {
  reset(); a(P('2026-12-14T09:00:00+01:00'));
  await poster({ action: 'inscrire', ...REP });
  const { jeton } = cleDe(REP.email);
  a(P('2026-12-19T12:00:00+01:00')); // clé finie le 17/12 à 9 h
  const g = await lireGet({ t: jeton });
  assert.equal(g.d.prix, 79);
  assert.equal(g.d.fin, new Date(MAR_22_0000).toISOString());
  assert.equal(lib.finLisible(g.d.fin), 'lundi 21 décembre à 23 h 59');
  assert.equal((await poster({ action: 'create', t: jeton, renonciation: true })).d.prix, 79);
});

test('2 ter. l\'achat direct exige la renonciation (L221-28), sans rien créer chez PayPal', async () => {
  reset(); a(VEN_18_0000);
  const r = await poster({ action: 'acheter' });
  assert.equal(r.status, 400);
  assert.equal(commandes.length, 0);
});

test('2 quater. capture d\'un achat direct : vente enregistrée à 79 €, offre Illimité à 271 €', async () => {
  reset(); a(VEN_18_0000);
  await poster({ action: 'acheter', renonciation: true });
  captureCustom = unite().custom_id; captureMontant = '79.00';
  const c = await poster({ action: 'capture', order_id: 'ORDERDIRECT1' });
  assert.equal(c.status, 200);
  assert.equal(c.d.prix, 79);
  const vente = magasin(lib.STORE).get(`${lib.PREFIX_VENTE}CAP-D1`).v;
  assert.equal(vente.prix, 79);
  assert.equal(vente.email, 'payeur@example.com');
  const o = await poster({ action: 'illimite', u: c.d.illimite });
  assert.equal(o.d.reste, 271);
});

test('3. à partir du 22/12 00 h 00 : 119 €, paiement unique (achat direct et GET)', async () => {
  for (const t of [MAR_22_0000 + 61 * 1000, P('2026-12-28T10:00:00+01:00')]) {
    reset(); a(t);
    const r = await poster({ action: 'acheter', renonciation: true });
    assert.equal(r.status, 201);
    assert.equal(r.d.prix, 119);
    assert.equal(unite().amount.value, '119.00');
    assert.match(unite().custom_id, /^MC-JEU-119-/);
  }
});

test('3 bis. clic à 23 h 59 du 21/12 : la commande créée dans la minute de grâce reste à 79 €', async () => {
  reset(); a(MAR_22_0000 + 30 * 1000);
  assert.equal((await poster({ action: 'acheter', renonciation: true })).d.prix, 79);
});

test('3 ter. une clé expirée avant le 22/12 est à 119 € après la fermeture', async () => {
  reset(); a(P('2026-12-15T10:00:00+01:00'));
  await poster({ action: 'inscrire', ...REP });
  const { jeton } = cleDe(REP.email);
  a(MAR_22_0000 + 2 * 60 * 1000);
  assert.equal((await lireGet({ t: jeton })).d.prix, 119);
  assert.equal((await poster({ action: 'create', t: jeton, renonciation: true })).d.prix, 119);
});

test('3 quater. option A (Damien 11/12) : une clé encore dans ses 72 h passe à 119 € le 22/12 00 h 00', async () => {
  reset(); a(P('2026-12-20T10:00:00+01:00'));
  await poster({ action: 'inscrire', ...REP });
  // Le mail et la page annoncent la fermeture, pas la fin des 72 h (mercredi 23/12).
  assert.match(mails[0].html, /lundi 21 décembre à 23 h 59/);
  const { jeton } = cleDe(REP.email);
  const avant = (await lireGet({ t: jeton })).d;
  assert.equal(avant.prix, 79);
  assert.equal(Date.parse(avant.fin), Date.parse('2026-12-22T00:00:00+01:00'));
  // Clic à 23 h 59 30 s : la minute de grâce garde 79 €.
  a(MAR_22_0000 - 30 * 1000);
  assert.equal((await poster({ action: 'create', t: jeton, renonciation: true })).d.prix, 79);
  // Mardi 22/12 : 119 € pour tout le monde, la clé n'y change rien.
  a(MAR_22_0000 + 2 * 60 * 1000);
  const apres = (await lireGet({ t: jeton })).d;
  assert.equal(apres.prix, 119);
  assert.ok(Date.parse(apres.fin) <= MAR_22_0000, 'la clé ne se dit jamais fermée après le 21/12');
  assert.equal((await poster({ action: 'create', t: jeton, renonciation: true })).d.prix, 119);
});

test('/offrir (carte cadeau) ne dépend pas de la bascule : son module ne lit pas jeu-lancement', () => {
  const cadeau = readFileSync(new URL('../netlify/lib/cadeau.js', import.meta.url), 'utf8');
  const offrir = readFileSync(new URL('../netlify/functions/offrir.js', import.meta.url), 'utf8');
  assert.doesNotMatch(cadeau + offrir, /from ['"][^'"]*jeu-lancement/);
});

test('mentions L112-1-1 : jamais « −40 € », jamais de prix barré, jamais « réduction » sur /jeu, /jeu-cle et le mail', async () => {
  for (const f of ['jeu.html', 'jeu-cle.html', 'cgv-jeu.html', 'illimite.html', 'netlify/lib/jeu-lancement.js']) {
    // Les commentaires rappellent la règle (« aucun −40 € ») : on lit le texte sans eux.
    const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/gm, '');
    assert.doesNotMatch(s, /[−-]\s?40\s?€|<s>|<del>|<strike|line-through/i, f);
    assert.doesNotMatch(s, /réduction/i, f);
  }
  reset(); a(VEN_18_0000);
  await poster({ action: 'inscrire', ...REP });
  assert.match(mails[0].html, /lundi 21 décembre à 23 h 59/);
  assert.doesNotMatch(mails[0].html, /réduction|−|barr/i);
});

test('garantie 14 jours (décision Damien 11/12) : sous le bouton d\'achat du jeu sur /jeu et /jeu-cle, sans « achat définitif »', () => {
  const GARANTIE = /Satisfait ou remboursé 14&nbsp;jours&nbsp;: si le jeu ne te convient pas, écris-moi dans les 14&nbsp;jours après l’achat, je te rembourse intégralement\./;
  const jeu = readFileSync(new URL('../jeu.html', import.meta.url), 'utf8');
  const cle = readFileSync(new URL('../jeu-cle.html', import.meta.url), 'utf8');
  // /jeu : dans le bloc d'achat direct (ouverture et après), juste après le bouton.
  const achat = jeu.slice(jeu.indexOf('class="h-cta achat"'), jeu.indexOf('data-p="cle"', jeu.indexOf('class="h-cta achat"')));
  assert.match(achat, /id="acheter"[\s\S]*class="garantie"/);
  assert.match(achat, GARANTIE);
  // /jeu-cle : sous le bouton « Payer » du jeu.
  const payer = cle.slice(cle.indexOf('id="payer"'), cle.indexOf('id="payer"') + 600);
  assert.match(payer, GARANTIE);
  // La case de renonciation ne contredit plus la garantie.
  for (const s of [jeu, cle]) assert.doesNotMatch(s, /achat est définitif/);
  // Illimité aussi couvert (décision Damien 11/12), sous ses boutons.
  const illim = cle.slice(cle.indexOf('id="payer-illim"'), cle.indexOf('id="payer-illim"') + 900);
  assert.match(illim, /Satisfait ou remboursé 14&nbsp;jours&nbsp;: si l’Illimité ne te convient pas, écris-moi dans les 14&nbsp;jours après l’achat, je te rembourse intégralement\./);
});

test('CGV du jeu : garantie 14 jours, calendrier des prix (option A), renonciation, liées depuis /jeu et /jeu-cle', () => {
  const cgv = readFileSync(new URL('../cgv-jeu.html', import.meta.url), 'utf8');
  assert.match(cgv, /Satisfait ou remboursé 14 jours : si le jeu ne te convient pas, écris-moi dans les 14 jours après l'achat, je te rembourse intégralement\./);
  assert.match(cgv, /jeudi 17 décembre 2026 à 23 h 59/);
  assert.match(cgv, /lundi 21 décembre 2026 à 23 h 59 : 79 € pour tout le monde/);
  assert.match(cgv, /mardi 22 décembre 2026 à 0 h 00 : 119 € pour tout le monde, y compris avec un lien personnel/);
  assert.match(cgv, /L221-28/);
  assert.match(cgv, /si l'Illimité ne te convient pas, écris-moi dans les 14 jours après son achat, je te rembourse intégralement/);
  assert.doesNotMatch(cgv, /Illimité n'est pas couvert/);
  assert.match(cgv, /271 €[\s\S]*231 €/);
  for (const f of ['jeu.html', 'jeu-cle.html']) {
    const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.match(s, /<footer>[\s\S]*href="\/cgv-jeu"/, f);
    assert.match(s, /class="garantie"[^<]*<a href="\/cgv-jeu">/, f);
  }
});
