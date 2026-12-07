// Tâche planifiée (toutes les heures) : envoie au destinataire les cadeaux dont la date d'envoi est passée et qui
// ne sont pas encore partis. Une seule fois par cadeau, même si deux exécutions se chevauchent : verrou envois/<code>
// en écriture conditionnelle (voir netlify/lib/cadeau.js envoyerSiDu).
// Fonction « nouvelle génération » (export default + config.schedule) : Blobs est configuré sans connectLambda.
// Les fonctions planifiées ne tournent QUE sur le déploiement publié (jamais en aperçu ni en branche).
import { envoyerCadeauxDus, store } from '../lib/cadeau.js';

const siteOrigin = () =>
  String(process.env.JEU_ORIGIN || process.env.URL || 'https://www.mobilityclub.co').replace(/\/$/, '');

export default async () => {
  try {
    const bilan = await envoyerCadeauxDus(store(), siteOrigin());
    console.log('[offrir-envoi]', JSON.stringify(bilan));
  } catch (err) {
    console.error('[offrir-envoi] erreur:', err?.message);
  }
  return new Response(null, { status: 204 });
};

export const config = { schedule: '@hourly' };
