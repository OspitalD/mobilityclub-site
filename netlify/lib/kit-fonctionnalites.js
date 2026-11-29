// Kit Fonctionnalités — vente automatique (lien PayPal hébergé, webhook paypal-to-skool).
//
// POURQUOI LE NOM D'ARTICLE ET PAS LE MONTANT. 97 € est aussi le prix de la Méthode IKEA avec
// appels, et les deux se vendent par lien hébergé (pas de custom_id). Le montant seul ne dit pas
// quelle vente c'est : une vente skill à 97 € ouvrait l'accès IKEA et consommait un ticket d'appel.
// On lit donc la commande PayPal (purchase_units[].items[].name) et on route sur son nom.
// Une commande illisible à un montant de la grille lève une erreur (500, PayPal réessaie) : jamais
// IKEA, kit seul ou accès à vie par défaut.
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
const PAYPAL_NCP = 'https://www.paypal.com/ncp/payment/';
export const LIENS_PLEIN_PRIX = {
  '1skill-kit': `${PAYPAL_NCP}BFZGRWU9W2U64`, // 200 €
  '1skill': `${PAYPAL_NCP}2JN93UZX5NW4U`, // 300 €
  '3skills-kit': `${PAYPAL_NCP}73UF5HFTBNCD2`, // 400 €
  '3skills': `${PAYPAL_NCP}SXXEXCHW7R5Q4`, // 500 €
  pack: `${PAYPAL_NCP}9WN8JDLALRJQA`, // 599 €
};
export const ENTETE_EMAIL = 'Kit Fonctionnalités · Damien Ospital';

export const store = () => getStore({ name: STORE });

// ── Livraison des skills (espace acheteur) ───────────────────────────────────
// La date est figée dans le code (promesse publique des CGV) : aucune variable d'environnement ne
// peut l'avancer. Avant elle, aucun lien. Après elle, le lien n'apparaît qu'une fois le zip déposé.
//   skills/<slug>        octets du zip (déposés par scripts/deposer-skills.mjs)
//   skills-meta/<slug>   { octets, depose_le }
export const LIVRAISON_SKILLS = '2026-12-15T00:00:00+01:00';
export const SKILL_MAX_OCTETS = 5_000_000; // une Function ne rend pas plus de ~6 Mo

const ID_ACHETEUR = /^[0-9a-f]{32}$/;
// L'id vient de la SESSION (hash de l'email ou id de la fiche du kit), jamais d'une requête.
export const acheteurSkills = async (id, S = store()) => (ID_ACHETEUR.test(String(id)) ? S.get(`acheteurs/${id}`, { type: 'json' }) : null);

// a_venir : date pas atteinte · disponible : date passée ET zip déposé · en_preparation : date passée, rien déposé.
export const etatSkill = async (slug, maintenant = new Date(), S = store()) => {
  if (!SKILLS.includes(slug)) return null;
  if (maintenant.getTime() < Date.parse(LIVRAISON_SKILLS)) return 'a_venir';
  return (await S.get(`skills-meta/${slug}`, { type: 'json' })) ? 'disponible' : 'en_preparation';
};

// Ce que voit l'acheteur : SES skills seulement. Le lien n'existe que dans l'état « disponible ».
export const skillsVus = async (acheteur, maintenant = new Date()) => {
  const slugs = SKILLS.filter((s) => (acheteur?.skills || []).includes(s));
  return Promise.all(slugs.map(async (slug) => {
    const etat = await etatSkill(slug, maintenant);
    return { slug, titre: LIBELLE_SKILL[slug], date: LIVRAISON_SKILLS, etat, ...(etat === 'disponible' ? { url: `/api/kit-app-sexy/skill/${slug}` } : {}) };
  }));
};

// → { octets } | { erreur: 'invalid_slug' | 'invalid_zip' | 'too_large' }
export const deposerSkill = async (slug, octets, S = store()) => {
  if (!SKILLS.includes(slug)) return { erreur: 'invalid_slug' };
  // « PK » : un zip commence par ses octets magiques.
  if (!octets?.length || octets[0] !== 0x50 || octets[1] !== 0x4b) return { erreur: 'invalid_zip' };
  if (octets.length > SKILL_MAX_OCTETS) return { erreur: 'too_large' };
  await S.set(`skills/${slug}`, octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength));
  await S.setJSON(`skills-meta/${slug}`, { octets: octets.length, depose_le: new Date().toISOString() });
  return { octets: octets.length };
};

export const lireSkill = async (slug, S = store()) => {
  if (!SKILLS.includes(slug)) return null;
  const d = await S.get(`skills/${slug}`, { type: 'arrayBuffer' });
  return d ? Buffer.from(d) : null;
};

// Montants qui obligent à lire la commande : ceux des offres Kit Fonctionnalités (lancement et
// plein prix). Les autres ventes du site ne déclenchent aucun appel supplémentaire à PayPal.
const MONTANTS_A_LIRE = ['97.00', '150.00', '200.00', '250.00', '299.00', '300.00', '400.00', '500.00', '599.00'];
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
    // On ne devine jamais : plusieurs montants de la grille sont aussi ceux d'une autre offre
    // (97 IKEA, 299 / 599 kit seul, 500 accès à vie) et une vente payée ne doit pas se perdre en
    // silence. 500 : PayPal réessaiera jusqu'à ce que la commande soit lisible.
    throw new Error('commande_illisible');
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
    ${p('Damien', '#F5F5F3')}`, ENTETE_EMAIL),
  devLog: { kit_fonctionnalites: true, offre: vente.offre, rang },
});

const emailAlerte = (email, vente, achat, rang) => envoyerEmail({
  to: process.env.KIT_ALERTE || 'founder@mobilityclub.co',
  subject: `Kit Fonctionnalités · vente n° ${rang}/${TOTAL_PLACES} · ${achat.montant} €`,
  html: gabarit(`Vente n° ${rang}/${TOTAL_PLACES}`, `
    ${p(`<b style="color:#F5F5F3">${email}</b> · ${achat.montant} € · ${LIBELLE_OFFRE[vente.offre]}`)}
    ${p(`Skill : ${vente.offre === 'pack' || vente.offre.startsWith('3skills') ? 'les 3' : (vente.skill ? LIBELLE_SKILL[vente.skill] : 'skill non lu')}`)}
    ${p(`Place n° ${rang} sur ${TOTAL_PLACES}${rang > TOTAL_PLACES ? ' (au-delà des places de lancement)' : ''}`)}
    ${p(`Capture PayPal : ${achat.capture_id}`, '#8C908D')}`, ENTETE_EMAIL),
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
