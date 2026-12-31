// Lancement du jeu (+ cartouche Habitude) — clé à 79 € liée à l'e-mail (décision Damien 07/12/2026).
// Parcours : 2 questions sur /jeu → la PREMIÈRE réponse d'un e-mail pose une horloge de 72 h →
// lien personnel /jeu-cle?t=<jeton> envoyé par mail → commande PayPal créée au prix décidé PAR LE SERVEUR :
// 79 € avant la fin de l'horloge, prix plein après. Répondre de nouveau ne rallonge jamais l'horloge.
// Jamais de prix barré ni de « −40 € » (L112-1-1) : aucun ancien prix n'est affiché à côté du nouveau.
import { createHash, randomBytes } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { envoyerEmail } from './methode-ikea.js';

export const STORE = 'jeu_lancement';
export const PREFIX_CLE = 'cles/';
export const PREFIX_JETON = 'jetons/';
export const PREFIX_COMMANDE = 'commandes/';
export const PREFIX_VENTE = 'ventes/';
export const CUSTOM_PREFIX = 'MC-JEU-';

export const PRIX_CLE = 79;
export const PRIX_PLEIN = 149;
// 119 € du 17 au 30/12/2026 : plus jamais proposé, mais toujours RECONNU (commande PayPal ouverte avant le changement,
// paiement en attente, Illimité pris après un jeu à 119 €). Le retirer ferait payer quelqu'un sans ouvrir son accès.
export const PRIX_DECEMBRE = 119;
export const PRIX_JEU_RECONNUS = [PRIX_CLE, PRIX_DECEMBRE, PRIX_PLEIN];
export const DUREE_CLE_MS = 72 * 60 * 60 * 1000;
// Le temps de passer chez PayPal après un clic à la dernière seconde : la COMMANDE doit tomber dans la fenêtre.
export const GRACE_MS = 60 * 1000;
// Un e-mail ne reçoit pas plus d'un lien toutes les 2 min (anti-spam de la connexion rapide).
export const PAUSE_ENVOI_MS = 2 * 60 * 1000;
export const LIBELLE = 'Mobility Club — Le jeu + Habitude, à vie';
export const MONTANTS_JEU = PRIX_JEU_RECONNUS.map((p) => p.toFixed(2));

export const store = () => getStore(STORE);

export const normaliserEmail = (e) => String(e || '').trim().toLowerCase();
export const empreinte = (email) => createHash('sha256').update(normaliserEmail(email)).digest('hex');
export const emailPlausible = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normaliserEmail(e)) && normaliserEmail(e).length <= 254;
export const JETON_RE = /^[A-Za-z0-9_-]{32}$/;
export const nouveauJeton = () => randomBytes(24).toString('base64url');

// ── Ouverture du lancement ────────────────────────────────────────────────────────────────────────
// Le jeu (décision Damien 14/12/2026 : « on se cale sur le skill lancement avec fin le 16/12 »), heure de Paris :
//   avant le lun. 14/12 00 h 00       → « cle »    : 79 € seulement avec une clé de 72 h (questionnaire)
//   du 14/12 00 h 00 au mer. 16/12 23 h 59 → « ouvert » : 79 € pour tout le monde, sans clé ni questionnaire
//   à partir du jeu. 17/12 00 h 00    → « ferme »  : 119 €, puis 149 € depuis le 30/12/2026 (décision Damien), paiement unique
// L'Illimité (décision Damien 14/12 : « Illimité s'arrête aussi le 16/12 à ce prix là ») suit le même calendrier :
// achat direct dès le 14/12, 350 € jusqu'au mer. 16/12 23 h 59, puis 500 €. Constantes gardées séparées.
// Le serveur décide seul du prix avec ces dates ; les pages ne font que les afficher.
export const OUVERTURE = '2026-12-14T00:00:00+01:00';
export const FERMETURE = '2026-12-17T00:00:00+01:00';
export const OUVERTURE_ILLIM = '2026-12-14T00:00:00+01:00';
export const FERMETURE_ILLIM = '2026-12-17T00:00:00+01:00';
const T_OUVERTURE = Date.parse(OUVERTURE);
const T_FERMETURE = Date.parse(FERMETURE);

const periodeEntre = (debut, fin) => (now = Date.now(), grace = 0) => {
  const n = Number(now);
  if (n < debut) return 'cle';
  if (n < fin + grace) return 'ouvert';
  return 'ferme';
};
// Pur. `grace` prolonge l'ouverture (le temps de passer chez PayPal après un clic à 23 h 59).
export const periode = periodeEntre(T_OUVERTURE, T_FERMETURE);
export const periodeIllim = periodeEntre(Date.parse(OUVERTURE_ILLIM), Date.parse(FERMETURE_ILLIM));
export const prixPublic = (now = Date.now(), grace = 0) => (periode(now, grace) === 'ouvert' ? PRIX_CLE : PRIX_PLEIN);

const texte = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Pur : le prix au moment `now` pour une clé. Pendant l'ouverture, 79 € pour tous, clé expirée ou non.
// À partir de la fermeture (jeu. 17/12 00 h 00), prix plein pour TOUS, même une clé encore dans ses 72 h
// (décision Damien 11/12, option A : la règle publique « puis 119 € » vaut pour tout le monde).
const cleVivante = (cle, now, grace) => Boolean(cle) && Number.isFinite(Date.parse(cle.fin)) && Number(now) < Date.parse(cle.fin) + grace;
export const prixCle = (cle, now = Date.now(), grace = 0) => {
  const p = periode(now, grace);
  if (p === 'ferme') return PRIX_PLEIN;
  return p === 'ouvert' || cleVivante(cle, now, grace) ? PRIX_CLE : PRIX_PLEIN;
};

// Pur : jusqu'à quand cette personne paie 79 € (pour le décompte et le mail). null si c'est déjà le prix plein.
// Jamais au-delà de la fermeture : une clé posée le 15/12 affiche mercredi 16/12 23 h 59, pas sa fin de 72 h.
export const finPrixCle = (cle, now = Date.now()) => {
  if (prixCle(cle, now) !== PRIX_CLE) return null;
  const finCle = cleVivante(cle, now, 0) ? Date.parse(cle.fin) : 0;
  const finOuverture = periode(now) === 'ouvert' ? T_FERMETURE : 0;
  return new Date(Math.min(Math.max(finCle, finOuverture), T_FERMETURE)).toISOString();
};

// MC-JEU-79-<uuid>
export const prixDuCustomId = (customId) => {
  const m = /^MC-JEU-(79|119|149)-/.exec(String(customId || ''));
  return m ? Number(m[1]) : null;
};
export const estVenteJeu = (customId) => typeof customId === 'string' && customId.startsWith(CUSTOM_PREFIX);

const memeMontant = (a, b) => {
  const n = (v) => {
    const x = Number(String(v ?? '').replace(',', '.'));
    return Number.isFinite(x) ? x.toFixed(2) : null;
  };
  return n(a) !== null && n(a) === n(b);
};
export const montantJeuValide = (montant, prix) => PRIX_JEU_RECONNUS.includes(prix) && memeMontant(montant, prix);

// ── Testeurs de Salle (/testeur, décision Damien 30/12/2026) : ils achètent le jeu au prix public, Salle leur est
// offerte à vie contre 1 à 2 séances et leur retour. Premier groupe de 3, dont 1 déjà payé par /jeu :
// 2 places ici. Un deuxième groupe de 3 s'ouvre si la demande suit, sans republier : réglage {groupe:2, places:5} dans
// la clé REGLAGE_TESTEURS (places = total vendu par la page, tous groupes compris).
// Décision Damien 31/12/2026 : {groupe:2, continu:true} = une place reste ouverte après chaque achat, jusqu'à ce qu'il
// ferme (réglage {groupe:2, places:0}). La page dit alors « une place est ouverte », jamais « dernière place ».
export const TESTEURS_DEFAUT = { groupe: 1, places: 2 };
export const REGLAGE_TESTEURS = 'reglages/testeurs';
export const PREFIX_TESTEUR = 'testeurs/';
export const LIBELLE_TESTEUR = 'Mobility Club — Le jeu, à vie + Salle offerte (testeur)';
// Lecture en échec → null : on n'annonce pas un nombre qu'on ne connaît pas.
export const etatTesteurs = async (S) => {
  const [r, lu] = await Promise.all([
    S.list({ prefix: PREFIX_TESTEUR }).catch(() => null),
    S.get(REGLAGE_TESTEURS, { type: 'json' }).catch(() => null),
  ]);
  if (lu?.continu === true) return { groupe: lu.groupe === 1 ? 1 : 2, places: 1, continu: true };
  const g = Number.isInteger(lu?.places) && [1, 2].includes(lu?.groupe) ? lu : TESTEURS_DEFAUT;
  return { groupe: g.groupe, places: r ? Math.max(0, g.places - (r.blobs || []).length) : null };
};
export const placesTesteurs = async (S) => (await etatTesteurs(S)).places;
export const noterTesteur = (S, orderId, { captureId, email }) =>
  S.setJSON(`${PREFIX_TESTEUR}${encodeURIComponent(orderId)}`, { capture_id: captureId, email, at: new Date().toISOString() });

export const lireCle = async (S, email) => S.get(`${PREFIX_CLE}${empreinte(email)}`, { type: 'json' }).catch(() => null);

export const cleDuJeton = async (S, jeton) => {
  if (!JETON_RE.test(String(jeton || ''))) return null;
  const lien = await S.get(`${PREFIX_JETON}${jeton}`, { type: 'json' }).catch(() => null);
  if (!lien?.empreinte) return null;
  return S.get(`${PREFIX_CLE}${lien.empreinte}`, { type: 'json' }).catch(() => null);
};

// La première inscription pose l'horloge (écriture conditionnelle `onlyIfNew` : deux envois simultanés
// ne posent jamais deux horloges). Une inscription suivante garde l'horloge et ajoute ses réponses.
// source : d'où vient la personne (ex. « avent »), lettres/chiffres/tirets, 20 car. max, pour mesurer chaque porte d'entrée.
export const nettoyerSource = (v) => (/^[a-z0-9-]{1,20}$/.test(String(v || '').toLowerCase()) ? String(v).toLowerCase() : null);

export const inscrire = async (S, { prenom, email, q1, q2, source }, now = Date.now()) => {
  const e = normaliserEmail(email);
  const cleKey = `${PREFIX_CLE}${empreinte(e)}`;
  const reponse = { q1: texte(q1, 2000), q2: texte(q2, 2000), at: new Date(now).toISOString(), source: nettoyerSource(source) };
  const neuve = {
    email: e,
    prenom: texte(prenom, 60),
    jeton: nouveauJeton(),
    debut: new Date(now).toISOString(),
    fin: new Date(now + DUREE_CLE_MS).toISOString(),
    reponses: [reponse],
    envoye_at: null,
    source: nettoyerSource(source),
  };
  const r = await S.set(cleKey, JSON.stringify(neuve), { onlyIfNew: true });
  if (r?.modified !== false) {
    await S.setJSON(`${PREFIX_JETON}${neuve.jeton}`, { empreinte: empreinte(e) });
    return { cle: neuve, nouvelle: true };
  }
  const cle = await S.get(cleKey, { type: 'json' });
  cle.reponses = [...(cle.reponses || []), reponse].slice(-5);
  if (!cle.prenom && neuve.prenom) cle.prenom = neuve.prenom;
  await S.setJSON(cleKey, cle);
  return { cle, nouvelle: false };
};

// Minuit pile s'écrit « 23 h 59 » la veille (« jusqu'au mercredi 16 décembre à 23 h 59 », jamais « jeudi à 00 h 00 »).
const minuitVeille = (iso) => {
  const t = Date.parse(iso);
  const hm = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(t));
  return hm === '00:00:00' ? t - 60 * 1000 : t;
};
const parisFr = (iso) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
    .format(new Date(minuitVeille(iso)))
    .replace(':', ' h ');
export const finLisible = parisFr;

const p = (t) => `<p style="font-size:15px;line-height:1.55;margin:0 0 14px">${t}</p>`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Texte provisoire, à relire par Damien avant l'envoi réel.
export const mailLien = ({ cle, origine }) => {
  const lien = `${origine}/jeu-cle?t=${cle.jeton}`;
  const fin = finPrixCle(cle);
  const ouverte = fin !== null;
  return envoyerEmail({
    to: cle.email,
    replyTo: 'damien@mobilityclub.co',
    subject: ouverte ? 'Ton lien à 79 €, valable 72 h' : 'Ton lien vers le jeu',
    devLog: { lien },
    html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0D0F0E">
  ${p(`Salut ${esc(cle.prenom || '')},`.replace(' ,', ','))}
  ${p('Merci pour tes réponses, je lis tout moi-même.')}
  ${ouverte
    ? p(`Voici ton lien personnel : le jeu + Habitude, à vie, à <b>79 €</b> jusqu'au <b>${esc(parisFr(fin))}</b>. Passé cette date : 149 €, toujours en paiement unique.`)
    : p('Voici ton lien vers le jeu + Habitude, à vie.')}
  <p style="margin:22px 0"><a href="${lien}" style="display:inline-block;background:#3ECFA0;color:#0D0F0E;font-weight:800;text-decoration:none;padding:14px 22px;border-radius:27px">Ouvrir mon lien</a></p>
  ${p('Une fois, ou en 4 fois avec PayPal. Pas d\'abonnement.')}
  ${p('Damien')}
</div>`,
  });
};

export const peutEnvoyer = (cle, now = Date.now()) =>
  !cle?.envoye_at || Number(now) - Date.parse(cle.envoye_at) >= PAUSE_ENVOI_MS;

export const envoyerLien = async (S, cle, origine, now = Date.now()) => {
  if (!peutEnvoyer(cle, now)) return { pause: true };
  await mailLien({ cle, origine });
  cle.envoye_at = new Date(now).toISOString();
  await S.setJSON(`${PREFIX_CLE}${empreinte(cle.email)}`, cle);
  return { envoye: true };
};

// Idempotent : clé = id de capture (capture côté site ET webhook).
export const enregistrerVenteJeu = async ({ captureId, orderId, prix, montant, email = null, source }, S = store()) => {
  const key = `${PREFIX_VENTE}${encodeURIComponent(captureId)}`;
  const deja = await S.get(key, { type: 'json' }).catch(() => null);
  if (deja) {
    if (email && !deja.email) await S.setJSON(key, { ...deja, email });
    return { deja: true };
  }
  await S.setJSON(key, { capture_id: captureId, order_id: orderId || null, prix, montant: String(montant), email, source, paid_at: new Date().toISOString() });
  return { deja: false };
};

// ── Illimité juste après la clé (décision Damien 07/12/2026) ─────────────────────────────────────
// Écran de bienvenue après la capture de la clé : l'Illimité à vie (le jeu + Habitude + toutes les cartouches
// à venir) à 350 € MOINS ce qui vient d'être payé (271 € après 79, 231 € après 119, 201 € après 149). Calque du 2e panier /panier :
// horloge serveur de 10 min posée une seule fois à la 1re ouverture, prix et crédit lus dans la vente
// enregistrée (jamais envoyés par le navigateur), un seul Illimité par vente jeu.
// 12/12 (décision Damien) : l'Illimité a aussi sa page /illimite. Prix public : 350 € jusqu'au mer. 16/12 23 h 59 (décision 14/12),
// puis 500 €. L'offre de 10 min suit LE MÊME total : prix public de l'Illimité à l'ouverture de l'offre, moins
// ce qui vient d'être payé (271 € ou 231 € tant que c'est 350 € ; 421 € ou 381 € à partir du 17/12). Ainsi
// « le jeu puis l'Illimité » ne coûte jamais moins que l'Illimité acheté d'un coup.
export const PRIX_ILLIMITE = 350; // prix de lancement (et total des offres ouvertes avant ce changement)
export const PRIX_ILLIMITE_PLEIN = 500;
export const prixIllimite = (now = Date.now(), grace = 0) => (periodeIllim(now, grace) === 'ferme' ? PRIX_ILLIMITE_PLEIN : PRIX_ILLIMITE);
export const DUREE_ILLIM_MS = 10 * 60 * 1000;
export const PREFIX_ILLIM = 'illimite/';
export const CUSTOM_ILLIM = 'MC-JEU-ILLIM-';
const TOTAUX_ILLIM = [PRIX_ILLIMITE, PRIX_ILLIMITE_PLEIN];
// Montants possibles : le reste après le jeu (271, 231, 201, 421, 381, 351) ou l'Illimité acheté d'un coup (350, 500).
export const PRIX_ILLIM_POSSIBLES = [
  ...TOTAUX_ILLIM.flatMap((t) => PRIX_JEU_RECONNUS.map((p) => t - p)),
  ...TOTAUX_ILLIM,
];
export const MONTANTS_ILLIM = PRIX_ILLIM_POSSIBLES.map((p) => p.toFixed(2));
export const LIBELLE_ILLIM = 'Mobility Club — L’Illimité, à vie (le jeu, Habitude et toutes les cartouches à venir)';

export const estVenteIllimite = (customId) => typeof customId === 'string' && customId.startsWith(CUSTOM_ILLIM);
export const prixIllimDuCustomId = (customId) => {
  const m = /^MC-JEU-ILLIM-(\d+)-/.exec(String(customId || ''));
  const p = m ? Number(m[1]) : null;
  return PRIX_ILLIM_POSSIBLES.includes(p) ? p : null;
};
export const montantIllimValide = (montant, prix) => PRIX_ILLIM_POSSIBLES.includes(prix) && memeMontant(montant, prix);
export const totalIllimOffre = (offre) => (TOTAUX_ILLIM.includes(offre?.total) ? offre.total : PRIX_ILLIMITE);
export const resteIllimite = (prixPaye, total = PRIX_ILLIMITE) =>
  PRIX_JEU_RECONNUS.includes(prixPaye) && TOTAUX_ILLIM.includes(total) ? total - prixPaye : null;

// Un jeton d'offre par vente jeu (créé à la capture, rendu tel quel ensuite).
export const jetonIllimite = async (S, captureId) => {
  const venteKey = `${PREFIX_VENTE}${encodeURIComponent(captureId)}`;
  const vente = await S.get(venteKey, { type: 'json' }).catch(() => null);
  if (!vente) return null;
  if (vente.illimite_jeton) return vente.illimite_jeton;
  const jeton = nouveauJeton();
  await S.setJSON(`${PREFIX_ILLIM}${jeton}`, { capture_jeu: captureId, prix_paye: vente.prix, email: vente.email || null });
  await S.setJSON(venteKey, { ...vente, illimite_jeton: jeton });
  return jeton;
};

export const lireOffreIllim = async (S, jeton) =>
  JETON_RE.test(String(jeton || '')) ? S.get(`${PREFIX_ILLIM}${jeton}`, { type: 'json' }).catch(() => null) : null;

// Pose l'horloge à la 1re ouverture seulement. Renvoie l'offre à jour.
export const ouvrirOffreIllim = async (S, jeton, offre, now = Date.now()) => {
  if (offre.expire_at) return offre;
  // Le total est figé à l'ouverture : une offre ouverte à 23 h 55 le 16/12 garde 350 € pendant ses 10 min.
  const o = { ...offre, total: prixIllimite(now), ouvert_at: new Date(now).toISOString(), expire_at: new Date(now + DUREE_ILLIM_MS).toISOString() };
  await S.setJSON(`${PREFIX_ILLIM}${jeton}`, o);
  return o;
};
export const offreIllimVivante = (offre, now = Date.now(), grace = 0) =>
  Boolean(offre?.expire_at) && !offre.vendue_at && Number(now) < Date.parse(offre.expire_at) + grace;

// Idempotent par id de capture ; marque l'offre vendue (un seul Illimité par vente jeu).
// Achat direct de l'Illimité par quelqu'un qui avait déjà acheté le jeu ou l'Illimité ici (même e-mail) :
// on ne peut pas le savoir avant PayPal (pas de compte), donc on le marque pour que Damien le voie (aucun
// remboursement promis : décision Damien 12/12).
export const achatsAnterieurs = async (S, email, sauf) => {
  const e = normaliserEmail(email);
  if (!e) return [];
  const { blobs = [] } = await S.list({ prefix: PREFIX_VENTE }).catch(() => ({}));
  const out = [];
  for (const b of blobs) {
    if (b.key === sauf) continue;
    const v = await S.get(b.key, { type: 'json' }).catch(() => null);
    if (v && normaliserEmail(v.email) === e) out.push({ cle: b.key, prix: v.prix, offre: v.offre || 'jeu', paid_at: v.paid_at });
  }
  return out;
};

export const enregistrerVenteIllim = async ({ captureId, orderId, prix, montant, email = null, jeton = null, source, direct = false }, S = store()) => {
  const key = `${PREFIX_VENTE}illimite-${encodeURIComponent(captureId)}`;
  const deja = await S.get(key, { type: 'json' }).catch(() => null);
  // Le webhook peut arriver avant la capture du site (sans e-mail) : la capture complète alors la vente.
  const aCompleter = deja && direct && email && !deja.email;
  if (!deja || aCompleter) {
    const avant = direct && email ? await achatsAnterieurs(S, email, key) : [];
    if (avant.length) console.warn('[jeu-lancement] Illimité direct par un client déjà acheteur', captureId);
    await S.setJSON(key, {
      ...(deja || { capture_id: captureId, order_id: orderId || null, offre: 'illimite', prix, montant: String(montant), jeton, source, paid_at: new Date().toISOString() }),
      email: email || deja?.email || null,
      ...(direct ? { direct: true } : {}),
      ...(avant.length ? { deja_client: avant } : {}),
    });
  }
  if (jeton) {
    const offre = await lireOffreIllim(S, jeton);
    if (offre && !offre.vendue_at) await S.setJSON(`${PREFIX_ILLIM}${jeton}`, { ...offre, vendue_at: new Date().toISOString(), capture_illimite: captureId });
  }
  return { deja: Boolean(deja) };
};
