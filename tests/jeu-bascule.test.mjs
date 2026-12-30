// Bascule de prix du lancement du jeu (décision Damien 14/12/2026 : fin le 16/12), horloge simulée, heure de Paris :
//   jusqu'au mer. 16/12 23 h 59      → 79 € pour tout le monde, achat direct sans clé ni questionnaire
//   à partir du jeu. 17/12 00 h 00   → 149 €, paiement unique (même avec une clé encore dans ses 72 h)
// L'Illimité garde son calendrier (tests/illimite.test.mjs).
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
const DIM_13_2359 = P('2026-12-13T23:59:59+01:00');
const LUN_14_0000 = P('2026-12-14T00:00:00+01:00');
const MAR_15_1200 = P('2026-12-15T12:00:00+01:00');
const MER_16_2358 = P('2026-12-16T23:58:00+01:00');
const MER_16_2359 = P('2026-12-16T23:59:59+01:00');
const JEU_17_0000 = P('2026-12-17T00:00:00+01:00');
const JEU_17_0001 = P('2026-12-17T00:01:00+01:00');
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
  assert.equal(lib.periode(DIM_13_2359), 'cle');
  for (const t of [LUN_14_0000, MAR_15_1200, MER_16_2358, MER_16_2359]) {
    assert.equal(lib.periode(t), 'ouvert');
    assert.equal(lib.prixPublic(t), 79);
  }
  assert.equal(lib.periode(JEU_17_0000), 'ferme');
  assert.equal(lib.prixPublic(JEU_17_0000), 149);
  assert.equal(lib.prixPublic(JEU_17_0001), 149);
  // 60 s de grâce pour un clic à 23 h 59 : la commande reste à 79 €, jamais au-delà.
  assert.equal(lib.prixPublic(JEU_17_0000 + 30 * 1000, lib.GRACE_MS), 79);
  assert.equal(lib.prixPublic(JEU_17_0000 + 61 * 1000, lib.GRACE_MS), 149);
});

test('GET ?etat=1 : la page /jeu lit la période et le prix à l\'heure du serveur ; l\'Illimité suit les mêmes dates (14/12 → 16/12 23 h 59)', async () => {
  reset();
  for (const [t, periode, prix, pi] of [[DIM_13_2359, 'cle', 149, 'cle'], [MAR_15_1200, 'ouvert', 79, 'ouvert'], [MER_16_2358, 'ouvert', 79, 'ouvert'], [JEU_17_0001, 'ferme', 149, 'ferme'],
    [P('2026-12-19T10:00:00+01:00'), 'ferme', 149, 'ferme']]) {
    a(t);
    const r = await lireGet({ etat: '1' });
    assert.equal(r.status, 200);
    assert.equal(r.d.periode, periode);
    assert.equal(r.d.prix, prix);
    assert.equal(r.d.fermeture, '2026-12-17T00:00:00+01:00');
    assert.equal(r.d.periode_illimite, pi);
    assert.equal(r.d.ouverture_illimite, '2026-12-14T00:00:00+01:00');
    assert.equal(r.d.fermeture_illimite, '2026-12-17T00:00:00+01:00');
    assert.equal(r.d.prix_illimite, pi === 'ferme' ? 500 : 350);
  }
});

test('1. 15/12 et 16/12 23 h 58 : 79 € pour tout le monde, sans clé ni questionnaire (montant PayPal = 79.00)', async () => {
  for (const t of [LUN_14_0000, MAR_15_1200, MER_16_2358, MER_16_2359]) {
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

test('1 bis. avant le 14/12 (ancien plan), l\'achat direct était refusé', async () => {
  reset(); a(DIM_13_2359);
  const direct = await poster({ action: 'acheter', renonciation: true });
  assert.equal(direct.status, 409);
  assert.equal(commandes.length, 0);
});

test('1 ter. clé posée avant : 79 € jusqu\'au 16/12, fin affichée = mercredi 16 décembre à 23 h 59', async () => {
  reset(); a(P('2026-12-10T10:00:00+01:00'));
  await poster({ action: 'inscrire', ...REP });
  const { jeton } = cleDe(REP.email);
  a(MAR_15_1200); // clé finie le 13/12 : l'ouverture la remonte à 79 €
  const g = await lireGet({ t: jeton });
  assert.equal(g.d.prix, 79);
  assert.equal(g.d.fin, new Date(JEU_17_0000).toISOString());
  assert.equal(lib.finLisible(g.d.fin), 'mercredi 16 décembre à 23 h 59');
  assert.equal((await poster({ action: 'create', t: jeton, renonciation: true })).d.prix, 79);
});

test('1 quater. l\'achat direct exige la renonciation (L221-28), sans rien créer chez PayPal', async () => {
  reset(); a(MAR_15_1200);
  const r = await poster({ action: 'acheter' });
  assert.equal(r.status, 400);
  assert.equal(commandes.length, 0);
});

test('1 quinquies. capture d\'un achat direct : vente enregistrée à 79 €, offre Illimité à 271 €', async () => {
  reset(); a(MAR_15_1200);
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

test('2. à partir du 17/12 00 h 00 : 149 €, paiement unique (montant PayPal = 149.00)', async () => {
  for (const t of [JEU_17_0001, P('2026-12-20T10:00:00+01:00'), P('2026-12-28T10:00:00+01:00')]) {
    reset(); a(t);
    const r = await poster({ action: 'acheter', renonciation: true });
    assert.equal(r.status, 201);
    assert.equal(r.d.prix, 149);
    assert.equal(unite().amount.value, '149.00');
    assert.match(unite().custom_id, /^MC-JEU-149-/);
  }
});

test('2 bis. clic à 23 h 59 du 16/12 : la commande créée dans la minute de grâce reste à 79 €', async () => {
  reset(); a(JEU_17_0000 + 30 * 1000);
  assert.equal((await poster({ action: 'acheter', renonciation: true })).d.prix, 79);
});

test('2 ter. une capture de 79 € sur une commande à 149 € est refusée', async () => {
  reset(); a(JEU_17_0001);
  await poster({ action: 'acheter', renonciation: true });
  captureCustom = unite().custom_id; captureMontant = '79.00';
  assert.equal((await poster({ action: 'capture', order_id: 'ORDERDIRECT1' })).status, 409);
});

test('2 quater. option A : une clé encore dans ses 72 h passe à 149 € le 17/12 00 h 00', async () => {
  reset(); a(MAR_15_1200);
  await poster({ action: 'inscrire', ...REP });
  // Le mail et la page annoncent la fermeture, pas la fin des 72 h (vendredi 18/12).
  assert.match(mails[0].html, /mercredi 16 décembre à 23 h 59/);
  const { jeton } = cleDe(REP.email);
  const avant = (await lireGet({ t: jeton })).d;
  assert.equal(avant.prix, 79);
  assert.equal(Date.parse(avant.fin), JEU_17_0000);
  a(JEU_17_0000 - 30 * 1000);
  assert.equal((await poster({ action: 'create', t: jeton, renonciation: true })).d.prix, 79);
  a(JEU_17_0000 + 2 * 60 * 1000);
  const apres = (await lireGet({ t: jeton })).d;
  assert.equal(apres.prix, 149);
  assert.ok(Date.parse(apres.fin) <= JEU_17_0000, 'la clé ne se dit jamais fermée après le 16/12');
  assert.equal((await poster({ action: 'create', t: jeton, renonciation: true })).d.prix, 149);
});

test('textes : plus aucun « 21/12 » sur /jeu ni /illimite ; jeu et Illimité finissent le mercredi 16/12', () => {
  const jeu = readFileSync(new URL('../jeu.html', import.meta.url), 'utf8');
  const illim = readFileSync(new URL('../illimite.html', import.meta.url), 'utf8');
  assert.equal((jeu.match(/79&nbsp;€ jusqu'au mercredi 16\/12 à 23&nbsp;h&nbsp;59/g) || []).length, 4);
  for (const [f, s] of [['jeu', jeu], ['illimite', illim]]) assert.doesNotMatch(s, /21\/12|lundi 21|22\/12|18\/12/, f);
  assert.match(jeu, /data-pi="cle ouvert">350&nbsp;€ jusqu'au mercredi 16\/12 à 23&nbsp;h&nbsp;59, puis 500&nbsp;€/);
  assert.equal((illim.match(/350&nbsp;€ jusqu'au mercredi 16\/12 à 23&nbsp;h&nbsp;59/g) || []).length, 3);
  assert.match(illim, /data-pj="ouvert">79&nbsp;€ jusqu'au mercredi 16\/12 à 23&nbsp;h&nbsp;59, puis 149&nbsp;€/);
  assert.doesNotMatch(illim, /jeu#questions/);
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
  reset(); a(MAR_15_1200);
  await poster({ action: 'inscrire', ...REP });
  assert.match(mails[0].html, /mercredi 16 décembre à 23 h 59/);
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
  assert.match(cgv, /jusqu'au mercredi 16 décembre 2026 à 23 h 59 : 79 € pour tout le monde/);
  assert.match(cgv, /à partir du jeudi 17 décembre 2026 à 0 h 00 : 119 € pour tout le monde, y compris avec un lien personnel/);
  assert.match(cgv, /depuis le mercredi 30 décembre 2026 : 149 € pour tout le monde/);
  assert.doesNotMatch(cgv, /lundi 21 décembre 2026 à 23 h 59 : 79 €/);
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

test('retouches 15/12 : bloc problème, FAQ en tête, dernier appel avec le même achat et la même bascule', () => {
  const jeu = readFileSync(new URL('../jeu.html', import.meta.url), 'utf8');
  assert.ok(jeu.indexOf('id="t-probleme"') < jeu.indexOf('id="t-marches"'), 'B avant « Deux façons de jouer »');
  assert.match(jeu, /<h2 id="t-faq">Tu hésites encore&nbsp;\? Voilà ce qu'on me demande\.<\/h2>/);
  assert.equal((jeu.match(/<b>Je n'ai pas le temps\.<\/b>/g) || []).length, 1, 'pas de question en double');
  const faq = jeu.slice(jeu.indexOf('id="t-faq"'), jeu.indexOf('id="t-dernier"'));
  assert.ok(faq.indexOf("J'ai déjà essayé la mobilité") < faq.indexOf("C'est un abonnement"));
  assert.ok(faq.indexOf("J'ai pris l'Édition 1") > faq.indexOf("L'app est sur l'App Store"), 'Édition 1 en bas');
  const a = jeu.slice(jeu.indexOf('id="t-dernier"'), jeu.indexOf('<footer>'));
  assert.ok(jeu.indexOf('id="t-faq"') < jeu.indexOf('id="t-dernier"'), 'A après la FAQ');
  assert.match(a, /data-p="ouvert">Mercredi 16\/12 à 23&nbsp;h&nbsp;59, le prix de lancement s'arrête\./);
  assert.match(a, /data-p="ferme">[^<]*<\/span><\/h2>/);
  assert.doesNotMatch(a.match(/data-p="ferme">([^<]*)<\/span><\/h2>/)[1], /\d/, 'titre sans date après le 16/12');
  assert.match(a, /4&nbsp;×&nbsp;19,75&nbsp;€/); assert.match(a, /4&nbsp;×&nbsp;37,25&nbsp;€/);
  assert.match(a, /id="renonce-achat-2"/); assert.match(a, /id="acheter-2" type="button" disabled/);
  assert.match(jeu, /\['acheter-2','renonce-achat-2','erreur-acheter-2'\]/);
  // Correction Damien 15/12 : la citation « 1000 € » est seulement dans le dernier appel, juste avant le prix.
  assert.equal((jeu.match(/1000&nbsp;€/g) || []).length, 1);
  assert.ok(a.indexOf('class="citation"') > 0 && a.indexOf('class="citation"') < a.indexOf('class="h-prix"'), 'citation avant le prix');
  const b = jeu.slice(jeu.indexOf('id="t-probleme"'), jeu.indexOf('id="t-marches"'));
  assert.match(b, /<\/h2>\s*<p class="corps">Ce qui fait vraiment lâcher la mobilité, ce n'est pas la motivation\.<\/p>/);
  assert.doesNotMatch(b, /citation|surprise|C'est 79/);
});

test('30/12 : le jeu passe à 149 €, et une commande ouverte à 119 € avant le changement est encore encaissée et reconnue', async () => {
  reset(); a(P('2026-12-31T10:00:00+01:00'));
  await poster({ action: 'acheter', renonciation: true });
  assert.equal(unite().amount.value, '149.00');
  // La commande d'avant : créée à 119 €, payée après la mise en ligne.
  captureCustom = 'MC-JEU-119-avant'; captureMontant = '119.00';
  const c = await poster({ action: 'capture', order_id: 'ORDERDIRECT1' });
  assert.equal(c.status, 200); assert.equal(c.d.prix, 119);
  assert.equal((await poster({ action: 'illimite', u: c.d.illimite })).d.reste, 381);
  assert.deepEqual(lib.MONTANTS_JEU, ['79.00', '119.00', '149.00']);
  assert.equal(lib.montantJeuValide('119.00', 149), false); // 119 € payés sur une commande à 149 € : refusé
});
