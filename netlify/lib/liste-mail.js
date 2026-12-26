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
  bilan: { tag: 'Site · Bilan', consentement: LISTE },
  librairie: { tag: 'Site · Librairie', consentement: LISTE },
  exclusif: { tag: 'Site · Contenu exclusif', consentement: 'Gratuit. Tu te désinscris en un clic.' },
});
export const LIBRAIRIE = 'https://app.mobilityclub.co/?vers=librairie';
const REPIT_MAIL_MS = 10 * 60 * 1000;

export const normaliser = (e) => (typeof e === 'string' ? e.trim().toLowerCase() : '');
export const plausible = (e) => e.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i.test(e);
export const empreinte = (e) => createHash('sha256').update(e).digest('hex');

export const inscrire = async (S, { email, source }, now = Date.now()) => {
  const fiche = { email, source, at: new Date(now).toISOString(), consentement: SOURCES[source].consentement };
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
