// GET /api/kit-fonctionnalites/places → { restantes, total } : le compteur UNIQUE des 10 places de
// lancement, lu par la page de vente et l'espace acheteur. Public : aucune donnée personnelle,
// uniquement un nombre. Cache court : assez frais pour un compteur, assez long pour ne pas
// faire un list() Blobs par visiteur.
import { TOTAL_PLACES, placesRestantes } from '../lib/kit-fonctionnalites.js';

const json = (status, body, cache = 'no-store') => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': cache },
});

export default async (req) => {
  if (req.method !== 'GET') return json(405, { error: 'method_not_allowed' });
  try {
    return json(200, { restantes: await placesRestantes(), total: TOTAL_PLACES }, 'public, max-age=30');
  } catch (err) {
    console.error('[kit-fonctionnalites] places:', err?.message);
    return json(500, { error: 'server_error' });
  }
};

export const config = { path: '/api/kit-fonctionnalites/places' };
