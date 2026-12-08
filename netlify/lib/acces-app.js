// Après un paiement Édition 1 (saison) ou accès à vie : ouvrir l'accès à l'app directement,
// sans Skool (le club vit dans l'app depuis la V2 ; l'invitation Skool n'est plus configurée).
//   1. compte créé ou réactivé dans le dashboard (admin-provision-user, tier « programme ») ;
//   2. mail de bienvenue ;
//   3. trace idempotente (store acces_app, clé = id de capture) : un webhook rejoué ne renvoie rien.
// POSSESSIONS (lot 2, 08/12 — contrat dashboard docs/possessions/CONTRAT.md §4.3) : l'appel porte maintenant la VENTE
// (`vente: { id, produit, montant, source, canal_id, paye_at }`). L'app en tire le registre des ventes et les possessions
// (jeu + Habitude, Illimité, Édition 1…). Une app qui ne connaît pas encore `vente` l'ignore : l'ordre de mise en ligne
// reste APP D'ABORD (sinon le cadeau payé, qui appelle `admin-vente-cadeau`, recevrait un 404 et PayPal rejouerait).
// VARIABLES : DASHBOARD_ADMIN_TOKEN (SECRET : ADMIN_TOKEN du dashboard, ou sa clé réduite SITE_PROVISION_TOKEN —
//             les deux sont acceptées par admin-provision-user ET admin-vente-cadeau depuis le lot 2 des possessions),
//             DASHBOARD_ORIGIN (défaut https://app.mobilityclub.co).
import { getStore } from '@netlify/blobs';
import { envoyerEmail } from './methode-ikea.js';

export const STORE_ACCES = 'acces_app';
const origineDashboard = () => String(process.env.DASHBOARD_ORIGIN || 'https://app.mobilityclub.co').replace(/\/$/, '');

export const accesConfigure = () => Boolean(process.env.DASHBOARD_ADMIN_TOKEN);

// Le produit vendu, tel que le catalogue de l'app le nomme. `illimite` est passé explicitement par le webhook
// (MC-JEU-ILLIM-) : il n'a pas de formule à lui (son mail est celui de l'accès à vie).
export const PRODUIT_PAR_FORMULE = Object.freeze({ saison: 'saison-edition-1', jeu: 'jeu', vie: 'vie' });
export const PRODUITS_APP = Object.freeze(['jeu', 'illimite', 'saison-edition-1', 'vie']);

/** La vente envoyée à l'app (sans e-mail : l'app n'en garde aucun dans son registre). */
export const venteApp = ({ venteId, produit, montant, source, canalId, payeAt }) => ({
  id: venteId,
  produit,
  montant: Number(montant),
  devise: 'EUR',
  source,
  canal_id: canalId ?? null,
  paye_at: payeAt || new Date().toISOString(),
});

const appelerApp = async (fonction, corps) => {
  const rep = await fetch(`${origineDashboard()}/.netlify/functions/${fonction}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.DASHBOARD_ADMIN_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  });
  return rep;
};

const provisionner = async (email, vente) => {
  const rep = await appelerApp('admin-provision-user', { email, tier: 'programme', vente });
  if (!rep.ok) throw new Error(`provision_${rep.status}`);
};

// Cadeau PAYÉ (A4 du contrat) : la vente s'écrit au paiement, sans membre ; la possession s'écrira à l'activation.
// Lève si l'app refuse : le webhook rend 500 et PayPal rejoue (l'écriture côté app est idempotente par l'id).
export const enregistrerVenteCadeauApp = async ({ captureId, montant, canalId, payeAt }) => {
  const rep = await appelerApp('admin-vente-cadeau', {
    vente: venteApp({ venteId: `cadeau:${captureId}`, produit: 'cadeau-jeu', montant, source: 'cadeau', canalId, payeAt }),
  });
  if (!rep.ok) throw new Error(`vente_cadeau_${rep.status}`);
};

const p = (t) => `<p style="font-size:15px;line-height:1.55;margin:0 0 14px">${t}</p>`;
export const mailBienvenue = ({ email, formule }) => {
  const saison = formule === 'saison';
  if (formule === 'jeu') {
    // Texte provisoire (jeu-cle, 07/12), à relire par Damien.
    return envoyerEmail({
      to: email,
      replyTo: 'damien@mobilityclub.co',
      subject: 'Bienvenue dans le jeu',
      html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0D0F0E">
  <h1 style="font-size:22px;margin:0 0 16px">Ton jeu est à toi, à vie.</h1>
  ${p('Ta mobilité est ouverte dès maintenant. La cartouche Habitude arrive en janvier, elle est déjà comprise.')}
  ${p('Pour entrer : va sur <a href="https://app.mobilityclub.co" style="color:#1F9E78;font-weight:700">app.mobilityclub.co</a> et connecte-toi avec cette adresse email. Tu reçois un code, c\'est tout.')}
  ${p('Une question ? Réponds simplement à ce mail.')}
  ${p('À très vite,<br>Damien')}
</div>`,
    });
  }
  return envoyerEmail({
    to: email,
    replyTo: 'damien@mobilityclub.co',
    subject: saison ? 'Bienvenue dans l\'Édition 1' : 'Bienvenue au club, à vie',
    html: `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0D0F0E">
  <h1 style="font-size:22px;margin:0 0 16px">${saison ? 'Ta place est prise.' : 'Ton accès à vie est ouvert.'}</h1>
  ${saison
    ? p('Ton accès au club est ouvert dès maintenant, offert jusqu\'au début de la saison, le 4 janvier.') + p('La saison New Year Team dure 12 semaines, du 4 janvier au 28 mars.')
    : p('Tu as accès au club et à toutes les saisons à venir.')}
  ${p('Pour entrer : va sur <a href="https://app.mobilityclub.co" style="color:#1F9E78;font-weight:700">app.mobilityclub.co</a> et connecte-toi avec cette adresse email. Tu reçois un code, c\'est tout.')}
  ${p('Une question ? Réponds simplement à ce mail.')}
  ${p('À très vite,<br>Damien')}
</div>`,
  });
};

// formule : 'saison' | 'vie' | 'jeu' (le mail). Renvoie { deja } ; lève une erreur si l'accès n'a pas pu être ouvert
// (le webhook renvoie alors 500 et PayPal réessaie).
// Vente (lot 2) : `produit` (défaut : celui de la formule), `venteId` (défaut `paypal:<captureId>`), `source` (défaut paypal),
// `canalId` (custom_id PayPal), `payeAt` (heure de la capture). Un cadeau activé passe `venteId: cadeau:<capture du cadeau>`.
export const ouvrirAccesApp = async ({ captureId, email, formule, montant, produit, venteId, source = 'paypal', canalId, payeAt }) => {
  const S = getStore(STORE_ACCES);
  const cle = encodeURIComponent(captureId);
  if (await S.get(cle, { type: 'json' }).catch(() => null)) return { deja: true };
  const produitVendu = produit || PRODUIT_PAR_FORMULE[formule];
  if (!PRODUITS_APP.includes(produitVendu)) throw new Error('produit_inconnu');
  await provisionner(email, venteApp({ venteId: venteId || `paypal:${captureId}`, produit: produitVendu, montant, source, canalId, payeAt }));
  const envoi = await mailBienvenue({ email, formule });
  if (!envoi?.sent && !envoi?.mock) throw new Error('mail_bienvenue_non_envoye');
  await S.setJSON(cle, { email, formule, produit: produitVendu, montant: String(montant), ouvert_at: new Date().toISOString() });
  return { deja: false };
};
