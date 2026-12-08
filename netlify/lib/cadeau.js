// Offrir le jeu (carte cadeau de Noël, 79 €) — calque de jeu-lancement.js (07/12/2026).
// Parcours : /offrir → commande PayPal créée au prix décidé PAR LE SERVEUR (79 €, jusqu'au 24/12 23 h 59 Paris,
// ensuite l'offre cadeau est fermée) → capture (montant exact 79,00 EUR vérifié) → code cadeau unique de 8 caractères
// → mail de confirmation à l'acheteur (carte PDF jointe + lien /carte-cadeau?c=<code>) → à la date choisie, mail au
// destinataire (tâche planifiée offrir-envoi.js) → /activer?c=<code> : l'accès app à vie s'ouvre À L'ACTIVATION
// seulement, par la même fonction que la branche MC-JEU (acces-app.js ouvrirAccesApp, formule « jeu »).
// Jamais de prix barré ni de « −X € ».
//
// IDEMPOTENCE : toutes les « une seule fois » passent par blobs-conditionnel.js (set + onlyIfNew, vérifié) :
// setJSON ignore onlyIfNew dans @netlify/blobs 10.7.x, et aucune lecture « strong » n'est exigée (handlers Lambda).
//   ventes/<captureId>       → { code }       : capture côté page ET webhook ne créent qu'un cadeau ;
//   cadeaux/<code>           → le cadeau ;
//   file/<code>              → index des cadeaux pas encore envoyés au destinataire (lu par la tâche planifiée) ;
//   envois/<code>            → verrou d'envoi au destinataire (une seule fois même si la tâche tourne deux fois) ;
//   mails-acheteur/<code>    → verrou du mail de confirmation à l'acheteur ;
//   activations/<code>       → verrou d'activation (un seul e-mail peut utiliser le code).
import { randomBytes } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { envoyerEmail } from './methode-ikea.js';
import { ecrireSiNouveau } from './blobs-conditionnel.js';
import { carteCadeauPdf } from './cadeau-pdf.js';

export const STORE = 'cadeaux_noel';
export const PREFIX_COMMANDE = 'commandes/';
export const PREFIX_VENTE = 'ventes/';
export const PREFIX_CADEAU = 'cadeaux/';
export const PREFIX_FILE = 'file/';
export const PREFIX_ENVOI = 'envois/';
export const PREFIX_MAIL_ACHETEUR = 'mails-acheteur/';
export const PREFIX_ACTIVATION = 'activations/';
export const CUSTOM_PREFIX = 'MC-CADEAU-';

export const PRIX = 79;
export const MONTANT = PRIX.toFixed(2);
export const LIBELLE = 'Mobility Club — Le jeu + Habitude, à vie (cadeau)';
// 24/12/2026 23 h 59 59 heure de Paris (UTC+1 en décembre) : l'offre est ouverte tant que now < 25/12 0 h Paris.
export const DERNIER_JOUR = '2026-12-24';
export const FIN_OFFRE = Date.parse('2026-12-25T00:00:00+01:00');
// Heure d'envoi d'un cadeau daté : 8 h du matin, heure de Paris (toutes les dates possibles sont en décembre → +01:00).
export const HEURE_ENVOI = '08:00:00+01:00';
export const MOT_MAX = 280;

export const store = () => getStore(STORE);

// Sans 0/O ni 1/I (ni L, trop proche du 1 à l'écrit) : 31 caractères lisibles à voix haute.
export const ALPHABET_CODE = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_RE = new RegExp(`^[${ALPHABET_CODE}]{8}$`);
export const nouveauCode = () => {
  let code = '';
  while (code.length < 8) {
    // Rejet des octets ≥ 248 (= 8 × 31) : tirage uniforme sur l'alphabet.
    for (const b of randomBytes(16)) {
      if (b < 248 && code.length < 8) code += ALPHABET_CODE[b % 31];
    }
  }
  return code;
};
export const normaliserCode = (c) => String(c || '').trim().toUpperCase().replace(/[\s-]/g, '');

export const normaliserEmail = (e) => String(e || '').trim().toLowerCase();
export const emailPlausible = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normaliserEmail(e)) && normaliserEmail(e).length <= 254;
const texte = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export const offreOuverte = (now = Date.now()) => Number(now) < FIN_OFFRE;
export const estVenteCadeau = (customId) => typeof customId === 'string' && customId.startsWith(CUSTOM_PREFIX);

const memeMontant = (a, b) => {
  const n = (v) => {
    const x = Number(String(v ?? '').replace(',', '.'));
    return Number.isFinite(x) ? x.toFixed(2) : null;
  };
  return n(a) !== null && n(a) === n(b);
};
export const montantCadeauValide = (montant, devise = 'EUR') => devise === 'EUR' && memeMontant(montant, PRIX);

// Date du jour à Paris, « AAAA-MM-JJ ».
export const aujourdhuiParis = (now = Date.now()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));

// Pur : la date d'envoi choisie → instant d'envoi (ISO). 'maintenant' | 'AAAA-MM-JJ' entre aujourd'hui (Paris) et le 24/12.
// Vide = 24/12 (défaut). Renvoie null si invalide.
export const instantEnvoi = (choix, now = Date.now()) => {
  const c = String(choix ?? '').trim() || DERNIER_JOUR;
  if (c === 'maintenant') return { envoi: 'maintenant', envoi_at: new Date(now).toISOString() };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(c)) return null;
  if (c < aujourdhuiParis(now) || c > DERNIER_JOUR) return null;
  const t = Date.parse(`${c}T${HEURE_ENVOI}`);
  if (!Number.isFinite(t)) return null;
  return { envoi: c, envoi_at: new Date(t).toISOString() };
};

// Pur : valide le formulaire. Renvoie { erreur } ou { donnees }.
export const validerFormulaire = (body, now = Date.now()) => {
  const acheteur = { prenom: texte(body.acheteur_prenom, 60), email: normaliserEmail(body.acheteur_email) };
  const destinataire = { prenom: texte(body.destinataire_prenom, 60), email: normaliserEmail(body.destinataire_email) };
  if (!acheteur.prenom || !destinataire.prenom) return { erreur: 'prenom_requis' };
  if (!emailPlausible(acheteur.email) || !emailPlausible(destinataire.email)) return { erreur: 'email_invalide' };
  const motBrut = String(body.mot ?? '').replace(/\s+/g, ' ').trim();
  if ([...motBrut].length > MOT_MAX) return { erreur: 'mot_trop_long' };
  const envoi = instantEnvoi(body.envoi, now);
  if (!envoi) return { erreur: 'date_invalide' };
  return { donnees: { acheteur, destinataire, mot: motBrut, ...envoi } };
};

export const lireCadeau = async (S, code) =>
  CODE_RE.test(code) ? S.get(`${PREFIX_CADEAU}${code}`, { type: 'json' }).catch(() => null) : null;

const ecrireOuLever = async (S, cle, valeur) => {
  const r = await ecrireSiNouveau(S, cle, valeur);
  if (!r.ok && r.raison !== 'conflit') throw new Error(`blobs_${r.raison}`);
  return r.ok;
};

// Enregistre le cadeau d'une capture. Idempotent par id de capture (capture côté page ET webhook) : le premier
// qui pose ventes/<captureId> choisit le code ; un appel suivant rend le même code (et répare un cadeau à moitié écrit).
// Ne touche JAMAIS à l'accès app : il s'ouvre à l'activation.
export const enregistrerCadeau = async ({ captureId, orderId, montant, source }, S = store(), now = Date.now()) => {
  if (!captureId) throw new Error('capture_sans_id');
  const commande = orderId ? await S.get(`${PREFIX_COMMANDE}${encodeURIComponent(orderId)}`, { type: 'json' }).catch(() => null) : null;
  const venteKey = `${PREFIX_VENTE}${encodeURIComponent(captureId)}`;

  let vente = await S.get(venteKey, { type: 'json' }).catch(() => null);
  let deja = Boolean(vente?.code);
  if (!deja) {
    if (!commande) return { orphelin: true };
    let code = nouveauCode();
    for (let i = 0; i < 5 && (await S.get(`${PREFIX_CADEAU}${code}`, { type: 'json' }).catch(() => null)); i++) code = nouveauCode();
    const pose = await ecrireOuLever(S, venteKey, { code, order_id: orderId || null, at: new Date(now).toISOString() });
    vente = pose ? { code } : await S.get(venteKey, { type: 'json' });
    deja = !pose;
  }
  const code = vente.code;
  const existant = await S.get(`${PREFIX_CADEAU}${code}`, { type: 'json' }).catch(() => null);
  if (existant) return { deja: true, code, cadeau: existant };
  if (!commande) return { orphelin: true, code };

  const cadeau = {
    code,
    capture_id: captureId,
    order_id: orderId || null,
    montant: String(montant),
    acheteur: commande.acheteur,
    destinataire: commande.destinataire,
    mot: commande.mot || '',
    envoi: commande.envoi,
    envoi_at: commande.envoi_at,
    source,
    cree_at: new Date(now).toISOString(),
    envoye_at: null,
    active_at: null,
  };
  const ecrit = await ecrireOuLever(S, `${PREFIX_CADEAU}${code}`, cadeau);
  if (!ecrit) {
    const autre = await S.get(`${PREFIX_CADEAU}${code}`, { type: 'json' });
    if (autre?.capture_id !== captureId) throw new Error('collision_code');
    return { deja: true, code, cadeau: autre };
  }
  await S.setJSON(`${PREFIX_FILE}${code}`, { envoi_at: cadeau.envoi_at });
  return { deja, code, cadeau };
};

// ── Mails (brouillons Claude, à relire par Damien) ─────────────────────────────────────────────────
const p = (t) => `<p style="font-size:15px;line-height:1.55;margin:0 0 14px">${t}</p>`;
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bouton = (href, txt) =>
  `<p style="margin:22px 0"><a href="${href}" style="display:inline-block;background:#3ECFA0;color:#0D0F0E;font-weight:800;text-decoration:none;padding:14px 22px;border-radius:27px">${txt}</a></p>`;
const dateEnvoiLisible = (c) =>
  c.envoi === 'maintenant'
    ? 'tout de suite'
    : `le ${new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(c.envoi_at))} au matin`;

// <!-- brouillon Claude -->
export const mailAcheteur = (cadeau, origine) => {
  const lienCarte = `${origine}/carte-cadeau?c=${cadeau.code}`;
  return envoyerEmail({
    to: cadeau.acheteur.email,
    replyTo: 'damien@mobilityclub.co',
    subject: `Ta carte cadeau pour ${cadeau.destinataire.prenom}`,
    devLog: { lienCarte },
    attachments: [{ filename: `carte-cadeau-${cadeau.code}.pdf`, content: carteCadeauPdf(cadeau).toString('base64') }],
    html: `<!-- brouillon Claude --><div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0D0F0E">
  ${p(`Salut ${esc(cadeau.acheteur.prenom)},`)}
  ${p(`Merci ! ${esc(cadeau.destinataire.prenom)} reçoit le jeu + Habitude, à vie. Je lui envoie un mail ${esc(dateEnvoiLisible(cadeau))}${cadeau.mot ? ', avec ton mot' : ''}.`)}
  ${p(`Ton code cadeau : <b style="font-family:Menlo,monospace;font-size:18px;letter-spacing:2px">${esc(cadeau.code)}</b>`)}
  ${p('Tu veux la donner en main propre ? La carte est en pièce jointe, et aussi ici, prête à imprimer :')}
  ${bouton(lienCarte, 'Voir la carte')}
  ${p('Une question ? Réponds à ce mail.')}
  ${p('Damien')}
</div>`,
  });
};

// <!-- brouillon Claude -->
export const mailDestinataire = (cadeau, origine) => {
  const lien = `${origine}/activer?c=${cadeau.code}`;
  return envoyerEmail({
    to: cadeau.destinataire.email,
    replyTo: 'damien@mobilityclub.co',
    subject: `${cadeau.acheteur.prenom} t’a offert le jeu`,
    devLog: { lien },
    html: `<!-- brouillon Claude --><div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0D0F0E">
  ${p(`Salut ${esc(cadeau.destinataire.prenom)},`)}
  ${p(`${esc(cadeau.acheteur.prenom)} t’a offert le jeu du Mobility Club + la cartouche Habitude, à vie.`)}
  ${cadeau.mot ? `<blockquote style="margin:0 0 16px;padding:12px 16px;border-left:3px solid #E8A020;background:#FFF8E6;font-size:15px;line-height:1.55">${esc(cadeau.mot)}<br><span style="color:#6F716E">— ${esc(cadeau.acheteur.prenom)}</span></blockquote>` : ''}
  ${p(`Ton code : <b style="font-family:Menlo,monospace;font-size:18px;letter-spacing:2px">${esc(cadeau.code)}</b>`)}
  ${bouton(lien, 'Activer mon cadeau')}
  ${p('Ta mobilité, faite pour toi et ton sport. Pas d’abonnement, rien à payer.')}
  ${p('Damien')}
</div>`,
  });
};

// Mail de confirmation à l'acheteur, une seule fois (verrou posé AVANT l'envoi, retiré si l'envoi échoue pour
// qu'un rejeu — webhook PayPal, nouvelle capture — le retente).
export const envoyerMailAcheteur = async (S, cadeau, origine, now = Date.now()) => {
  const cle = `${PREFIX_MAIL_ACHETEUR}${cadeau.code}`;
  if (!(await ecrireOuLever(S, cle, { at: new Date(now).toISOString() }))) return { deja: true };
  try {
    const r = await mailAcheteur(cadeau, origine);
    if (!r?.sent && !r?.mock) throw new Error('mail_acheteur_non_envoye');
  } catch (err) {
    await S.delete(cle).catch(() => {});
    throw err;
  }
  return { envoye: true };
};

// Envoi au destinataire d'UN cadeau s'il est dû. Une seule fois : verrou envois/<code> en écriture conditionnelle.
export const envoyerSiDu = async (S, code, origine, now = Date.now()) => {
  const cadeau = await lireCadeau(S, code);
  if (!cadeau) {
    await S.delete(`${PREFIX_FILE}${code}`).catch(() => {});
    return { statut: 'inconnu' };
  }
  if (cadeau.envoye_at || cadeau.active_at) {
    await S.delete(`${PREFIX_FILE}${code}`).catch(() => {});
    return { statut: cadeau.envoye_at ? 'deja_envoye' : 'deja_active' };
  }
  if (Date.parse(cadeau.envoi_at) > Number(now)) return { statut: 'pas_encore' };
  const verrou = `${PREFIX_ENVOI}${code}`;
  if (!(await ecrireOuLever(S, verrou, { at: new Date(now).toISOString() }))) return { statut: 'deja_pris' };
  try {
    const r = await mailDestinataire(cadeau, origine);
    if (!r?.sent && !r?.mock) throw new Error('mail_destinataire_non_envoye');
  } catch (err) {
    await S.delete(verrou).catch(() => {});
    return { statut: 'echec', erreur: err?.message };
  }
  await S.setJSON(`${PREFIX_CADEAU}${code}`, { ...cadeau, envoye_at: new Date(now).toISOString() });
  await S.delete(`${PREFIX_FILE}${code}`).catch(() => {});
  return { statut: 'envoye' };
};

// Tâche planifiée : parcourt la file des cadeaux pas encore envoyés.
export const envoyerCadeauxDus = async (S, origine, now = Date.now()) => {
  const { blobs = [] } = (await S.list({ prefix: PREFIX_FILE })) || {};
  const bilan = { envoyes: 0, echecs: 0, en_attente: 0 };
  for (const { key } of blobs) {
    const r = await envoyerSiDu(S, key.slice(PREFIX_FILE.length), origine, now);
    if (r.statut === 'envoye') bilan.envoyes++;
    else if (r.statut === 'echec') bilan.echecs++;
    else if (r.statut === 'pas_encore') bilan.en_attente++;
  }
  return bilan;
};

// Activation : un seul e-mail peut utiliser le code. Le verrou est posé AVANT d'ouvrir l'accès ; si l'ouverture
// échoue, le même e-mail peut réessayer (ouvrirAccesApp est idempotent par sa clé « cadeau-<code> »).
// `ouvrir` = ouvrirAccesApp (injecté pour garder ce module sans réseau).
export const activerCadeau = async (S, { code, email }, ouvrir, now = Date.now()) => {
  const c = normaliserCode(code);
  const e = normaliserEmail(email);
  const cadeau = await lireCadeau(S, c);
  if (!cadeau) return { erreur: 'code_inconnu' };
  if (cadeau.active_at) return { erreur: 'deja_utilise', meme_email: cadeau.active_email === e };
  const verrou = `${PREFIX_ACTIVATION}${c}`;
  if (!(await ecrireOuLever(S, verrou, { email: e, at: new Date(now).toISOString() }))) {
    const pris = await S.get(verrou, { type: 'json' }).catch(() => null);
    if (pris?.email !== e) return { erreur: 'deja_utilise', meme_email: false };
  }
  // Vente `cadeau:<capture du paiement>` (possessions, lot 2) : l'app rattache au destinataire la ligne écrite au paiement.
  await ouvrir({
    captureId: `cadeau-${c}`, email: e, formule: 'jeu', montant: cadeau.montant,
    produit: 'jeu', venteId: `cadeau:${cadeau.capture_id}`, source: 'cadeau', canalId: null,
  });
  await S.setJSON(`${PREFIX_CADEAU}${c}`, { ...cadeau, active_at: new Date(now).toISOString(), active_email: e });
  return { ok: true };
};
