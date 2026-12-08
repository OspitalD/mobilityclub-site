// Harnais de test du webhook PayPal → Skool.
// Mocke @netlify/blobs et fetch : aucun appel réseau, aucun encaissement.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

// ── Mock du store Blobs (mémoire) ────────────────────────────────────────────
const blobs = new Map();
const lifetimeBlobs = new Map();
const ikeaBlobs = new Map();
const kitBlobs = new Map();
const foncBlobs = new Map();
mock.module('@netlify/blobs', {
  namedExports: {
    connectLambda: () => {},
    getStore: (opt) => {
      const name = typeof opt === 'string' ? opt : opt?.name;
      const target = name === 'lifetime_pass_2026' ? lifetimeBlobs : name === 'methode_ikea' ? ikeaBlobs : name === 'kit_app_sexy' ? kitBlobs : name === 'kit_fonctionnalites' ? foncBlobs : blobs;
      return {
        get: async (k) => (target.has(k) ? target.get(k) : null),
        // Comme la vraie bibliothèque 10.7.9 : setJSON IGNORE onlyIfNew / onlyIfMatch ; seule set les applique.
        setJSON: async (k, v) => {
          target.set(k, v);
          return { modified: true };
        },
        set: async (k, texte, o = {}) => {
          if (o.onlyIfNew && target.has(k)) return { modified: false };
          target.set(k, JSON.parse(texte));
          return { modified: true, etag: `"${k}"` };
        },
        list: async ({ prefix = '' } = {}) => ({ blobs: [...target.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }),
      };
    },
  },
});

const { handler, decider, memeMontant, emailValide, montantsAttendus, estMontantLifetime } = await import(
  '../netlify/functions/paypal-to-skool.js'
);

const vider = () => {
  blobs.clear();
  lifetimeBlobs.clear();
  ikeaBlobs.clear();
  kitBlobs.clear();
  foncBlobs.clear();
};

const SKOOL = 'https://api2.skool.com/groups/mobility-club/webhooks/SECRET-DE-TEST';
process.env.SKOOL_INVITE_WEBHOOK = SKOOL;
process.env.PAYPAL_CLIENT_ID = 'cid';
process.env.PAYPAL_CLIENT_SECRET = 'csec';
process.env.PAYPAL_WEBHOOK_ID = 'whid';
process.env.RESEND_API_KEY = 're_test';

const HEADERS = {
  'paypal-auth-algo': 'SHA256withRSA',
  'paypal-cert-url': 'https://api.paypal.com/cert',
  'paypal-transmission-id': 'tid',
  'paypal-transmission-sig': 'sig',
  'paypal-transmission-time': '2026-08-04T14:00:00Z',
};

const capture = (montant = '197.00', devise = 'EUR', id = 'CAP-1', customId = null) => ({
  id: 'WH-1',
  event_type: 'PAYMENT.CAPTURE.COMPLETED',
  resource: {
    id,
    amount: { value: montant, currency_code: devise },
    ...(customId ? { custom_id: customId } : {}),
    supplementary_data: { related_ids: { order_id: 'ORD-1' } },
  },
});

// ── Faux PayPal / Skool ──────────────────────────────────────────────────────
let appelsSkool = [];
let emailsResend = [];
let appelsProvision = [];
process.env.DASHBOARD_ADMIN_TOKEN = 'tok-dashboard';
// `articles` : noms d'articles de la commande (PayPal les renvoie dans purchase_units[].items[]).
// Par défaut un article IKEA, comme un vrai lien hébergé ; `articles: null` = commande illisible (HTTP 500).
let lecturesCommande = 0;
const brancherFetch = ({ signature = 'SUCCESS', email = 'membre@example.com', skoolOk = true, articles = ['Méthode IKEA'] } = {}) => {
  lecturesCommande = 0;
  appelsSkool = [];
  emailsResend = [];
  appelsProvision = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('/.netlify/functions/admin-provision-user')) {
      appelsProvision.push({ auth: opts.headers.Authorization, body: JSON.parse(opts.body) });
      return new Response(JSON.stringify({ ok: true }));
    }
    if (u.startsWith('https://api.resend.com/')) {
      emailsResend.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ id: 'mail-1' }));
    }
    if (u.includes('/v1/oauth2/token')) return new Response(JSON.stringify({ access_token: 'tok' }));
    if (u.includes('verify-webhook-signature'))
      return new Response(JSON.stringify({ verification_status: signature }));
    if (u.includes('/v2/checkout/orders/')) {
      lecturesCommande++;
      if (articles === null) return new Response('ko', { status: 500 });
      return new Response(JSON.stringify({
        payer: { email_address: email },
        purchase_units: [{ items: articles.map((a) => (typeof a === 'string' ? { name: a } : a)) }],
      }));
    }
    if (u.startsWith(SKOOL)) {
      appelsSkool.push(u);
      return skoolOk ? new Response('ok') : new Response('nope', { status: 500 });
    }
    throw new Error('appel réseau inattendu: ' + u);
  };
};

// Possessions (lot 2) : le corps envoyé à l'app porte la vente ; ces aides séparent l'accès (inchangé) de la vente.
const sansVente = ({ vente, ...reste }) => reste;
const venteSansDate = ({ vente }) => { const { paye_at, ...v } = vente; assert.ok(!Number.isNaN(Date.parse(paye_at)), 'paye_at ISO'); return v; };

const appeler = (evenement, headers = HEADERS) =>
  handler({ httpMethod: 'POST', headers, body: JSON.stringify(evenement) });

// ── Décisions pures ──────────────────────────────────────────────────────────
test('memeMontant : « 197 », « 197.0 », « 197.00 » sont le même montant', () => {
  for (const v of ['197', '197.0', '197.00', 197]) assert.ok(memeMontant(v, '197.00'), String(v));
  for (const v of ['196.99', '1970', '', null, 'abc']) assert.ok(!memeMontant(v, '197.00'), String(v));
});

test('estMontantLifetime : seuls les deux paliers 199 € et 249 € alimentent le stock', () => {
  assert.ok(estMontantLifetime('199'));
  assert.ok(estMontantLifetime('249.00'));
  for (const v of ['100.00', '197.00', '9.00', null]) assert.ok(!estMontantLifetime(v), String(v));
  // Accès à vie à 500 € depuis le 27/11 : la capture doit ouvrir l'accès à l'app.
  assert.ok(estMontantLifetime('500.00'));
});

test('emailValide rejette ce qui ne partirait nulle part', () => {
  assert.ok(emailValide('a@b.co'));
  for (const v of ['', 'a@b', 'pas-un-email', null, 'a b@c.fr', 'x'.repeat(250) + '@b.co'])
    assert.ok(!emailValide(v), String(v));
});

test('decider : seule une capture de 197 € EUR passe', () => {
  const att = { montant: '197.00', devise: 'EUR' };
  assert.ok(decider(capture(), att).ok);
  assert.equal(decider(capture('9.00'), att).raison, 'montant:9.00');      // librairie Timer
  assert.equal(decider(capture('17.00'), att).raison, 'montant:17.00');    // librairie Timer
  assert.equal(decider(capture('197.00', 'USD'), att).raison, 'devise:USD');
  assert.equal(
    decider({ event_type: 'CHECKOUT.ORDER.APPROVED', resource: {} }, att).raison,
    'type_ignore:CHECKOUT.ORDER.APPROVED'
  );
});

test('decider : une liste de montants ouvre la campagne SANS ouvrir la librairie', () => {
  // Offre de retour des anciens membres : 100 € accepté EN PLUS de l'annuel.
  const att = { montants: ['197.00', '100.00'], devise: 'EUR' };
  assert.ok(decider(capture('197.00'), att).ok);
  assert.ok(decider(capture('100.00'), att).ok);
  assert.ok(decider(capture('100'), att).ok);          // même montant, autre écriture
  // Le garde-fou tient : la librairie du Timer reste dehors.
  assert.equal(decider(capture('9.00'), att).raison, 'montant:9.00');
  assert.equal(decider(capture('14.00'), att).raison, 'montant:14.00');
  assert.equal(decider(capture('17.00'), att).raison, 'montant:17.00');
  assert.equal(decider(capture('100.00', 'USD'), att).raison, 'devise:USD');
});

test('montantsAttendus : défaut inchangé, campagne opt-in, PAYPAL_MONTANTS_ACCEPTES prime', () => {
  // Aucune variable → exactement le comportement d'avant.
  assert.deepEqual(montantsAttendus({}), ['197.00']);
  assert.deepEqual(montantsAttendus({ PAYPAL_MONTANT_ANNUEL: '210.00' }), ['210.00']);
  // Campagne ouverte : liste, espaces tolérés.
  assert.deepEqual(
    montantsAttendus({ PAYPAL_MONTANTS_ACCEPTES: '197.00, 100.00' }),
    ['197.00', '100.00']
  );
  // La liste prime sur l'ancienne variable.
  assert.deepEqual(
    montantsAttendus({ PAYPAL_MONTANTS_ACCEPTES: '100.00', PAYPAL_MONTANT_ANNUEL: '197.00' }),
    ['100.00']
  );
});

// ── Câblage complet ──────────────────────────────────────────────────────────
test('paiement légitime → une invitation Skool, avec le bon email', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  const rep = await appeler(capture());
  assert.equal(rep.statusCode, 200);
  assert.equal(appelsSkool.length, 1);
  assert.ok(appelsSkool[0].includes('email=membre%40example.com'));
});

test('SIGNATURE INVALIDE → 401, aucune invitation', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch({ signature: 'FAILURE' });
  const rep = await appeler(capture());
  assert.equal(rep.statusCode, 401);
  assert.equal(appelsSkool.length, 0);
});

test('en-têtes de signature absents → refusé, aucune invitation', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  const rep = await appeler(capture(), {});
  assert.equal(rep.statusCode, 401);
  assert.equal(appelsSkool.length, 0);
});

test('achat Timer à 9 € → 200 ignoré, aucune invitation', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  const rep = await appeler(capture('9.00'));
  assert.equal(rep.statusCode, 200);
  assert.equal(JSON.parse(rep.body).ignore, 'montant:9.00');
  assert.equal(appelsSkool.length, 0);
});

test('PayPal réémet le même webhook → une seule invitation', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  await appeler(capture());
  await appeler(capture());
  await appeler(capture());
  assert.equal(appelsSkool.length, 1, 'la capture ne doit être honorée qu’une fois');
});

test('capture Lifetime signée → vente réelle comptée une seule fois par capture', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  const avant = process.env.PAYPAL_MONTANTS_ACCEPTES;
  process.env.PAYPAL_MONTANTS_ACCEPTES = '197.00,199.00,249.00';
  process.env.KIT_PRIX = '999.00';

  await appeler(capture('199.00', 'EUR', 'CAP-LIFE-199'));
  await appeler(capture('199.00', 'EUR', 'CAP-LIFE-199'));
  await appeler(capture('249.00', 'EUR', 'CAP-LIFE-249'));

  delete process.env.KIT_PRIX;
  if (avant == null) delete process.env.PAYPAL_MONTANTS_ACCEPTES;
  else process.env.PAYPAL_MONTANTS_ACCEPTES = avant;

  assert.deepEqual([...lifetimeBlobs.keys()].sort(), ['199/CAP-LIFE-199', '249/CAP-LIFE-249']);
  assert.equal(lifetimeBlobs.size, 2);
  // Depuis le 18/11, l'à vie ouvre l'accès à l'app (plus Skool) : un compte par capture unique.
  assert.equal(appelsSkool.length, 0);
  assert.equal(appelsProvision.length, 2, 'un accès app par capture Lifetime unique');
});

test('capture Lifetime numérotée → le webhook conserve le custom_id', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  const avant = process.env.PAYPAL_MONTANTS_ACCEPTES;
  process.env.PAYPAL_MONTANTS_ACCEPTES = '197.00,199.00,249.00';
  process.env.KIT_PRIX = '999.00';
  const customId = 'MC-LIFE-2026-T1-07-11111111-2222-4333-8444-555555555555';

  await appeler(capture('199.00', 'EUR', 'CAP-NUMBERED', customId));

  delete process.env.KIT_PRIX;
  if (avant == null) delete process.env.PAYPAL_MONTANTS_ACCEPTES;
  else process.env.PAYPAL_MONTANTS_ACCEPTES = avant;
  assert.equal(lifetimeBlobs.get('199/CAP-NUMBERED').custom_id, customId);
});

test('Skool en panne → 500 (PayPal réessaiera) et RIEN n’est marqué fait', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch({ skoolOk: false });
  const rep = await appeler(capture());
  assert.equal(rep.statusCode, 500);
  assert.equal(blobs.size, 0, 'un échec ne doit jamais laisser de trace « traité »');

  // Puis Skool revient : la relance de PayPal doit aboutir.
  brancherFetch({ skoolOk: true });
  const rep2 = await appeler(capture());
  assert.equal(rep2.statusCode, 200);
  assert.equal(appelsSkool.length, 1);
});

test('email introuvable → 500, aucune invitation, aucune trace', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch({ email: 'pas-un-email' });
  const rep = await appeler(capture());
  assert.equal(rep.statusCode, 500);
  assert.equal(appelsSkool.length, 0);
  assert.equal(blobs.size, 0);
});

test('variable d’environnement manquante → 500, aucun appel réseau', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  const garde = process.env.SKOOL_INVITE_WEBHOOK;
  delete process.env.SKOOL_INVITE_WEBHOOK;
  const rep = await appeler(capture());
  process.env.SKOOL_INVITE_WEBHOOK = garde;
  assert.equal(rep.statusCode, 500);
  assert.equal(JSON.parse(rep.body).error, 'not_configured');
  assert.equal(appelsSkool.length, 0);
});

test('GET → 405 (le webhook n’est pas une page)', async () => {
  brancherFetch();
  const rep = await handler({ httpMethod: 'GET', headers: {}, body: '' });
  assert.equal(rep.statusCode, 405);
});

test('le secret Skool ne fuit jamais dans la réponse HTTP', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  const reps = [
    await appeler(capture()),
    await appeler(capture('9.00', 'EUR', 'CAP-2')),
    await handler({ httpMethod: 'GET', headers: {}, body: '' }),
  ];
  for (const r of reps) assert.ok(!JSON.stringify(r).includes('SECRET-DE-TEST'));
});

// ── Méthode IKEA : lien PayPal hébergé → ticket, accès, email de bienvenue ───
const venteIkea = (montant, cap, ord, quand = '2026-10-18T09:00:00Z') => {
  const ev = capture(montant, 'EUR', cap);
  ev.resource.create_time = quand;
  ev.resource.supplementary_data.related_ids.order_id = ord;
  return ev;
};
const acheteurs = () => [...ikeaBlobs.entries()].filter(([k]) => k.startsWith('buyers/')).map(([, v]) => v);

test('Méthode IKEA 97 € : ticket consommé, accès ouvert, email avec le lien Calendly, aucune invitation Skool', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch({ email: 'Acheteur.97@Example.com' });
  const rep = await appeler(venteIkea('97.00', 'CAP-97', 'ORD-97'));
  assert.equal(rep.statusCode, 200);
  assert.deepEqual(ikeaBlobs.get('quota/2026-10'), { orders: ['ORD-97'] });
  const [a] = acheteurs();
  assert.equal(a.email, 'acheteur.97@example.com');
  assert.equal(a.offre, 'avec_appels');
  assert.equal(a.source, 'paypal_lien');
  assert.equal(emailsResend.length, 1);
  assert.deepEqual(emailsResend[0].to, ['acheteur.97@example.com']);
  assert.match(emailsResend[0].html, /\/methode-ikea\/acces\?connexion/);
  assert.match(emailsResend[0].html, /calendly\.com/);
  assert.equal(appelsSkool.length, 0);
});

test('Méthode IKEA 49 € : accès ouvert, email SANS lien d\'appel, aucun ticket consommé', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch({ email: 'acheteur.49@example.com' });
  const rep = await appeler(venteIkea('49.00', 'CAP-49', 'ORD-49'));
  assert.equal(rep.statusCode, 200);
  assert.equal(ikeaBlobs.has('quota/2026-10'), false);
  assert.equal(acheteurs()[0].offre, 'sans_appels');
  assert.equal(emailsResend.length, 1);
  assert.doesNotMatch(emailsResend[0].html, /calendly/i);
  assert.equal(appelsSkool.length, 0);
});

test('Méthode IKEA : un webhook rejoué n\'envoie qu\'un email et ne compte qu\'un ticket', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  const ev = venteIkea('97.00', 'CAP-R', 'ORD-R');
  await appeler(ev);
  await appeler(ev);
  assert.equal(emailsResend.length, 1);
  assert.deepEqual(ikeaBlobs.get('quota/2026-10'), { orders: ['ORD-R'] });
});

test('Méthode IKEA : une commande passée par la page /methode-ikea/acces n\'est pas traitée deux fois', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  ikeaBlobs.set('orders/ORD-SITE', { status: 'captured' });
  await appeler(venteIkea('97.00', 'CAP-S', 'ORD-SITE'));
  assert.equal(emailsResend.length, 0);
  assert.equal(acheteurs().length, 0);
});

test('Méthode IKEA : sans clé d\'envoi d\'email, 500 pour que PayPal réessaie, rien n\'est marqué fait', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  delete process.env.RESEND_API_KEY;
  const rep = await appeler(venteIkea('49.00', 'CAP-NOKEY', 'ORD-NOKEY'));
  process.env.RESEND_API_KEY = 're_test';
  assert.equal(rep.statusCode, 500);
  assert.equal(ikeaBlobs.has('paypal_lien/CAP-NOKEY'), false);
  const rep2 = await appeler(venteIkea('49.00', 'CAP-NOKEY', 'ORD-NOKEY'));
  assert.equal(rep2.statusCode, 200);
  assert.equal(emailsResend.length, 1);
});

test('Méthode IKEA : les autres montants ne touchent à rien', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  for (const m of ['9.00', '17.00', '96.99']) await appeler(venteIkea(m, 'CAP-' + m, 'ORD-' + m));
  assert.equal(ikeaBlobs.size, 0);
  assert.equal(emailsResend.length, 0);
});

test('Méthode IKEA : une vente le 31 au soir, heure de Paris, compte pour le bon mois', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  await appeler(venteIkea('97.00', 'CAP-N', 'ORD-N', '2026-10-31T23:30:00Z'));
  assert.deepEqual(ikeaBlobs.get('quota/2026-11'), { orders: ['ORD-N'] });
});

test('Méthode IKEA : fonctionne même sans SKOOL_INVITE_WEBHOOK (l\'annuel, lui, reste en 500)', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  const garde = process.env.SKOOL_INVITE_WEBHOOK;
  delete process.env.SKOOL_INVITE_WEBHOOK;
  const ikea = await appeler(venteIkea('49.00', 'CAP-SANS-SKOOL', 'ORD-SANS-SKOOL'));
  const annuel = await appeler(capture('197.00', 'EUR', 'CAP-ANNUEL'));
  process.env.SKOOL_INVITE_WEBHOOK = garde;
  assert.equal(ikea.statusCode, 200);
  assert.equal(emailsResend.length, 1);
  assert.equal(annuel.statusCode, 500);
  assert.equal(JSON.parse(annuel.body).error, 'not_configured');
  assert.equal(appelsSkool.length, 0);
});

// ── Kit App Sexy ─────────────────────────────────────────────────────────────
test('Kit App Sexy : 199 € = vente du kit, jamais une invitation Club ni le stock Lifetime', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch({ email: 'Coach@Example.com' });
  const avant = process.env.PAYPAL_MONTANTS_ACCEPTES;
  process.env.PAYPAL_MONTANTS_ACCEPTES = '197.00,199.00,249.00'; // même si 199 traîne encore dans la variable
  const rep = await appeler(capture('199.00', 'EUR', 'CAP-KIT-1'));
  const rejoue = await appeler(capture('199.00', 'EUR', 'CAP-KIT-1'));
  if (avant == null) delete process.env.PAYPAL_MONTANTS_ACCEPTES; else process.env.PAYPAL_MONTANTS_ACCEPTES = avant;

  assert.equal(rep.statusCode, 200);
  assert.equal(rejoue.statusCode, 200);
  assert.equal(appelsSkool.length, 0, 'aucune invitation Club');
  assert.equal(lifetimeBlobs.size, 0, 'rien dans le stock Lifetime');
  const acheteur = [...kitBlobs.entries()].find(([k]) => k.startsWith('buyers/'))[1];
  assert.equal(acheteur.email, 'coach@example.com');
  assert.equal(acheteur.rang, 1);
  assert.ok(acheteur.audit && acheteur.bonus);
  const sujets = emailsResend.map((m) => m.subject);
  assert.equal(sujets.filter((s) => s === 'Ton Kit App Sexy est réservé').length, 1, 'bienvenue envoyée une seule fois');
  assert.equal(emailsResend.find((m) => m.subject === 'Ton Kit App Sexy est réservé').reply_to, 'founder@mobilityclub.co', 'les réponses arrivent chez Damien');
  assert.equal(sujets.filter((s) => s.startsWith('Kit App Sexy · vente n° 1')).length, 1, 'alerte de vente à Damien');
});

test('Kit App Sexy : le rang suit l\'ordre des achats (audit 15 premiers, bonus 5 premiers)', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  for (let i = 1; i <= 6; i++) {
    brancherFetch({ email: `c${i}@example.com` });
    await appeler(capture('199.00', 'EUR', `CAP-K${i}`));
  }
  const rangs = [...kitBlobs.entries()].filter(([k]) => k.startsWith('buyers/')).map(([, v]) => v).sort((a, b) => a.rang - b.rang);
  assert.deepEqual(rangs.map((r) => r.rang), [1, 2, 3, 4, 5, 6]);
  assert.equal(rangs[4].bonus, true);
  assert.equal(rangs[5].bonus, false);
  assert.equal(rangs[5].audit, true);
});

test('Kit App Sexy : email de bienvenue en panne → 500 et rien marqué fait (PayPal réessaie)', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch();
  const fetchOk = globalThis.fetch;
  globalThis.fetch = async (url, opts) => (String(url).startsWith('https://api.resend.com/') ? new Response('ko', { status: 500 }) : fetchOk(url, opts));
  const rep = await appeler(capture('199.00', 'EUR', 'CAP-KIT-KO'));
  assert.equal(rep.statusCode, 500);
  assert.equal([...kitBlobs.keys()].filter((k) => k.startsWith('ventes/')).length, 0);
  globalThis.fetch = fetchOk;
  const rep2 = await appeler(capture('199.00', 'EUR', 'CAP-KIT-KO'));
  assert.equal(rep2.statusCode, 200);
  assert.equal([...kitBlobs.keys()].filter((k) => k.startsWith('ventes/')).length, 1);
});

test('Kit App Sexy : email de bienvenue = lien de l\'espace, plus de demande de captures par réponse', async () => {
  vider();
  process.env.RESEND_API_KEY = 're_test';
  brancherFetch({ email: 'coach@example.com' });
  await appeler(capture('199.00', 'EUR', 'CAP-KIT-ESPACE'));
  const m = emailsResend.find((x) => x.subject === 'Ton Kit App Sexy est réservé');
  assert.match(m.html, /\/kit-app-sexy\/espace\//);
  assert.match(m.html, /Ouvrir mon espace/);
  assert.doesNotMatch(m.html, /réponds à cet email/i);
  assert.equal(m.reply_to, 'founder@mobilityclub.co');
});

// ── Saison Édition 1 et accès à vie : accès direct à l'app, jamais Skool ni IKEA ─────
test('saison 97 € (MC-SAISON-E1) → compte app + mail de bienvenue, vente tracée avec email, ni IKEA ni Skool', async () => {
  vider();
  brancherFetch({ email: 'Acheteur@Example.com' });
  delete process.env.PAYPAL_MONTANTS_ACCEPTES;
  const rep = await appeler(capture('97.00', 'EUR', 'CAP-S1', 'MC-SAISON-E1-P1-abc'));
  assert.equal(rep.statusCode, 200);
  assert.equal(appelsSkool.length, 0);
  assert.equal(ikeaBlobs.size, 0);
  assert.equal(appelsProvision.length, 1);
  assert.equal(appelsProvision[0].auth, 'Bearer tok-dashboard');
  assert.deepEqual(sansVente(appelsProvision[0].body), { email: 'acheteur@example.com', tier: 'programme' });
  assert.deepEqual(venteSansDate(appelsProvision[0].body), { id: 'paypal:CAP-S1', produit: 'saison-edition-1', montant: 97, devise: 'EUR', source: 'paypal', canal_id: 'MC-SAISON-E1-P1-abc' });
  assert.equal(emailsResend.length, 1);
  assert.match(emailsResend[0].subject, /Édition 1/);
  const vente = blobs.get('ventes/CAP-S1');
  assert.equal(vente.palier, 1);
  assert.equal(vente.email, 'acheteur@example.com');
});

test('saison palier 2 à 119 € ouvre l\'accès ; montant incohérent avec le palier → ignoré', async () => {
  vider();
  brancherFetch();
  assert.equal((await appeler(capture('119.00', 'EUR', 'CAP-S2', 'MC-SAISON-E1-P2-def'))).statusCode, 200);
  assert.equal(appelsProvision.length, 1);
  brancherFetch();
  const rep = await appeler(capture('97.00', 'EUR', 'CAP-S3', 'MC-SAISON-E1-P2-ghi'));
  assert.equal(JSON.parse(rep.body).ignore, 'saison_montant');
  assert.equal(appelsProvision.length, 0);
});

test('webhook rejoué → un seul compte, un seul mail', async () => {
  vider();
  brancherFetch();
  await appeler(capture('97.00', 'EUR', 'CAP-S4', 'MC-SAISON-E1-P1-x'));
  await appeler(capture('97.00', 'EUR', 'CAP-S4', 'MC-SAISON-E1-P1-x'));
  assert.equal(appelsProvision.length, 1);
  assert.equal(emailsResend.length, 1);
});

test('accès à vie 350 € → compte app + mail « à vie », pas Skool', async () => {
  vider();
  brancherFetch();
  process.env.PAYPAL_MONTANTS_ACCEPTES = '197.00,100.00,249.00,350.00';
  const rep = await appeler(capture('350.00', 'EUR', 'CAP-V1', 'MC-LIFE-2026-T3-07-tok'));
  assert.equal(rep.statusCode, 200);
  assert.equal(appelsSkool.length, 0);
  assert.equal(appelsProvision.length, 1);
  assert.match(emailsResend[0].subject, /à vie/);
  assert.equal(appelsProvision[0].body.vente.produit, 'vie');
  assert.equal(appelsProvision[0].body.vente.id, 'paypal:CAP-V1');
  delete process.env.PAYPAL_MONTANTS_ACCEPTES;
});

test('possessions : la date de la vente est celle de la capture PayPal ; jamais d\'e-mail dans la vente', async () => {
  vider();
  brancherFetch({ email: 'Date@Example.com' });
  const ev = capture('79.00', 'EUR', 'CAP-D1', 'MC-JEU-79-date');
  ev.resource.create_time = '2026-12-08T09:15:00Z';
  await appeler(ev);
  const v = appelsProvision[0].body.vente;
  assert.equal(v.paye_at, '2026-12-08T09:15:00Z');
  assert.ok(!JSON.stringify(v).includes('@'));
});

test('possessions : l\'app refuse la vente (4xx) → 500, PayPal rejoue, aucun accès marqué ouvert', async () => {
  vider();
  brancherFetch();
  const fetchOk = globalThis.fetch;
  globalThis.fetch = async (url, opts) => (String(url).includes('/admin-provision-user') ? new Response('{"error":"produit_inconnu"}', { status: 400 }) : fetchOk(url, opts));
  const rep = await appeler(capture('79.00', 'EUR', 'CAP-R1', 'MC-JEU-79-refus'));
  globalThis.fetch = fetchOk;
  assert.equal(rep.statusCode, 500);
  assert.equal(emailsResend.length, 0);
});

test('clé dashboard absente → 500 (PayPal réessaie), aucun accès marqué ouvert', async () => {
  vider();
  brancherFetch();
  const cle = process.env.DASHBOARD_ADMIN_TOKEN;
  delete process.env.DASHBOARD_ADMIN_TOKEN;
  const rep = await appeler(capture('97.00', 'EUR', 'CAP-S5', 'MC-SAISON-E1-P1-y'));
  process.env.DASHBOARD_ADMIN_TOKEN = cle;
  assert.equal(rep.statusCode, 500);
  assert.equal(appelsProvision.length, 0);
  assert.equal([...blobs.keys()].some((k) => k === 'CAP-S5'), false);
});

// Pack Kit App Sexy + 3 skills (299 €, 29/11) : doit ouvrir l'espace acheteur du kit.
test('kit : 299 € (pack Kit App Sexy + 3 skills) est une vente du kit', async () => {
  const { estVenteKit } = await import('../netlify/lib/kit-app-sexy.js');
  assert.equal(estVenteKit('299.00', {}), true);
  assert.equal(estVenteKit('150.00', {}), false);
});

// ── Kit Fonctionnalités (vente auto, lot A) ──────────────────────────────────
// BLOQUANT d'origine : 97 € est aussi la Méthode IKEA avec appels. Sans routage par le nom
// d'article, une vente « 1 skill (acheteur Kit App Sexy) » ouvrait l'accès IKEA et brûlait un ticket d'appel.
const NOM_1SKILL_KIT = 'Kit Fonctionnalités · 1 skill (acheteur Kit App Sexy)';
const acheteursFonc = () => [...foncBlobs.entries()].filter(([k]) => k.startsWith('acheteurs/')).map(([, v]) => v);
const placesPrises = () => [...foncBlobs.keys()].filter((k) => k.startsWith('places/')).length;

test('Kit Fonctionnalités : 97 € « 1 skill acheteur kit » n\'est PAS la Méthode IKEA (ni accès, ni ticket d\'appel)', async () => {
  vider();
  brancherFetch({ articles: [{ name: NOM_1SKILL_KIT, description: 'Skill : Dicter sa séance' }] });
  const rep = await appeler(venteIkea('97.00', 'CAP-SK97', 'ORD-SK97'));
  assert.equal(rep.statusCode, 200);
  assert.equal(ikeaBlobs.size, 0, 'rien côté Méthode IKEA : ni acheteur ni ticket');
  assert.equal(acheteursFonc().length, 1, 'enregistré comme acheteur de skill');
  assert.ok(!emailsResend.some((m) => /IKEA/.test(m.subject)), 'aucun email IKEA');
});

test('Méthode IKEA 97 € reste IKEA quand la commande porte un nom d\'article IKEA (aucune fiche skill)', async () => {
  vider();
  brancherFetch({ articles: ['Méthode IKEA avec appels'] });
  const rep = await appeler(venteIkea('97.00', 'CAP-IK97', 'ORD-IK97'));
  assert.equal(rep.statusCode, 200);
  assert.equal(acheteurs().length, 1, 'accès IKEA ouvert');
  assert.deepEqual(ikeaBlobs.get('quota/2026-10'), { orders: ['ORD-IK97'] }, 'ticket d\'appel consommé');
  assert.equal(foncBlobs.size, 0, 'rien côté Kit Fonctionnalités');
  assert.equal(lecturesCommande, 1, 'la commande n\'est lue qu\'une fois');
});

test('Kit Fonctionnalités : commande illisible à 97 € → 500, jamais IKEA par défaut ; le rejeu passe', async () => {
  vider();
  brancherFetch({ articles: null });
  const rep = await appeler(venteIkea('97.00', 'CAP-ILL', 'ORD-ILL'));
  assert.equal(rep.statusCode, 500);
  assert.equal(ikeaBlobs.size, 0, 'ni ticket ni accès IKEA');
  assert.equal(foncBlobs.size, 0);
  brancherFetch({ articles: [{ name: NOM_1SKILL_KIT }] });
  assert.equal((await appeler(venteIkea('97.00', 'CAP-ILL', 'ORD-ILL'))).statusCode, 200);
  assert.equal(ikeaBlobs.size, 0);
  assert.equal(acheteursFonc().length, 1);
});

test('Kit Fonctionnalités : 150 / 200 / 250 € enregistrés avec l\'offre et le skill lu', async () => {
  vider();
  const cas = [
    ['150.00', 'Kit Fonctionnalités · 1 skill', '1skill', 'dicter', { description: 'Skill : Dicter sa séance' }],
    ['200.00', 'Kit Fonctionnalités · 3 skills (acheteur Kit App Sexy)', '3skills-kit', null, {}],
    ['250.00', 'Kit Fonctionnalités · 3 skills', '3skills', null, {}],
  ];
  for (const [montant, nom, , , plus] of cas) {
    brancherFetch({ email: `a${montant}@example.com`, articles: [{ name: nom, ...plus }] });
    assert.equal((await appeler(capture(montant, 'EUR', `CAP-${montant}`))).statusCode, 200, montant);
  }
  const fiches = acheteursFonc().sort((a, b) => a.achats[0].montant.localeCompare(b.achats[0].montant));
  assert.deepEqual(fiches.map((f) => f.achats[0].offre), ['1skill', '3skills-kit', '3skills']);
  assert.deepEqual(fiches[0].skills, ['dicter']);
  assert.deepEqual(fiches[1].skills, ['dicter', 'materiel', 'montres']);
  assert.equal(placesPrises(), 3);
  assert.equal(lifetimeBlobs.size + kitBlobs.size, 0, 'ni stock Lifetime ni fiche du kit');
  assert.equal(appelsSkool.length, 0);
});

test('Kit Fonctionnalités : variante illisible → skill null, et l\'alerte à Damien le dit', async () => {
  vider();
  brancherFetch({ articles: [{ name: 'Kit Fonctionnalités · 1 skill' }] });
  await appeler(capture('150.00', 'EUR', 'CAP-NS'));
  assert.equal(acheteursFonc()[0].achats[0].skill, null);
  assert.match(emailsResend.find((m) => /Kit Fonctionnalités · vente n° 1\/10/.test(m.subject)).html, /skill non lu/);
  const m = emailsResend.find((x) => x.subject === 'Ton Kit Fonctionnalités est réservé');
  assert.match(m.html, /15 décembre/);
  assert.match(m.html, /cgv-kit-fonctionnalites\.html/);
  assert.match(m.html, /kit-app-sexy\/espace/);
});

test('Kit Fonctionnalités : pack 299 € = vente du kit ET 3 skills, un rejeu ne double rien', async () => {
  vider();
  brancherFetch({ email: 'pack@example.com', articles: ['Kit App Sexy + 3 skills (pack lancement)'] });
  const ev = capture('299.00', 'EUR', 'CAP-PACK');
  assert.equal((await appeler(ev)).statusCode, 200);
  assert.equal((await appeler(ev)).statusCode, 200);
  const kit = [...kitBlobs.entries()].filter(([k]) => k.startsWith('buyers/'));
  assert.equal(kit.length, 1, 'accès kit ouvert');
  const [f] = acheteursFonc();
  assert.deepEqual(f.skills, ['dicter', 'materiel', 'montres']);
  assert.equal(f.kit, true);
  assert.equal(f.achats.length, 1);
  assert.equal(placesPrises(), 1);
  assert.equal(emailsResend.filter((m) => m.subject === 'Ton Kit App Sexy est réservé').length, 1);
  assert.equal(emailsResend.filter((m) => m.subject === 'Ton Kit Fonctionnalités est réservé').length, 1);
});

test('Kit Fonctionnalités : pack 599 € plein prix lu par le nom d\'article, traité comme 299', async () => {
  vider();
  brancherFetch({ email: 'p599@example.com', articles: ['Kit App Sexy + 3 skills (plein prix)'] });
  assert.equal((await appeler(capture('599.00', 'EUR', 'CAP-599'))).statusCode, 200);
  assert.equal([...kitBlobs.keys()].filter((k) => k.startsWith('buyers/')).length, 1);
  assert.deepEqual(acheteursFonc()[0].skills, ['dicter', 'materiel', 'montres']);
  assert.equal(acheteursFonc()[0].kit, true);
});

// Reste du lot A : un montant de la grille qui est AUSSI celui d'une autre offre (97 IKEA, 299 / 599 kit
// seul, 500 accès à vie) ne doit jamais ouvrir un autre accès par défaut quand la commande est illisible.
// Avant : 299 / 599 illisibles = pack (le kit seul à 299 € donnait les 3 skills) et 500 illisible filait au stock Lifetime.
for (const montant of ['97.00', '299.00', '599.00', '500.00', '150.00', '200.00', '250.00', '300.00', '400.00']) {
  test(`Kit Fonctionnalités : commande illisible à ${montant} € → 500, aucun accès ouvert par défaut ; le rejeu lisible passe`, async () => {
    vider();
    brancherFetch({ articles: null });
    const ev = capture(montant, 'EUR', `CAP-ILL-${montant}`);
    ev.resource.payer = { email_address: 'devine@example.com' };
    assert.equal((await appeler(ev)).statusCode, 500);
    assert.equal(ikeaBlobs.size + kitBlobs.size + lifetimeBlobs.size + foncBlobs.size, 0, 'ni IKEA, ni kit, ni Lifetime, ni skill');
    assert.equal(appelsSkool.length, 0, 'aucune invitation Club');
    brancherFetch({ articles: [{ name: 'Kit Fonctionnalités · 3 skills' }] });
    assert.equal((await appeler(capture(montant, 'EUR', `CAP-ILL-${montant}`))).statusCode, 200);
    assert.equal(acheteursFonc().length, 1);
  });
}

test('Kit Fonctionnalités : les emails (acheteur + alerte) portent l\'en-tête Kit Fonctionnalités ; ceux du kit gardent Kit App Sexy', async () => {
  vider();
  brancherFetch({ email: 'ent@example.com', articles: ['Kit App Sexy + 3 skills'] });
  await appeler(capture('299.00', 'EUR', 'CAP-ENT'));
  const fonc = emailsResend.filter((m) => /Kit Fonctionnalités/.test(m.subject));
  assert.equal(fonc.length, 2);
  for (const m of fonc) {
    assert.match(m.html, />Kit Fonctionnalités · Damien Ospital</);
    assert.doesNotMatch(m.html, /Kit App Sexy · Damien Ospital/);
  }
  const kit = emailsResend.find((m) => m.subject === 'Ton Kit App Sexy est réservé');
  assert.match(kit.html, />Kit App Sexy · Damien Ospital</);
});

test('Kit Fonctionnalités : même capture deux fois = un enregistrement, un email, une place', async () => {
  vider();
  brancherFetch({ articles: [{ name: NOM_1SKILL_KIT }] });
  const ev = capture('97.00', 'EUR', 'CAP-DUP');
  await appeler(ev);
  const rejoue = await appeler(ev);
  assert.equal(rejoue.statusCode, 200);
  assert.equal(placesPrises(), 1);
  assert.equal(acheteursFonc()[0].achats.length, 1);
  assert.equal(emailsResend.filter((m) => m.subject === 'Ton Kit Fonctionnalités est réservé').length, 1, 'le rejeu n\'envoie rien de plus');
});

test('Kit Fonctionnalités : email acheteur en panne → 500, rien marqué fait, la place n\'est pas redoublée au rejeu', async () => {
  vider();
  brancherFetch({ articles: [{ name: NOM_1SKILL_KIT }] });
  const fetchOk = globalThis.fetch;
  globalThis.fetch = async (url, opts) => (String(url).startsWith('https://api.resend.com/') ? new Response('ko', { status: 500 }) : fetchOk(url, opts));
  assert.equal((await appeler(capture('97.00', 'EUR', 'CAP-FKO'))).statusCode, 500);
  assert.equal([...foncBlobs.keys()].filter((k) => k.startsWith('ventes/')).length, 0);
  globalThis.fetch = fetchOk;
  assert.equal((await appeler(capture('97.00', 'EUR', 'CAP-FKO'))).statusCode, 200);
  assert.equal(placesPrises(), 1);
});

test('Kit Fonctionnalités : la 11e vente est acceptée, restantes = 0, endpoint public sans donnée perso', async () => {
  vider();
  const { default: places } = await import('../netlify/functions/kit-fonctionnalites-api.js');
  const lire = async () => places(new Request('https://x/api/kit-fonctionnalites/places'));
  assert.deepEqual(await (await lire()).json(), { restantes: 10, total: 10 });
  for (let i = 1; i <= 11; i++) {
    brancherFetch({ email: `n${i}@example.com`, articles: [{ name: 'Kit Fonctionnalités · 3 skills' }] });
    assert.equal((await appeler(capture('250.00', 'EUR', `CAP-N${i}`))).statusCode, 200, `vente ${i}`);
  }
  assert.equal(placesPrises(), 11);
  assert.equal(acheteursFonc().length, 11, 'la 11e est payée donc enregistrée');
  const rep = await lire();
  assert.equal(rep.headers.get('cache-control'), 'public, max-age=30');
  const corps = await rep.json();
  assert.deepEqual(corps, { restantes: 0, total: 10 });
  assert.ok(!/@/.test(JSON.stringify(corps)));
  assert.equal((await places(new Request('https://x/api/kit-fonctionnalites/places', { method: 'POST' }))).status, 405);
});

// ── Correctifs relecture adverse (30/11) ─────────────────────────────────────
const { createHash: _h } = await import('node:crypto');
const hachage = (e) => _h('sha256').update(e).digest('hex').slice(0, 32);

test('97 € : commande lisible SANS nom d\'article → 500, ni IKEA ni skill (PayPal réessaie)', async () => {
  vider();
  brancherFetch({ articles: [] });
  const rep = await appeler(venteIkea('97.00', 'CAP-VIDE', 'ORD-VIDE'));
  assert.equal(rep.statusCode, 500);
  assert.equal(ikeaBlobs.size, 0);
  assert.equal(foncBlobs.size, 0);
});

test('97 € sans order_id → 500 (jamais IKEA par défaut) ; 500 € sans order_id garde l\'ancien chemin', async () => {
  vider();
  brancherFetch({});
  const ev = venteIkea('97.00', 'CAP-NOORD', 'X');
  delete ev.resource.supplementary_data;
  ev.resource.payer = { email_address: 'membre@example.com' };
  assert.equal((await appeler(ev)).statusCode, 500);
  assert.equal(ikeaBlobs.size, 0);
  vider();
  brancherFetch({});
  const ev2 = venteIkea('500.00', 'CAP-NOORD5', 'X');
  delete ev2.resource.supplementary_data;
  ev2.resource.payer = { email_address: 'membre@example.com' };
  assert.notEqual((await appeler(ev2)).statusCode, 500, 'pas de boucle de réessais');
  assert.equal(foncBlobs.size, 0, 'rien côté Kit Fonctionnalités');
});

test('nom d\'article retouché dans PayPal (tiret, virgule, majuscules) reste reconnu', async () => {
  vider();
  brancherFetch({ articles: [{ name: 'KIT FONCTIONNALITÉS – 1 skill, acheteur Kit App Sexy', description: 'Skill : Brancher les montres' }] });
  assert.equal((await appeler(venteIkea('97.00', 'CAP-TIR', 'ORD-TIR'))).statusCode, 200);
  assert.equal(ikeaBlobs.size, 0);
  assert.deepEqual(acheteursFonc()[0].skills, ['montres']);
});

test('tarif acheteur du kit sans le kit : vente gardée, kit=false, alerte ⚠️ ; avec le kit : kit=true sans alerte', async () => {
  vider();
  brancherFetch({ articles: [{ name: NOM_1SKILL_KIT, description: 'Dicter' }] });
  await appeler(venteIkea('97.00', 'CAP-SANSKIT', 'ORD-SANSKIT'));
  assert.equal(acheteursFonc()[0].kit, false);
  assert.ok(emailsResend.some((m) => /⚠️/.test(m.subject) && /n'a pas le kit/.test(m.html)));
  vider();
  kitBlobs.set(`buyers/${hachage('membre@example.com')}`, { email: 'membre@example.com', rang: 1 });
  brancherFetch({ articles: [{ name: NOM_1SKILL_KIT, description: 'Dicter' }] });
  await appeler(venteIkea('97.00', 'CAP-AVECKIT', 'ORD-AVECKIT'));
  assert.equal(acheteursFonc()[0].kit, true);
  assert.ok(!emailsResend.some((m) => /⚠️/.test(m.subject)));
});

test('variante non lue → skill_a_confirmer ; rejeu après perte des traces : ni 2e place ni 2e email', async () => {
  vider();
  brancherFetch({ articles: [{ name: 'Kit Fonctionnalités · 1 skill' }] });
  await appeler(venteIkea('150.00', 'CAP-REJ', 'ORD-REJ'));
  assert.equal(acheteursFonc()[0].skill_a_confirmer, true);
  for (const k of [...foncBlobs.keys()]) if (k.startsWith('ventes/') || k.startsWith('places/')) foncBlobs.delete(k);
  const avant = emailsResend.length;
  brancherFetch({ articles: [{ name: 'Kit Fonctionnalités · 1 skill' }] });
  assert.equal((await appeler(venteIkea('150.00', 'CAP-REJ', 'ORD-REJ'))).statusCode, 200);
  assert.equal(emailsResend.filter((m) => m.subject === 'Ton Kit Fonctionnalités est réservé').length, 0, `pas de 2e email (avant: ${avant})`);
  assert.equal(placesPrises(), 0, 'aucune nouvelle place réservée : l\'index par capture a répondu');
});

test('10e place : l\'alerte dit de désactiver les 5 liens de lancement', async () => {
  vider();
  for (let i = 1; i <= 10; i++) {
    brancherFetch({ email: `p${i}@example.com`, articles: [{ name: 'Kit Fonctionnalités · 3 skills' }] });
    await appeler(venteIkea('250.00', `CAP-P${i}`, `ORD-P${i}`));
  }
  const alerte = emailsResend.find((m) => /vente n° 10\/10/.test(m.subject));
  assert.match(alerte.subject, /^🔟/);
  for (const id of ['2WBK5MX3G24MC', '7MLME32EW6DZN', 'KPZCMNT7PHYMU', 'XVM6NZK6GLFX4', 'XV64J8NB2F4BC']) assert.match(alerte.html, new RegExp(id));
});

// ── Lancement du jeu (clé 79 € / 119 €, custom_id MC-JEU-) : accès app, montant vérifié, idempotent ─────
test('jeu 79 € (MC-JEU-79) → compte app + mail « Bienvenue dans le jeu », vente tracée, ni IKEA ni Skool ni kit', async () => {
  vider();
  brancherFetch({ email: 'Joueur@Example.com' });
  const rep = await appeler(capture('79.00', 'EUR', 'CAP-J1', 'MC-JEU-79-abc'));
  assert.equal(rep.statusCode, 200);
  assert.equal(JSON.parse(rep.body).acces, 'jeu');
  assert.equal(appelsSkool.length, 0);
  assert.equal(ikeaBlobs.size, 0);
  assert.equal(kitBlobs.size, 0);
  assert.deepEqual(appelsProvision.map((x) => sansVente(x.body)), [{ email: 'joueur@example.com', tier: 'programme' }]);
  assert.deepEqual(venteSansDate(appelsProvision[0].body), { id: 'paypal:CAP-J1', produit: 'jeu', montant: 79, devise: 'EUR', source: 'paypal', canal_id: 'MC-JEU-79-abc' });
  assert.equal(emailsResend.length, 1);
  assert.equal(emailsResend[0].subject, 'Bienvenue dans le jeu');
  const vente = blobs.get('ventes/CAP-J1');
  assert.equal(vente.prix, 79);
  assert.equal(vente.email, 'joueur@example.com');
});

test('jeu : 119 € avec MC-JEU-119 ouvre l\'accès ; montant ≠ custom_id → ignoré, rien ouvert', async () => {
  vider();
  brancherFetch();
  assert.equal(JSON.parse((await appeler(capture('119.00', 'EUR', 'CAP-J2', 'MC-JEU-119-def'))).body).acces, 'jeu');
  brancherFetch();
  const rep = await appeler(capture('79.00', 'EUR', 'CAP-J3', 'MC-JEU-119-ghi'));
  assert.equal(JSON.parse(rep.body).ignore, 'jeu_montant');
  assert.equal(appelsProvision.length, 0);
  brancherFetch();
  assert.equal(JSON.parse((await appeler(capture('40.00', 'EUR', 'CAP-J4', 'MC-JEU-40-x'))).body).ignore, 'jeu_montant');
  assert.equal(appelsProvision.length, 0);
});

test('jeu : webhook rejoué → un seul compte, un seul mail', async () => {
  vider();
  brancherFetch();
  await appeler(capture('79.00', 'EUR', 'CAP-J5', 'MC-JEU-79-rejeu'));
  await appeler(capture('79.00', 'EUR', 'CAP-J5', 'MC-JEU-79-rejeu'));
  assert.equal(appelsProvision.length, 1);
  assert.equal(emailsResend.length, 1);
});

test('Illimité MC-JEU-ILLIM-271 → accès à vie (formule vie, comme les acheteurs à vie), idempotent ; montant faux ignoré', async () => {
  vider();
  brancherFetch({ email: 'Illim@Example.com' });
  const rep = await appeler(capture('271.00', 'EUR', 'CAP-I1', 'MC-JEU-ILLIM-271-abc'));
  assert.equal(JSON.parse(rep.body).acces, 'vie');
  assert.deepEqual(appelsProvision.map((x) => sansVente(x.body)), [{ email: 'illim@example.com', tier: 'programme' }]);
  // Possessions (lot 2) : même mail que l'accès à vie, mais produit `illimite` — la vérité de ce qui a été payé (A2).
  assert.equal(appelsProvision[0].body.vente.produit, 'illimite');
  assert.equal(appelsProvision[0].body.vente.montant, 271);
  assert.equal(emailsResend.length, 1);
  assert.equal(emailsResend[0].subject, 'Bienvenue au club, à vie');
  await appeler(capture('271.00', 'EUR', 'CAP-I1', 'MC-JEU-ILLIM-271-abc'));
  assert.equal(appelsProvision.length, 1);
  assert.equal(emailsResend.length, 1);
  assert.equal(lifetimeBlobs.size, 0);
  brancherFetch();
  assert.equal(JSON.parse((await appeler(capture('231.00', 'EUR', 'CAP-I2', 'MC-JEU-ILLIM-271-def'))).body).ignore, 'illimite_montant');
  assert.equal(JSON.parse((await appeler(capture('300.00', 'EUR', 'CAP-I3', 'MC-JEU-ILLIM-300-x'))).body).ignore, 'illimite_montant');
  assert.equal(appelsProvision.length, 0);
});
