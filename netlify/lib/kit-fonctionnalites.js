// Kit Fonctionnalités — vente automatique (lien PayPal hébergé, webhook paypal-to-skool).
//
// POURQUOI LE NOM D'ARTICLE ET PAS LE MONTANT. 97 € est aussi le prix de la Méthode IKEA avec
// appels, et les deux se vendent par lien hébergé (pas de custom_id). Le montant seul ne dit pas
// quelle vente c'est : une vente skill à 97 € ouvrait l'accès IKEA et consommait un ticket d'appel.
// On lit donc la commande PayPal (purchase_units[].items[].name) et on route sur son nom.
// À 97 €, une commande illisible lève une erreur (500, PayPal réessaie) : jamais IKEA par défaut.
//
// CE QUE FAIT UNE VENTE : enregistrement dans le store `kit_fonctionnalites` (cohérence par défaut :
// `strong` casse les handlers Lambda en prod ; l'idempotence repose sur onlyIfNew), rang de
// prévente (compteur UNIQUE pour toutes les offres), email acheteur, alerte à Damien.
// « Fait » n'est marqué qu'après l'email acheteur envoyé (sinon 500) ; l'alerte ne bloque jamais.
// Prévente : livraison le 15 décembre 2026, remboursé si non livré (CGV).

import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { envoyerEmail, normaliserEmail } from './methode-ikea.js';
import { gabarit, p, espaceUrl, boutonEspace } from './kit-app-sexy.js';

export const STORE = 'kit_fonctionnalites';
export const TOTAL_PLACES = 10;
export const SKILLS = ['dicter', 'materiel', 'montres'];
export const LIBELLE_SKILL = {
  dicter: 'Dicter sa séance',
  materiel: 'Adapter la séance au matériel',
  montres: 'Brancher les montres',
};
export const CGV_URL = 'https://www.mobilityclub.co/cgv-kit-fonctionnalites.html';

// Liens « plein prix » (après les 10 places) : null tant que Damien ne les a pas créés, le front
// garde alors les liens de lancement.
export const LIENS_PLEIN_PRIX = {
  '1skill-kit': null, // 200 €
  '1skill': null, // 300 €
  '3skills-kit': null, // 400 €
  '3skills': null, // 500 €
  pack: null, // 599 €
};

export const store = () => getStore({ name: STORE });

// Montants qui obligent à lire la commande : ceux des offres Kit Fonctionnalités (lancement et
// plein prix). Les autres ventes du site ne déclenchent aucun appel supplémentaire à PayPal.
const MONTANTS_A_LIRE = ['97.00', '150.00', '200.00', '250.00', '299.00', '300.00', '400.00', '500.00', '599.00'];
const MONTANTS_PACK = ['299.00', '599.00'];
const fmt = (v) => {
  const x = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(x) ? x.toFixed(2) : null;
};

const hash = (email) => createHash('sha256').update(email).digest('hex').slice(0, 32);
const sansAccent = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ── Identification ───────────────────────────────────────────────────────────

// Une variante PayPal peut se loger dans le nom, la description ou le sku : on cherche partout.
const skillDe = (item) => {
  const t = sansAccent(`${item?.name || ''} ${item?.description || ''} ${item?.sku || ''}`);
  if (/dicter/.test(t)) return 'dicter';
  if (/materiel/.test(t)) return 'materiel';
  if (/montre/.test(t)) return 'montres';
  return null;
};

// Le préfixe et le motif « N skill(s) » décident, pas le nom exact : les liens plein prix auront
// un suffixe « (plein prix) ».
export const identifierOffre = (items = []) => {
  for (const item of items) {
    const nom = sansAccent(item?.name).trim();
    if (nom.startsWith('kit app sexy + 3 skills')) return { offre: 'pack', skills: [...SKILLS], skill: null, kit_acheteur: true, article: item.name };
    if (!nom.startsWith('kit fonctionnalites')) continue;
    const kit = /acheteur kit app sexy/.test(nom);
    if (/\b3 skills\b/.test(nom)) return { offre: kit ? '3skills-kit' : '3skills', skills: [...SKILLS], skill: null, kit_acheteur: kit, article: item.name };
    if (/\b1 skill\b/.test(nom)) {
      const skill = skillDe(item);
      return { offre: kit ? '1skill-kit' : '1skill', skills: skill ? [skill] : [], skill, kit_acheteur: kit, article: item.name };
    }
  }
  return null;
};

// Renvoie l'offre Kit Fonctionnalités de cette capture, ou null si ce n'en est pas une.
// `lireCommande(orderId)` renvoie la commande PayPal (ou null) ; appelée une fois par événement.
export const classerVente = async (evenement, lireCommande) => {
  const r = evenement?.resource || {};
  if (evenement?.event_type !== 'PAYMENT.CAPTURE.COMPLETED') return null;
  if (r.amount?.currency_code !== (process.env.PAYPAL_DEVISE || 'EUR') || !r.id) return null;
  const montant = fmt(r.amount?.value);
  if (!MONTANTS_A_LIRE.includes(montant)) return null;

  const orderId = r.supplementary_data?.related_ids?.order_id || null;
  let commande = null;
  try { commande = orderId ? await lireCommande(orderId) : null; } catch { commande = null; }
  const lisible = Array.isArray(commande?.purchase_units);

  if (!lisible) {
    // 97 € = aussi IKEA : on ne devine pas, PayPal réessaiera.
    if (montant === '97.00') throw new Error('commande_illisible');
    // 299 / 599 ne sont que le pack : le kit le traite déjà par le montant, les skills suivent.
    if (MONTANTS_PACK.includes(montant)) return { offre: 'pack', skills: [...SKILLS], skill: null, kit_acheteur: true, article: null };
    return null;
  }
  const items = commande.purchase_units.flatMap((u) => (Array.isArray(u?.items) ? u.items : []));
  return identifierOffre(items);
};

// ── Données ──────────────────────────────────────────────────────────────────

export const placesPrises = async () => (await store().list({ prefix: 'places/' })).blobs.length;
export const placesRestantes = async () => Math.max(0, TOTAL_PLACES - (await placesPrises()));

// Rang de prévente : on RÉSERVE la place de façon atomique (onlyIfNew), le perdant passe au suivant.
// Une vente après la 10e reste acceptée (payée) et prend le rang suivant.
const ESSAIS = 50;
export const attribuerPlace = async (email, captureId) => {
  const S = store();
  const { blobs } = await S.list({ prefix: 'places/' });
  // Rejeu après un email en échec : la place de CETTE capture existe déjà, on la reprend au lieu
  // d'en réserver une seconde (le compteur serait faussé et un acheteur compterait pour deux).
  for (const b of blobs) {
    const deja = await S.get(b.key, { type: 'json' });
    if (deja?.capture_id === captureId) return Number(b.key.split('/')[1]);
  }
  let n = blobs.length + 1;
  for (let i = 0; i < ESSAIS; i++, n++) {
    const r = await S.setJSON(`places/${n}`, { email, capture_id: captureId, at: new Date().toISOString() }, { onlyIfNew: true });
    if (r?.modified !== false) return n;
    // Plantage entre la réservation et la trace : le rejeu retrouve SA place (même capture), pas une autre.
    const deja = await S.get(`places/${n}`, { type: 'json' });
    if (deja?.capture_id === captureId) return n;
  }
  throw new Error('place_indisponible');
};

const enregistrerAcheteur = async (email, vente, achat) => {
  const S = store();
  const key = `acheteurs/${hash(email)}`;
  const actuel = await S.get(key, { type: 'json' });
  const now = new Date().toISOString();
  const record = {
    ...actuel,
    email,
    skills: [...new Set([...(actuel?.skills || []), ...vente.skills])],
    kit: Boolean(actuel?.kit || vente.offre === 'pack' || vente.kit_acheteur),
    achats: [...(actuel?.achats || []).filter((a) => a.capture_id !== achat.capture_id), achat],
    created_at: actuel?.created_at || now,
    updated_at: now,
  };
  await S.setJSON(key, record);
  return record;
};

// ── Emails ───────────────────────────────────────────────────────────────────

export const LIBELLE_OFFRE = {
  '1skill-kit': '1 skill (tarif acheteur Kit App Sexy)',
  '1skill': '1 skill',
  '3skills-kit': '3 skills (tarif acheteur Kit App Sexy)',
  '3skills': '3 skills',
  pack: 'Kit App Sexy + 3 skills',
};

const ceQueTuAchetes = (vente) => {
  if (vente.offre === 'pack') return `Le Kit App Sexy, plus les 3 skills : ${SKILLS.map((s) => LIBELLE_SKILL[s]).join(', ')}.`;
  if (vente.offre.startsWith('3skills')) return `Les 3 skills : ${SKILLS.map((s) => LIBELLE_SKILL[s]).join(', ')}.`;
  return vente.skill ? `1 skill : ${LIBELLE_SKILL[vente.skill]}.` : '1 skill. Je te confirme par email lequel tu as choisi.';
};

export const emailAcheteur = (to, vente, rang) => envoyerEmail({
  to,
  subject: 'Ton Kit Fonctionnalités est réservé',
  replyTo: process.env.KIT_ALERTE || 'founder@mobilityclub.co',
  html: gabarit('Merci. Ta prévente est enregistrée.', `
    ${p(ceQueTuAchetes(vente), '#F5F5F3')}
    ${p('<b style="color:#F5F5F3">Livraison le 15 décembre 2026</b> dans ton espace.')}
    ${boutonEspace()}
    ${p(`Connecte-toi avec l'email de ton paiement (${to}) : tu reçois un code à 6 chiffres, sans mot de passe. ${espaceUrl()}`, '#8C908D')}
    ${p(`Si ce n'est pas livré, tu es remboursé. Les conditions sont dans les <a href="${CGV_URL}" style="color:#3ECFA0">CGV</a>.`, '#8C908D')}
    ${p('Damien', '#F5F5F3')}`),
  devLog: { kit_fonctionnalites: true, offre: vente.offre, rang },
});

const emailAlerte = (email, vente, achat, rang) => envoyerEmail({
  to: process.env.KIT_ALERTE || 'founder@mobilityclub.co',
  subject: `Kit Fonctionnalités · vente n° ${rang}/${TOTAL_PLACES} · ${achat.montant} €`,
  html: gabarit(`Vente n° ${rang}/${TOTAL_PLACES}`, `
    ${p(`<b style="color:#F5F5F3">${email}</b> · ${achat.montant} € · ${LIBELLE_OFFRE[vente.offre]}`)}
    ${p(`Skill : ${vente.offre === 'pack' || vente.offre.startsWith('3skills') ? 'les 3' : (vente.skill ? LIBELLE_SKILL[vente.skill] : 'skill non lu')}`)}
    ${p(`Place n° ${rang} sur ${TOTAL_PLACES}${rang > TOTAL_PLACES ? ' (au-delà des places de lancement)' : ''}`)}
    ${p(`Capture PayPal : ${achat.capture_id}`, '#8C908D')}`),
});

// ── Webhook ──────────────────────────────────────────────────────────────────

// `vente` vient de classerVente. Idempotent par capture ; « fait » seulement après l'email acheteur.
export const traiterVenteKitFonctionnalites = async (evenement, vente, emailDuPayeur) => {
  const r = evenement.resource;
  const S = store();
  const trace = `ventes/${encodeURIComponent(r.id)}`;
  if (await S.get(trace, { type: 'json' })) return { deja: 'traite' };

  const orderId = r.supplementary_data?.related_ids?.order_id || null;
  const email = normaliserEmail(await emailDuPayeur(orderId));
  if (!email) throw new Error('email_introuvable');

  const quand = new Date(r.create_time || Date.now());
  const achat = {
    capture_id: r.id,
    order_id: orderId,
    montant: r.amount.value,
    offre: vente.offre,
    skill: vente.skill,
    article: vente.article,
    paid_at: (Number.isNaN(quand.getTime()) ? new Date() : quand).toISOString(),
  };
  const rang = await attribuerPlace(email, r.id);
  await enregistrerAcheteur(email, vente, { ...achat, rang });
  const envoi = await emailAcheteur(email, vente, rang);
  if (!envoi?.sent) throw new Error('email_acheteur_non_envoye');
  await emailAlerte(email, vente, achat, rang).catch((err) => console.error('[kit-fonctionnalites] alerte vente:', err?.message));
  await S.setJSON(trace, { rang, offre: vente.offre, emailed_at: new Date().toISOString() });
  return { ok: true, rang, offre: vente.offre };
};
