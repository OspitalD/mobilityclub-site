// Les e-mails laissés sur le site (/gratuit, /inscription). Eden n'a pas d'adresse où un serveur peut ajouter un contact :
// on garde ici l'e-mail et la preuve du consentement, puis une tâche verse le tout dans Eden (scripts/liste-mail.mjs).
//
// Store Blobs `liste-mail`, un objet par personne ET par ressource (jamais de réécriture, donc jamais de conflit) :
//   inscrits/<empreinte>/<source>  { email, source, at, consentement }
//   verses/<empreinte>/<source>    { at }          posé une fois le contact ajouté dans Eden
//   mails/<empreinte>              { at }          dernier envoi du lien de la librairie
import { createHash } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { envoyerEmail } from './methode-ikea.js';

export const STORE = 'liste-mail';
export const store = () => getStore(STORE);

// Ce que la personne avait sous les yeux en validant : c'est la preuve du consentement. Changer le texte d'une page = le changer ici.
const LISTE = 'Tu rejoins aussi ma liste mail. Tu te désinscris en un clic.';
export const SOURCES = Object.freeze({
  bilan: { tag: 'Site · Bilan', groupe: 'Site · Bilan', consentement: LISTE },
  librairie: { tag: 'Site · Librairie', groupe: 'Librairie', consentement: LISTE },
  parcours: { tag: 'Parcours 2027', groupe: 'Parcours 2027', consentement: 'Le lien s’affiche juste après. Ensuite, de temps en temps, mes meilleurs contenus sur la mobilité. Désinscription en un clic.' },
  salle: { tag: 'Salle', groupe: 'Salle · liste d\'attente', consentement: 'Tu recevras le mail d’ouverture, et mes autres mails sur l’entraînement et la mobilité. Tu te désinscris en un clic.' },
  exclusif: { tag: 'Site · Contenu exclusif', consentement: 'Gratuit. Tu te désinscris en un clic.' },
});
// Réponses de /2027 : listes fermées, reprises des boutons de la page. Tout le reste est ignoré.
export const ZONES = Object.freeze({ hanche: 'Hanche', epaule: 'Épaule', dos: 'Dos', genou: 'Genou', cheville: 'Cheville', progresser: 'Rien de précis, je veux progresser' });
export const SPORTS = Object.freeze({ musculation: 'Musculation', crossfit: 'CrossFit', course: 'Course à pied', raquette: 'Padel / tennis', collectif: 'Foot / sport collectif', combat: 'Sports de combat', autre: 'Autre', aucun: 'Pas de sport en ce moment' });
// Réponse de /salle, même règle.
export const PENIBLES = Object.freeze({ douleur: 'Progresser sans avoir mal', programme: 'Trouver un bon programme', assidu: 'Être assidu', temps: 'Le caser dans mon emploi du temps', autre: 'Autre chose' });
export const reponses = (d) => {
  const prenom = typeof d.prenom === 'string' ? d.prenom.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 60) : '';
  return { ...(prenom && { prenom }), ...(Object.hasOwn(ZONES, d.zone) && { zone: ZONES[d.zone] }), ...(Object.hasOwn(SPORTS, d.sport) && { sport: SPORTS[d.sport] }), ...(Object.hasOwn(PENIBLES, d.penible) && { penible: PENIBLES[d.penible] }) };
};
export const LIBRAIRIE = 'https://app.mobilityclub.co/?vers=librairie';
const REPIT_MAIL_MS = 10 * 60 * 1000;

export const normaliser = (e) => (typeof e === 'string' ? e.trim().toLowerCase() : '');
export const plausible = (e) => e.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i.test(e);
export const empreinte = (e) => createHash('sha256').update(e).digest('hex');

export const inscrire = async (S, { email, source, ...plus }, now = Date.now()) => {
  const fiche = { email, source, ...plus, at: new Date(now).toISOString(), consentement: SOURCES[source].consentement };
  const r = await S.set(`inscrits/${empreinte(email)}/${source}`, JSON.stringify(fiche), { onlyIfNew: true });
  return { nouvelle: r?.modified !== false };
};

// Texte à relire par Damien avant la mise en ligne.
export const mailLibrairie = (email) => ({
  to: email,
  replyTo: 'damien@mobilityclub.co',
  subject: 'Ta librairie d’exercices',
  html: `<div style="font-family:'Helvetica Neue',Arial,sans-serif;max-width:520px;font-size:16px;line-height:1.55;color:#1b1e1d">
<p>Hello,</p>
<p>Voici ta librairie : plus de 200 exercices pour tes articulations, rangés par zone. Elle est gratuite, dans l’app.</p>
<p><a href="${LIBRAIRIE}" style="color:#0b7d5b;font-weight:bold">Ouvrir la librairie</a></p>
<p>Connecte-toi avec cette même adresse, tu reçois un code. Garde ce mail, tu la retrouveras quand tu veux.</p>
<p>Damien</p>
<p style="font-size:13px;color:#6b706d">Tu n’as rien demandé ? Réponds à ce mail et je te retire de la liste.</p>
</div>`,
});

export const envoyerLibrairie = async (S, email, now = Date.now()) => {
  const cle = `mails/${empreinte(email)}`;
  const dernier = await S.get(cle, { type: 'json' });
  if (dernier && now - Date.parse(dernier.at) < REPIT_MAIL_MS) return true; // déjà parti à l'instant
  const r = await envoyerEmail(mailLibrairie(email));
  if (!r.sent) return false;
  await S.setJSON(cle, { at: new Date(now).toISOString() });
  return true;
};

// ── MailerLite ── Ajout direct, en plus de la réserve ci-dessus. Jamais de réabonnement : quelqu'un qui s'est désinscrit le reste.
// Sans clé, ou en panne : l'inscription est déjà gardée ici, la personne reçoit quand même son lien.
const ML = 'https://connect.mailerlite.com/api';
let groupes = null; // nom → identifiant, gardé tant que la fonction reste chaude
export const oublierGroupes = () => { groupes = null; };
export const versMailerLite = async ({ email, source, prenom, zone, sport, penible }) => {
  const cle = process.env.MAILERLITE_NEW_API_KEY; if (!cle) return 'sans_cle';
  const appel = async (chemin, o = {}) => {
    const r = await fetch(ML + chemin, { ...o, signal: AbortSignal.timeout(4000), headers: { Authorization: `Bearer ${cle}`, Accept: 'application/json', 'Content-Type': 'application/json' } });
    if (!r.ok) throw new Error(`mailerlite ${r.status}`); return r.json();
  };
  groupes ??= Object.fromEntries((await appel('/groups?limit=100')).data.map((g) => [g.name, g.id]));
  const groupe = groupes[SOURCES[source].groupe];
  await appel('/subscribers', { method: 'POST', body: JSON.stringify({ email, fields: { ...(prenom && { name: prenom }), ...(zone && { zone }), ...(sport && { sport }), ...(penible && { salle_penible: penible }) }, ...(groupe && { groups: [groupe] }) }) });
  return 'ok';
};

// ── Versement dans Eden ──
const cles = async (S, prefix) => (await S.list({ prefix })).blobs.map((b) => b.key);
export const aVerser = async (S, limite = 50) => {
  const faits = new Set((await cles(S, 'verses/')).map((k) => k.slice('verses/'.length)));
  const attente = (await cles(S, 'inscrits/')).map((k) => k.slice('inscrits/'.length)).filter((k) => !faits.has(k));
  const lot = await Promise.all(attente.slice(0, limite).map(async (ref) => { const f = await S.get(`inscrits/${ref}`, { type: 'json' }); return { ref, email: f.email, tag: SOURCES[f.source].tag, at: f.at }; }));
  return { lot, reste: attente.length - lot.length };
};
export const marquerVerses = async (S, refs, now = Date.now()) => {
  let marques = 0;
  for (const ref of refs) {
    if (!(await S.get(`inscrits/${ref}`, { type: 'json' }))) continue;
    await S.setJSON(`verses/${ref}`, { at: new Date(now).toISOString() }); marques++;
  }
  return { marques };
};
