// Clé à 79 € du lancement du jeu (/jeu → /jeu-cle). Voir netlify/lib/jeu-lancement.js.
//   POST {action:'inscrire', prenom, email, q1, q2}  → horloge de 72 h posée à la 1re réponse, lien par mail
//   POST {action:'connexion', email}                  → renvoie le lien si l'e-mail est inscrit (réponse identique sinon)
//   GET  ?t=<jeton>                                   → { prenom, fin, maintenant, prix } (heure du serveur)
//   GET  ?etat=1                                      → { periode, prix, ouverture, fermeture, maintenant } (page /jeu)
//   POST {action:'create', t, renonciation:true}      → commande PayPal au prix décidé ici (79 avant la fin, prix plein après)
//   POST {action:'acheter', renonciation:true}        → achat direct sans clé : 79 € jusqu'au 16/12 23 h 59, puis prix plein (149 € depuis le 30/12)
//   GET  ?etat=testeurs                               → { groupe, places, prix } (page /testeur ; places null si illisible)
//   POST {action:'acheter', testeur:true, …}          → même achat, compté dans les places testeurs ; 409 « complet » sinon
//   POST {action:'capture', order_id}                 → capture au retour de PayPal + vente enregistrée (+ jeton d'offre Illimité)
//   POST {action:'illimite', u}                       → ouvre l'offre Illimité (horloge de 10 min posée une seule fois)
//   POST {action:'create_illimite', u, renonciation}  → commande au total de l'Illimité (figé à l'ouverture) moins le prix payé
//   POST {action:'acheter_illimite', renonciation}    → page /illimite, dès le 14/12 : 350 € jusqu'au 16/12 23 h 59, puis 500 €
// L'accès à l'app s'ouvre dans le webhook paypal-to-skool (custom_id MC-JEU-…), jamais ici.
import { randomUUID } from 'node:crypto';
import { connectLambda } from '@netlify/blobs';
import {
  CUSTOM_ILLIM,
  CUSTOM_PREFIX,
  GRACE_MS,
  LIBELLE_ILLIM,
  prixIllimite,
  totalIllimOffre,
  enregistrerVenteIllim,
  estVenteIllimite,
  jetonIllimite,
  lireOffreIllim,
  montantIllimValide,
  offreIllimVivante,
  ouvrirOffreIllim,
  prixIllimDuCustomId,
  resteIllimite,
  LIBELLE,
  LIBELLE_TESTEUR,
  PREFIX_TESTEUR,
  noterTesteur,
  etatTesteurs,
  placesTesteurs,
  PREFIX_COMMANDE,
  FERMETURE,
  OUVERTURE,
  OUVERTURE_ILLIM,
  FERMETURE_ILLIM,
  cleDuJeton,
  emailPlausible,
  finPrixCle,
  periode,
  periodeIllim,
  prixPublic,
  enregistrerVenteJeu,
  envoyerLien,
  inscrire,
  lireCle,
  montantJeuValide,
  normaliserEmail,
  prixCle,
  prixDuCustomId,
  store,
} from '../lib/jeu-lancement.js';

const paypalBase = () =>
  process.env.PAYPAL_ENV === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

const siteOrigin = () =>
  String(process.env.JEU_ORIGIN || process.env.URL || 'https://www.mobilityclub.co').replace(/\/$/, '');

const accessToken = async () => {
  const credentials = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const response = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!response.ok) throw new Error(`paypal_oauth_${response.status}`);
  return (await response.json()).access_token;
};

const paypalRequest = async (path, { method = 'POST', body, requestId } = {}) => {
  const token = await accessToken();
  const response = await fetch(`${paypalBase()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(requestId ? { 'PayPal-Request-Id': requestId } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
};

const parseBody = (req) => {
  const raw = req.isBase64Encoded ? Buffer.from(req.body || '', 'base64').toString('utf8') : req.body || '';
  if (raw.length > 10_000) throw Object.assign(new Error('payload_too_large'), { statusCode: 413 });
  try {
    return JSON.parse(raw || '{}');
  } catch {
    throw Object.assign(new Error('invalid_json'), { statusCode: 400 });
  }
};

const etatPublic = (cle, now = Date.now()) => ({
  prenom: cle.prenom || '',
  // Clé fermée : jamais une date après la fermeture (« s'est fermée le mercredi 16/12 à 23 h 59 », pas le 18/12).
  fin: finPrixCle(cle, now) || new Date(Math.min(Date.parse(cle.fin), Date.parse(FERMETURE))).toISOString(),
  maintenant: new Date(now).toISOString(),
  prix: prixCle(cle, now),
});

const inscrireAction = async (body, S) => {
  const email = normaliserEmail(body.email);
  if (!emailPlausible(email)) return json(400, { error: 'email_invalide' });
  if (!String(body.q1 || '').trim() || !String(body.q2 || '').trim()) return json(400, { error: 'reponses_requises' });
  const { cle } = await inscrire(S, { prenom: body.prenom, email, q1: body.q1, q2: body.q2, source: body.source });
  await envoyerLien(S, cle, siteOrigin());
  // Même réponse pour un e-mail neuf ou déjà inscrit.
  return json(200, { ok: true, sent: true });
};

const connexion = async (body, S) => {
  const email = normaliserEmail(body.email);
  if (emailPlausible(email)) {
    const cle = await lireCle(S, email);
    if (cle) await envoyerLien(S, cle, siteOrigin());
  }
  return json(200, { ok: true, sent: true });
};

// État de l'offre pour la page /jeu (heure du serveur).
const etatOffre = (now = Date.now()) => ({
  periode: periode(now),
  prix: prixPublic(now),
  prix_illimite: prixIllimite(now),
  ouverture: OUVERTURE,
  fermeture: FERMETURE,
  // L'Illimité a son propre calendrier (page /illimite et carte « L'Illimité » de /jeu).
  periode_illimite: periodeIllim(now),
  ouverture_illimite: OUVERTURE_ILLIM,
  fermeture_illimite: FERMETURE_ILLIM,
  maintenant: new Date(now).toISOString(),
});

const creer = async (body, S) => {
  if (body.renonciation !== true) return json(400, { error: 'renonciation_requise' });
  const cle = await cleDuJeton(S, body.t);
  if (!cle) return json(404, { error: 'cle_inconnue' });
  const prix = prixCle(cle, Date.now(), GRACE_MS);
  const retour = `${siteOrigin()}/jeu-cle?t=${body.t}`;
  return commander(S, { prix, email: cle.email, returnUrl: `${retour}&paypal=return`, cancelUrl: `${retour}&paypal=cancel` });
};

// Achat direct sans clé (à partir du 14/12) : prix décidé ici par la date, jamais par le navigateur.
// Avant l'ouverture, refusé : le 79 € passe seulement par la clé personnelle.
const acheter = async (body, S) => {
  if (body.renonciation !== true) return json(400, { error: 'renonciation_requise' });
  const now = Date.now();
  if (periode(now, GRACE_MS) === 'cle') return json(409, { error: 'pas_encore_ouvert', ouverture: OUVERTURE });
  const prix = prixPublic(now, GRACE_MS);
  const testeur = body.testeur === true;
  if (testeur && (await placesTesteurs(S)) === 0) return json(409, { error: 'complet' });
  return commander(S, {
    prix,
    email: null,
    returnUrl: `${siteOrigin()}/jeu-cle?paypal=return`,
    cancelUrl: `${siteOrigin()}/${testeur ? 'testeur' : 'jeu'}?paypal=cancel`,
    direct: true,
    testeur,
  });
};

const commander = async (S, { prix, email, returnUrl, cancelUrl, direct = false, testeur = false }) => {
  const libelle = testeur ? LIBELLE_TESTEUR : LIBELLE;
  const token = randomUUID();
  const customId = `${CUSTOM_PREFIX}${prix}-${token}`;
  const value = prix.toFixed(2);
  const { response, data } = await paypalRequest('/v2/checkout/orders', {
    requestId: `jeu-create-${token}`,
    body: {
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: `jeu-${prix}`,
          custom_id: customId,
          description: libelle,
          amount: { currency_code: 'EUR', value, breakdown: { item_total: { currency_code: 'EUR', value } } },
          items: [{ name: libelle, quantity: '1', category: 'DIGITAL_GOODS', unit_amount: { currency_code: 'EUR', value } }],
        },
      ],
      payment_source: {
        paypal: {
          ...(email ? { email_address: email } : {}),
          experience_context: {
            brand_name: 'Mobility Club',
            locale: 'fr-FR',
            landing_page: 'NO_PREFERENCE',
            shipping_preference: 'NO_SHIPPING',
            user_action: 'PAY_NOW',
            return_url: returnUrl,
            cancel_url: cancelUrl,
          },
        },
      },
    },
  });
  if (!response.ok) throw new Error(`paypal_create_${response.status}`);
  const approveUrl = data.links?.find((l) => ['payer-action', 'approve'].includes(l.rel))?.href;
  if (!data.id || !approveUrl) throw new Error('paypal_create_incomplete');

  // Trace : la capture vérifie que la commande vient d'ici, et garde la preuve de la renonciation (L221-28).
  await S.setJSON(`${PREFIX_COMMANDE}${encodeURIComponent(data.id)}`, {
    order_id: data.id,
    custom_id: customId,
    prix: value,
    email,
    ...(direct ? { direct: true } : {}),
    ...(testeur ? { testeur: true } : {}),
    renonciation_at: new Date().toISOString(),
  });
  return json(201, { ok: true, prix, approve_url: approveUrl });
};

const capturer = async (body, S) => {
  const orderId = String(body.order_id || '');
  if (!/^[A-Z0-9]{8,40}$/.test(orderId)) return json(400, { error: 'invalid_order' });
  const commande = await S.get(`${PREFIX_COMMANDE}${encodeURIComponent(orderId)}`, { type: 'json' }).catch(() => null);
  if (!commande) return json(404, { error: 'commande_inconnue' });

  // Deux commandes testeur ouvertes pour la dernière place : la seconde s'arrête ici, AVANT d'encaisser.
  if (commande.testeur && (await placesTesteurs(S)) === 0) {
    const dejaPrise = await S.get(`${PREFIX_TESTEUR}${encodeURIComponent(orderId)}`, { type: 'json' }).catch(() => null);
    if (!dejaPrise) return json(409, { error: 'complet' });
  }

  let result = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    requestId: `jeu-capture-${orderId}`,
  });
  // 422 = déjà capturée (double clic, retour rejoué) : on relit la commande.
  if (!result.response.ok && result.response.status === 422) {
    result = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(orderId)}`, { method: 'GET' });
  }
  if (!result.response.ok) throw new Error(`paypal_capture_${result.response.status}`);
  const capture = result.data?.purchase_units?.[0]?.payments?.captures?.[0];
  if (result.data.status !== 'COMPLETED' || capture?.status !== 'COMPLETED') return json(402, { error: 'paiement_incomplet' });

  const customId = capture.custom_id || commande.custom_id;
  if (estVenteIllimite(customId)) {
    const prixIllim = prixIllimDuCustomId(customId);
    if (!montantIllimValide(capture.amount?.value, prixIllim)) {
      console.error('[jeu-cle] illimité : montant inattendu', capture.amount?.value, customId);
      return json(409, { error: 'montant_inattendu' });
    }
    await enregistrerVenteIllim(
      { captureId: capture.id, orderId, prix: prixIllim, montant: capture.amount.value, email: result.data.payer?.email_address || commande.email || null, jeton: commande.illimite || null, direct: commande.direct === true, source: 'capture_site' },
      S
    );
    return json(200, { ok: true, illimite: true, prix: prixIllim });
  }
  const prix = prixDuCustomId(customId);
  if (!montantJeuValide(capture.amount?.value, prix)) {
    console.error('[jeu-cle] montant inattendu', capture.amount?.value, 'prix', prix);
    return json(409, { error: 'montant_inattendu' });
  }
  await enregistrerVenteJeu(
    {
      captureId: capture.id,
      orderId,
      prix,
      montant: capture.amount.value,
      email: result.data.payer?.email_address || commande.email || null,
      source: 'capture_site',
    },
    S
  );
  // Testeur : la place est prise, et pas d'offre Illimité derrière (Salle lui est déjà offerte).
  if (commande.testeur) {
    await noterTesteur(S, orderId, { captureId: capture.id, email: result.data.payer?.email_address || null });
    return json(200, { ok: true, prix, testeur: true });
  }
  const u = await jetonIllimite(S, capture.id);
  return json(200, { ok: true, prix, ...(u ? { illimite: u } : {}) });
};

const etatIllim = (offre, now = Date.now()) => ({
  illimite: totalIllimOffre(offre),
  deja_paye: offre.prix_paye,
  reste: resteIllimite(offre.prix_paye, totalIllimOffre(offre)),
  expire_at: offre.expire_at,
  maintenant: new Date(now).toISOString(),
});

const ouvrirIllim = async (body, S) => {
  const offre = await lireOffreIllim(S, body.u);
  if (!offre || resteIllimite(offre.prix_paye, totalIllimOffre(offre)) === null) return json(404, { error: 'offre_inconnue' });
  if (offre.vendue_at) return json(409, { error: 'deja_illimite' });
  const o = await ouvrirOffreIllim(S, body.u, offre);
  if (!offreIllimVivante(o)) return json(410, { error: 'offre_expiree' });
  return json(200, { ok: true, ...etatIllim(o) });
};

const creerIllim = async (body, S) => {
  if (body.renonciation !== true) return json(400, { error: 'renonciation_requise' });
  const offre = await lireOffreIllim(S, body.u);
  const reste = offre ? resteIllimite(offre.prix_paye, totalIllimOffre(offre)) : null;
  if (!offre || reste === null) return json(404, { error: 'offre_inconnue' });
  if (offre.vendue_at) return json(409, { error: 'deja_illimite' });
  if (!offreIllimVivante(offre, Date.now(), GRACE_MS)) return json(410, { error: 'offre_expiree' });

  return commanderIllim(S, {
    prix: reste,
    email: offre.email || null,
    returnUrl: `${siteOrigin()}/jeu-cle?u=${body.u}&paypal=return`,
    cancelUrl: `${siteOrigin()}/jeu-cle?u=${body.u}&paypal=cancel`,
    trace: { illimite: body.u },
  });
};

// Achat direct de l'Illimité depuis /illimite (dès le 14/12) : prix décidé ici par la date. Pas d'offre
// de 10 min ensuite (on est déjà Illimité). Avant l'ouverture, refusé comme l'achat direct du jeu.
const acheterIllim = async (body, S) => {
  if (body.renonciation !== true) return json(400, { error: 'renonciation_requise' });
  const now = Date.now();
  if (periodeIllim(now, GRACE_MS) === 'cle') return json(409, { error: 'pas_encore_ouvert', ouverture: OUVERTURE_ILLIM });
  return commanderIllim(S, {
    prix: prixIllimite(now, GRACE_MS),
    email: null,
    returnUrl: `${siteOrigin()}/jeu-cle?paypal=return`,
    cancelUrl: `${siteOrigin()}/illimite?paypal=cancel`,
    trace: { direct: true },
  });
};

const commanderIllim = async (S, { prix, email, returnUrl, cancelUrl, trace = {} }) => {
  const token = randomUUID();
  const customId = `${CUSTOM_ILLIM}${prix}-${token}`;
  const value = prix.toFixed(2);
  const { response, data } = await paypalRequest('/v2/checkout/orders', {
    requestId: `jeu-illim-create-${token}`,
    body: {
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: `jeu-illimite-${prix}`,
          custom_id: customId,
          description: LIBELLE_ILLIM,
          amount: { currency_code: 'EUR', value, breakdown: { item_total: { currency_code: 'EUR', value } } },
          items: [{ name: LIBELLE_ILLIM, quantity: '1', category: 'DIGITAL_GOODS', unit_amount: { currency_code: 'EUR', value } }],
        },
      ],
      payment_source: {
        paypal: {
          ...(email ? { email_address: email } : {}),
          experience_context: {
            brand_name: 'Mobility Club',
            locale: 'fr-FR',
            landing_page: 'NO_PREFERENCE',
            shipping_preference: 'NO_SHIPPING',
            user_action: 'PAY_NOW',
            return_url: returnUrl,
            cancel_url: cancelUrl,
          },
        },
      },
    },
  });
  if (!response.ok) throw new Error(`paypal_create_${response.status}`);
  const approveUrl = data.links?.find((l) => ['payer-action', 'approve'].includes(l.rel))?.href;
  if (!data.id || !approveUrl) throw new Error('paypal_create_incomplete');
  await S.setJSON(`${PREFIX_COMMANDE}${encodeURIComponent(data.id)}`, {
    order_id: data.id,
    custom_id: customId,
    prix: value,
    email: email || null,
    ...trace,
    renonciation_at: new Date().toISOString(),
  });
  return json(201, { ok: true, prix, approve_url: approveUrl });
};

export const handler = async (req) => {
  if (req.blobs) connectLambda(req);
  const S = store();
  try {
    if (req.httpMethod === 'GET') {
      if (req.queryStringParameters?.etat === 'testeurs') return json(200, { ...(await etatTesteurs(S)), prix: prixPublic() });
      if (req.queryStringParameters?.etat) return json(200, etatOffre());
      const cle = await cleDuJeton(S, req.queryStringParameters?.t);
      if (!cle) return json(404, { error: 'cle_inconnue' });
      return json(200, etatPublic(cle));
    }
    if (req.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });
    const body = parseBody(req);
    if (body.action === 'inscrire') return await inscrireAction(body, S);
    if (body.action === 'connexion') return await connexion(body, S);
    if (!process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_CLIENT_SECRET) return json(503, { error: 'paypal_not_configured' });
    if (body.action === 'create') return await creer(body, S);
    if (body.action === 'acheter') return await acheter(body, S);
    if (body.action === 'capture') return await capturer(body, S);
    if (body.action === 'illimite') return await ouvrirIllim(body, S);
    if (body.action === 'create_illimite') return await creerIllim(body, S);
    if (body.action === 'acheter_illimite') return await acheterIllim(body, S);
    return json(400, { error: 'invalid_action' });
  } catch (err) {
    console.error('[jeu-cle] erreur:', err?.message);
    return json(err?.statusCode || 502, { error: 'jeu_cle_failed' });
  }
};
