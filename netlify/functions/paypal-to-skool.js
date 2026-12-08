// Webhook PayPal → invitation Skool automatique.
//
// POURQUOI. L'annuel (197 €, paiement unique) se paie sur PayPal, mais l'accès
// au Club vit sur Skool. Jusqu'ici Damien envoyait l'invitation à la main après
// chaque paiement. Cette Function ferme la boucle : PayPal encaisse → Skool
// invite, sans intervention.
//
// LE DANGER, ET COMMENT ON LE TIENT. L'URL d'invitation Skool permet à qui la
// détient d'inviter n'importe qui dans le groupe payant. Trois verrous :
//   1. SIGNATURE — tout événement non signé par PayPal est rejeté. Sans ce
//      verrou, un POST anonyme suffirait à se faire inviter gratuitement.
//   2. MONTANT — on n'invite QUE sur le montant exact de l'annuel. Le même
//      compte PayPal encaisse aussi la librairie du Timer (9/14/17 €) : sans
//      ce filtre, un achat à 9 € ouvrirait un an de Club.
//   3. IDEMPOTENCE — PayPal réémet ses webhooks. Une capture déjà traitée n'est
//      jamais rejouée (store Blobs, clé = id de la capture).
// Le secret Skool ne vit QUE dans les variables d'environnement Netlify. Il ne
// doit jamais apparaître dans le repo ni dans une réponse HTTP.
//
// VARIABLES D'ENVIRONNEMENT REQUISES (Netlify → Site settings → Environment) :
//   SKOOL_INVITE_WEBHOOK   l'URL d'invitation Skool (SECRET)
//   PAYPAL_CLIENT_ID       app REST du dashboard développeur PayPal
//   PAYPAL_CLIENT_SECRET   idem (SECRET)
//   PAYPAL_WEBHOOK_ID      id du webhook créé dans cette même app
//   PAYPAL_MONTANT_ANNUEL  optionnel, défaut « 197.00 »
//   PAYPAL_MONTANTS_ACCEPTES  optionnel, liste séparée par des virgules — sert
//                          aux campagnes à tarif différent (ex. « 197.00,100.00 »
//                          pendant l'offre de retour). Prime sur la variable
//                          ci-dessus. À REMETTRE À « 197.00 » quand la campagne
//                          se termine.
//   PAYPAL_DEVISE          optionnel, défaut « EUR »
//   PAYPAL_ENV             optionnel, « sandbox » pour tester sans encaisser

import { connectLambda, getStore } from '@netlify/blobs';
import { consommerTicket } from '../lib/methode-ikea-tickets.js';
import { ajouterAcheteur, emailBienvenue, normaliserEmail, offre as offreIkea, store as storeIkea } from '../lib/methode-ikea.js';
import { TIER_PRICES } from '../lib/lifetime-ticketing.js';
import { VIE_APRES_HAUSSE } from '../lib/offre-v2.js';
import { traiterVenteKit } from '../lib/kit-app-sexy.js';
import { classerVente, traiterVenteKitFonctionnalites } from '../lib/kit-fonctionnalites.js';
import { accesConfigure, ouvrirAccesApp, enregistrerVenteCadeauApp } from '../lib/acces-app.js';
import {
  enregistrerCadeau,
  envoyerMailAcheteur,
  estVenteCadeau,
  montantCadeauValide,
  store as storeCadeau,
} from '../lib/cadeau.js';
import {
  MONTANTS_SAISON,
  completerEmailVente,
  enregistrerVenteSaison,
  estVenteSaison,
  montantSaisonValide,
  palierDuCustomId,
} from '../lib/saison-edition1.js';
import {
  MONTANTS_ILLIM,
  MONTANTS_JEU,
  PREFIX_COMMANDE as PREFIX_COMMANDE_JEU,
  enregistrerVenteIllim,
  enregistrerVenteJeu,
  estVenteIllimite,
  estVenteJeu,
  montantIllimValide,
  montantJeuValide,
  prixDuCustomId,
  prixIllimDuCustomId,
  store as storeJeu,
} from '../lib/jeu-lancement.js';

// Les montants configurés pour les séries Lifetime. Ils restent séparés de
// PAYPAL_MONTANTS_ACCEPTES : cette variable d'environnement décide si la
// campagne est ouverte, tandis que cette liste décide quelles captures doivent
// alimenter le stock public des séries.
// + 500 € : prix de l'accès à vie depuis la hausse du 27/11 0 h (offre-v2.js VIE_APRES_HAUSSE).
export const MONTANTS_LIFETIME = [...TIER_PRICES, VIE_APRES_HAUSSE].map((price) => Number(price).toFixed(2));

export const estMontantLifetime = (montant) =>
  MONTANTS_LIFETIME.some((attendu) => memeMontant(montant, attendu));

const tracerVenteLifetime = async (captureId, montant, eventId, customId) => {
  if (!estMontantLifetime(montant)) return;
  const prix = Number(String(montant).replace(',', '.')).toFixed(0);
  const key = `${prix}/${encodeURIComponent(captureId)}`;

  // La clé contient l'id de capture : réémissions PayPal et retries réécrivent
  // la même entrée, sans gonfler artificiellement le stock vendu.
  await getStore('lifetime_pass_2026').setJSON(key, {
    prix,
    capture_id: captureId,
    event_id: eventId || null,
    custom_id: customId || null,
    paid_at: new Date().toISOString(),
  });
};

const api = () =>
  process.env.PAYPAL_ENV === 'sandbox'
    ? 'https://api-m.sandbox.paypal.com'
    : 'https://api-m.paypal.com';

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

// ── Décisions pures, testables sans réseau ────────────────────────────────────

// Normalise « 197 », « 197.0 », « 197.00 » sur la même forme. Sans ça, une
// écriture différente côté PayPal ferait échouer une comparaison de chaînes et
// l'acheteur resterait sans accès, en silence.
export const memeMontant = (a, b) => {
  const n = (v) => {
    const x = Number(String(v ?? '').replace(',', '.'));
    return Number.isFinite(x) ? x.toFixed(2) : null;
  };
  const [x, y] = [n(a), n(b)];
  return x !== null && x === y;
};

// Les montants qui ouvrent un accès. UN SEUL par défaut (l'annuel) : le filtre
// existe parce que le même compte PayPal encaisse aussi la librairie du Timer
// (9/14/17 €) — élargir la liste sans raison rouvrirait ce trou.
//
// Une campagne à tarif différent (ex. l'offre de retour des anciens membres,
// /retour-au-club) se déclare ici SANS toucher au code :
//   PAYPAL_MONTANTS_ACCEPTES = "197.00,100.00"
// Sans cette variable, le comportement est exactement celui d'avant : 197,00 €
// seul. Retirer un montant de la liste referme la porte immédiatement — c'est
// ce qu'il faut faire quand une campagne se termine.
export const montantsAttendus = (env = process.env) =>
  String(env.PAYPAL_MONTANTS_ACCEPTES || env.PAYPAL_MONTANT_ANNUEL || '197.00')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

// Ce qu'on accepte de provisionner. Renvoie une RAISON en cas de refus : c'est
// elle qu'on retrouvera dans les logs le jour où un membre dira « j'ai payé et
// je n'ai rien reçu ».
// `attendu.montants` (liste) ou `attendu.montant` (valeur unique) : les deux
// écritures sont acceptées, la liste l'emporte.
export const decider = (evenement, attendu) => {
  const type = evenement?.event_type;
  if (type !== 'PAYMENT.CAPTURE.COMPLETED') return { ok: false, raison: `type_ignore:${type}` };

  const r = evenement.resource || {};
  const montant = r.amount?.value;
  const devise = r.amount?.currency_code;
  const acceptes = Array.isArray(attendu?.montants) ? attendu.montants : [attendu?.montant];

  if (devise !== attendu.devise) return { ok: false, raison: `devise:${devise}` };
  if (!acceptes.some((a) => memeMontant(montant, a))) return { ok: false, raison: `montant:${montant}` };
  if (!r.id) return { ok: false, raison: 'capture_sans_id' };

  return { ok: true, captureId: r.id, orderId: r.supplementary_data?.related_ids?.order_id || null };
};

// Un email malformé enverrait une invitation dans le vide. On refuse plutôt que
// de marquer l'achat « traité » avec une adresse inutilisable.
export const emailValide = (e) =>
  typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

// ── Accès réseau ──────────────────────────────────────────────────────────────

const jeton = async () => {
  const cle = Buffer.from(
    `${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`
  ).toString('base64');

  const rep = await fetch(`${api()}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${cle}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!rep.ok) throw new Error(`oauth ${rep.status}`);
  return (await rep.json()).access_token;
};

// Vérification côté PayPal : c'est LUI qui tranche, on ne réimplémente aucune
// crypto. Toute réponse autre que SUCCESS ⇒ on jette l'événement.
const signatureValide = async (token, headers, evenement) => {
  const h = (nom) => headers[nom] || headers[nom.toLowerCase()] || null;
  const corps = {
    auth_algo: h('paypal-auth-algo'),
    cert_url: h('paypal-cert-url'),
    transmission_id: h('paypal-transmission-id'),
    transmission_sig: h('paypal-transmission-sig'),
    transmission_time: h('paypal-transmission-time'),
    webhook_id: process.env.PAYPAL_WEBHOOK_ID,
    webhook_event: evenement,
  };
  if (Object.values(corps).some((v) => v == null)) return false;

  const rep = await fetch(`${api()}/v1/notifications/verify-webhook-signature`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  });
  if (!rep.ok) return false;
  return (await rep.json()).verification_status === 'SUCCESS';
};

// L'événement de capture ne porte pas toujours l'email du payeur : on remonte
// alors à la commande, qui elle l'a toujours.
// Une seule lecture de la commande par événement : le routage (nom d'article) et l'email du payeur
// s'en servent tous les deux. `lire` est mémoïsé par le handler ; le défaut interroge PayPal.
const lireCommande = async (token, orderId) => {
  const rep = await fetch(`${api()}/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return rep.ok ? rep.json() : null;
};

const emailDuPayeur = async (token, evenement, orderId, lire = (id) => lireCommande(token, id)) => {
  const direct = evenement.resource?.payer?.email_address;
  if (emailValide(direct)) return direct;
  if (!orderId) return null;

  const commande = await lire(orderId);
  const email = commande?.payer?.email_address || commande?.payment_source?.paypal?.email_address;
  return emailValide(email) ? email : null;
};

// ── Méthode IKEA : paiement par lien PayPal hébergé ──────────────────────────
// 97 € = offre avec appels, 49 € = sans appels (montants : METHODE_IKEA_PRIX_APPELS
// / METHODE_IKEA_PRIX_SOLO). Pour chaque capture :
//   1. 97 € : un des 20 tickets du mois est consommé (id de commande, idempotent) ;
//   2. l'acheteur est enregistré : il se connecte à /methode-ikea/acces par code email ;
//   3. l'email de bienvenue part, avec le lien Calendly seulement à 97 €.
// Ces montants n'entrent JAMAIS dans PAYPAL_MONTANTS_ACCEPTES (un an de Club offert).
// Une vente passée par la page /methode-ikea/acces (commande créée par le site) est
// déjà traitée par sa capture côté serveur : on n'y touche pas.
// « Fait » n'est marqué qu'après l'email envoyé : sinon 500, et PayPal réessaie.
export const offreIkeaDuMontant = (montant) =>
  ['avec_appels', 'sans_appels'].map(offreIkea).find((o) => memeMontant(montant, o.prix)) || null;

const origineSite = () => process.env.METHODE_IKEA_ORIGIN || 'https://www.mobilityclub.co';

export const traiterVenteIkea = async (evenement, token, lire) => {
  const r = evenement?.resource || {};
  if (evenement?.event_type !== 'PAYMENT.CAPTURE.COMPLETED') return null;
  if (r.amount?.currency_code !== (process.env.PAYPAL_DEVISE || 'EUR') || !r.id) return null;
  const o = offreIkeaDuMontant(r.amount?.value);
  if (!o) return null;

  const orderId = r.supplementary_data?.related_ids?.order_id || null;
  const S = storeIkea();
  if (orderId && (await S.get(`orders/${encodeURIComponent(orderId)}`, { type: 'json' }))) return { offre: o.id, deja: 'checkout_site' };
  const trace = `paypal_lien/${encodeURIComponent(r.id)}`;
  if (await S.get(trace, { type: 'json' })) return { offre: o.id, deja: 'traite' };

  const quand = new Date(r.create_time || Date.now());
  const date = Number.isNaN(quand.getTime()) ? new Date() : quand;
  if (o.appels) await consommerTicket(orderId || r.id, date);

  const email = normaliserEmail(await emailDuPayeur(token, evenement, orderId, lire));
  if (!email) throw new Error('email_introuvable');
  await ajouterAcheteur(email, {
    source: 'paypal_lien',
    offre: o.id,
    purchase: { offre: o.id, order_id: orderId || r.id, capture_id: r.id, amount: r.amount.value, paid_at: date.toISOString() },
  });
  const envoi = await emailBienvenue(email, origineSite(), { appels: o.appels });
  if (!envoi?.sent) throw new Error('email_bienvenue_non_envoye');
  await S.setJSON(trace, { offre: o.id, order_id: orderId, emailed_at: new Date().toISOString() });
  return { offre: o.id, ok: true };
};

const inviterSurSkool = async (email) => {
  const base = process.env.SKOOL_INVITE_WEBHOOK;
  const url = `${base}${base.includes('?') ? '&' : '?'}email=${encodeURIComponent(email)}`;
  const rep = await fetch(url, { method: 'GET' });
  // On ne loggue jamais `url` : elle contient le secret.
  if (!rep.ok) throw new Error(`skool ${rep.status}`);
};

// ── Handler ───────────────────────────────────────────────────────────────────

export const handler = async (req) => {
  if (req.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });
  if (req.blobs) connectLambda(req);

  // SKOOL_INVITE_WEBHOOK n'est exigé qu'au moment d'inviter (plus bas) : la Méthode IKEA
  // n'en dépend pas et doit fonctionner même si l'invitation Skool n'est pas configurée.
  const requis = ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET', 'PAYPAL_WEBHOOK_ID'];
  const manquantes = requis.filter((v) => !process.env[v]);
  if (manquantes.length) {
    // Fail closed : mal configuré = on n'invite personne. 500 ⇒ PayPal réessaie,
    // donc rien n'est perdu une fois les variables posées.
    console.error('[paypal-to-skool] variables manquantes:', manquantes.join(', '));
    return json(500, { error: 'not_configured' });
  }

  const brut = req.isBase64Encoded
    ? Buffer.from(req.body || '', 'base64').toString('utf8')
    : req.body || '';
  if (brut.length > 100_000) return json(413, { error: 'payload_too_large' });

  let evenement;
  try {
    evenement = JSON.parse(brut || '{}');
  } catch {
    return json(400, { error: 'invalid_json' });
  }

  let token;
  try {
    token = await jeton();
  } catch (err) {
    console.error('[paypal-to-skool] oauth:', err?.message);
    return json(500, { error: 'paypal_oauth_failed' });
  }

  if (!(await signatureValide(token, req.headers || {}, evenement))) {
    // 401 et non 500 : ce n'est pas une panne, c'est un événement qu'on refuse.
    console.warn('[paypal-to-skool] signature refusée, id:', evenement?.id);
    return json(401, { error: 'signature_invalide' });
  }

  // Carte cadeau (offrir.js, custom_id MC-CADEAU-<uuid>) : routée AVANT tout le reste et terminée ici.
  // Le webhook enregistre le cadeau (idempotent par id de capture, même code que la capture côté page) et
  // envoie la confirmation à l'acheteur si elle n'est pas partie ; il n'ouvre AUCUN accès : l'accès app
  // s'ouvre seulement quand le destinataire active son code (/activer).
  if (estVenteCadeau(evenement?.resource?.custom_id)) {
    const r = evenement.resource || {};
    if (evenement.event_type !== 'PAYMENT.CAPTURE.COMPLETED') return json(200, { ok: true, ignore: `type_ignore:${evenement.event_type}` });
    if (!r.id || !montantCadeauValide(r.amount?.value, r.amount?.currency_code)) {
      console.error('[paypal-to-skool] cadeau: montant inattendu', r.amount?.value, r.amount?.currency_code, r.custom_id);
      return json(200, { ok: true, ignore: 'cadeau_montant' });
    }
    try {
      const S = storeCadeau();
      const c = await enregistrerCadeau({
        captureId: r.id,
        orderId: r.supplementary_data?.related_ids?.order_id || null,
        montant: r.amount.value,
        source: 'webhook',
      }, S);
      if (c.orphelin) {
        // Commande inconnue (jamais créée par /offrir) : rien à envoyer, à regarder à la main.
        console.error('[paypal-to-skool] cadeau sans commande, capture:', r.id);
        return json(200, { ok: true, cadeau: 'orphelin' });
      }
      const origine = String(process.env.JEU_ORIGIN || process.env.URL || 'https://www.mobilityclub.co').replace(/\/$/, '');
      await envoyerMailAcheteur(S, c.cadeau, origine);
      // Registre des ventes de l'app (possessions, lot 2) : le cadeau est une vente dès son paiement, sans membre.
      // APRÈS le mail de l'acheteur : une app en panne (ou pas encore à jour) ne doit jamais le retenir. Une erreur
      // rend 500, PayPal rejoue, le mail ne repart pas (verrou) et l'app reçoit la même ligne (idempotente).
      if (accesConfigure()) {
        await enregistrerVenteCadeauApp({ captureId: r.id, montant: r.amount.value, canalId: r.custom_id || null, payeAt: r.create_time });
      }
      console.log('[paypal-to-skool] cadeau', c.deja ? 'déjà enregistré' : 'enregistré', r.id);
      return json(200, { ok: true, cadeau: true, deja: Boolean(c.deja) });
    } catch (err) {
      // 500 : PayPal réessaie ; cadeau et mail sont idempotents.
      console.error('[paypal-to-skool] cadeau non traité:', err?.message);
      return json(500, { error: 'cadeau_failed' });
    }
  }

  // Saison Édition 1 AVANT tout le reste : 97 € est aussi le prix de la Méthode IKEA
  // (avec appels). On route sur le custom_id posé par saison-checkout, jamais sur le
  // montant seul ; le montant doit en plus être celui du palier inscrit dans le custom_id.
  const customId = evenement?.resource?.custom_id;
  const saison = estVenteSaison(customId);
  if (saison) {
    const palier = palierDuCustomId(customId);
    if (!montantSaisonValide(evenement.resource?.amount?.value, palier)) {
      console.error('[paypal-to-skool] saison: montant inattendu', evenement.resource?.amount?.value, customId);
      return json(200, { ok: true, ignore: 'saison_montant' });
    }
  }
  // Lancement du jeu (clé 79 € / 119 €, jeu-cle.js) : routé sur le custom_id, montant = celui du custom_id.
  // Illimité vendu juste après la clé (MC-JEU-ILLIM-<prix>) : même accès que les acheteurs à vie actuels.
  const illim = estVenteIllimite(customId);
  if (illim && !montantIllimValide(evenement.resource?.amount?.value, prixIllimDuCustomId(customId))) {
    console.error('[paypal-to-skool] illimité: montant inattendu', evenement.resource?.amount?.value, customId);
    return json(200, { ok: true, ignore: 'illimite_montant' });
  }
  const jeu = estVenteJeu(customId) && !illim;
  if (jeu && !montantJeuValide(evenement.resource?.amount?.value, prixDuCustomId(customId))) {
    console.error('[paypal-to-skool] jeu: montant inattendu', evenement.resource?.amount?.value, customId);
    return json(200, { ok: true, ignore: 'jeu_montant' });
  }
  const parCustomId = saison || jeu || illim;

  // Lecture de la commande mémoïsée : une seule requête PayPal par événement.
  const commandes = new Map();
  const lire = (orderId) => {
    if (!commandes.has(orderId)) commandes.set(orderId, lireCommande(token, orderId));
    return commandes.get(orderId);
  };
  const payeur = (orderId) => emailDuPayeur(token, evenement, orderId, lire);

  // Kit Fonctionnalités AVANT le kit et IKEA, routé par le NOM D'ARTICLE de la commande : 97 € est
  // aussi la Méthode IKEA (même montant, lien hébergé aussi) et 299 / 599 sont aussi des ventes du kit.
  // Une vente saison porte un custom_id et ne passe jamais ici.
  let fonc = null;
  if (!parCustomId) {
    try {
      fonc = await classerVente(evenement, lire);
    } catch (err) {
      // 500 : on ne devine jamais entre IKEA et skill, PayPal réessaie.
      console.error('[paypal-to-skool] commande illisible à 97 €:', err?.message);
      return json(500, { error: 'commande_illisible' });
    }
  }

  // Kit App Sexy ensuite : 199 € est aussi l'ancien prix Lifetime. Une vente du kit
  // s'arrête ici, elle n'atteint jamais le stock Lifetime ni l'invitation Club.
  // Pour le pack (299 / 599), le kit passe EN PREMIER puis les skills : chaque voie a sa trace
  // idempotente, et un rejeu rattrape celle qui a échoué sans rien doubler.
  // Une vente skill seule n'est pas une vente du kit (montants différents) : traiterVenteKit rend null.
  try {
    const kit = jeu || illim ? null : await traiterVenteKit(evenement, payeur);
    if (kit) console.log('[paypal-to-skool] Kit App Sexy', kit.deja || `vente n° ${kit.rang}`);
    if (kit && !fonc) return json(200, { ok: true, kit: true });
  } catch (err) {
    console.error('[paypal-to-skool] Kit App Sexy non traité:', err?.message);
    return json(500, { error: 'kit_failed' });
  }

  if (fonc) {
    try {
      const r = await traiterVenteKitFonctionnalites(evenement, fonc, payeur);
      console.log('[paypal-to-skool] Kit Fonctionnalités', fonc.offre, r.deja || `vente n° ${r.rang}`);
      return json(200, { ok: true, kit_fonctionnalites: fonc.offre });
    } catch (err) {
      console.error('[paypal-to-skool] Kit Fonctionnalités non traité:', err?.message);
      return json(500, { error: 'kit_fonctionnalites_failed' });
    }
  }

  try {
    const ikea = parCustomId ? null : await traiterVenteIkea(evenement, token, lire);
    if (ikea) console.log('[paypal-to-skool] Méthode IKEA', ikea.offre, ikea.deja || 'accès ouvert');
  } catch (err) {
    // 500 : PayPal réessaie ; ticket et acheteur sont idempotents, l'email n'est marqué envoyé qu'une fois parti.
    console.error('[paypal-to-skool] Méthode IKEA non traitée:', err?.message);
    return json(500, { error: 'methode_ikea_failed' });
  }

  // Paiement en 4× (PayPal Pay Later) : PayPal règle le marchand en UNE fois,
  // la capture porte donc le montant total (100,00 €) et non 25,00 €. Rien de
  // spécial à prévoir ici — à confirmer sur la première vraie transaction.
  const attendu = {
    montants: saison ? MONTANTS_SAISON : jeu ? MONTANTS_JEU : illim ? MONTANTS_ILLIM : montantsAttendus(),
    devise: process.env.PAYPAL_DEVISE || 'EUR',
  };
  const verdict = decider(evenement, attendu);
  if (!verdict.ok) {
    // 200 volontaire : l'événement est légitime, il ne nous concerne pas.
    // Un 500 ferait boucler PayPal sur chaque vente du Timer.
    console.log('[paypal-to-skool] ignoré —', verdict.raison);
    return json(200, { ok: true, ignore: verdict.raison });
  }

  // Le stock représente les paiements réellement capturés, pas les clics ni
  // même la réussite de l'invitation Skool. On l'écrit donc dès que PayPal a
  // signé une capture acceptée. Une panne renvoie 500 pour provoquer un retry.
  try {
    await tracerVenteLifetime(
      verdict.captureId,
      evenement.resource?.amount?.value,
      evenement.id,
      evenement.resource?.custom_id
    );
  } catch (err) {
    console.error('[paypal-to-skool] stock lifetime non écrit:', err?.message);
    return json(500, { error: 'lifetime_stock_failed' });
  }

  if (saison) {
    try {
      await enregistrerVenteSaison({
        captureId: verdict.captureId,
        orderId: verdict.orderId,
        palier: palierDuCustomId(customId),
        montant: evenement.resource?.amount?.value,
        source: 'webhook',
      });
    } catch (err) {
      console.error('[paypal-to-skool] vente saison non écrite:', err?.message);
      return json(500, { error: 'saison_vente_failed' });
    }
  }

  if (jeu) {
    try {
      await enregistrerVenteJeu({
        captureId: verdict.captureId,
        orderId: verdict.orderId,
        prix: prixDuCustomId(customId),
        montant: evenement.resource?.amount?.value,
        source: 'webhook',
      });
    } catch (err) {
      console.error('[paypal-to-skool] vente jeu non écrite:', err?.message);
      return json(500, { error: 'jeu_vente_failed' });
    }
  }

  // Le jeton de l'offre est dans la trace de commande posée par jeu-cle (create_illimite) : il marque l'offre vendue.
  const jetonIllim = illim && verdict.orderId
    ? (await storeJeu().get(`${PREFIX_COMMANDE_JEU}${encodeURIComponent(verdict.orderId)}`, { type: 'json' }).catch(() => null))?.illimite || null
    : null;
  if (illim) {
    try {
      await enregistrerVenteIllim({
        captureId: verdict.captureId,
        orderId: verdict.orderId,
        prix: prixIllimDuCustomId(customId),
        montant: evenement.resource?.amount?.value,
        jeton: jetonIllim,
        source: 'webhook',
      });
    } catch (err) {
      console.error('[paypal-to-skool] vente illimité non écrite:', err?.message);
      return json(500, { error: 'illimite_vente_failed' });
    }
  }

  // Saison Édition 1, jeu et accès à vie : accès direct à l'app (plus de Skool pour ces offres).
  const formule = saison ? 'saison' : jeu ? 'jeu' : illim ? 'vie' : estMontantLifetime(evenement.resource?.amount?.value) ? 'vie' : null;
  if (formule) {
    if (!accesConfigure()) {
      console.error('[paypal-to-skool] variables manquantes: DASHBOARD_ADMIN_TOKEN');
      return json(500, { error: 'not_configured' });
    }
    const email = normaliserEmail(await emailDuPayeur(token, evenement, verdict.orderId, lire));
    if (!email) {
      console.error('[paypal-to-skool] email introuvable, capture:', verdict.captureId);
      return json(500, { error: 'email_introuvable' });
    }
    try {
      // Le produit vendu (possessions, lot 2) : Illimité a son propre produit, même s'il partage le mail de l'accès à vie.
      const produit = illim ? 'illimite' : undefined;
      const r = await ouvrirAccesApp({
        captureId: verdict.captureId, email, formule, montant: evenement.resource?.amount?.value,
        produit, canalId: customId || null, payeAt: evenement.resource?.create_time,
      });
      if (saison) {
        await enregistrerVenteSaison({ captureId: verdict.captureId, orderId: verdict.orderId, palier: palierDuCustomId(customId), montant: evenement.resource?.amount?.value, source: 'webhook' }).catch(() => {});
        await completerEmailVente(verdict.captureId, email).catch(() => {});
      }
      if (jeu) {
        await enregistrerVenteJeu({ captureId: verdict.captureId, orderId: verdict.orderId, prix: prixDuCustomId(customId), montant: evenement.resource?.amount?.value, email, source: 'webhook' }).catch(() => {});
      }
      console.log('[paypal-to-skool] accès app', formule, r.deja ? 'déjà ouvert' : 'ouvert', verdict.captureId);
      return json(200, { ok: true, acces: formule, deja: r.deja });
    } catch (err) {
      console.error('[paypal-to-skool] accès app non ouvert:', err?.message);
      return json(500, { error: 'acces_app_failed' });
    }
  }

  if (!process.env.SKOOL_INVITE_WEBHOOK) {
    console.error('[paypal-to-skool] variables manquantes: SKOOL_INVITE_WEBHOOK');
    return json(500, { error: 'not_configured' });
  }

  const store = getStore('skool_invites');
  const dejaFait = await store.get(verdict.captureId, { type: 'json' }).catch(() => null);
  if (dejaFait) {
    console.log('[paypal-to-skool] déjà traité:', verdict.captureId);
    return json(200, { ok: true, deja_traite: true });
  }

  const email = await emailDuPayeur(token, evenement, verdict.orderId, lire);
  if (!email) {
    // 500 ⇒ PayPal réessaie. Mieux vaut retenter que marquer « fait » sans avoir
    // invité personne : c'est exactement le cas qui produit un membre fantôme.
    console.error('[paypal-to-skool] email introuvable, capture:', verdict.captureId);
    return json(500, { error: 'email_introuvable' });
  }

  try {
    await inviterSurSkool(email);
  } catch (err) {
    console.error('[paypal-to-skool] invitation échouée:', err?.message);
    return json(500, { error: 'skool_failed' });
  }

  // On ne marque « fait » qu'APRÈS l'invitation réussie.
  await store
    .setJSON(verdict.captureId, {
      email,
      montant: evenement.resource?.amount?.value,
      devise: evenement.resource?.amount?.currency_code,
      order_id: verdict.orderId,
      event_id: evenement.id || null,
      invite_at: new Date().toISOString(),
    })
    .catch((err) => console.error('[paypal-to-skool] trace non écrite:', err?.message));

  console.log('[paypal-to-skool] invitation envoyée pour la capture', verdict.captureId);
  return json(200, { ok: true });
};
