// POST /api/liste-mail { email, source: 'bilan' | 'librairie' | 'exclusif' } → { ok:true, mail }
// mail = true si le lien de la librairie est parti. La réponse ne dit jamais si l'e-mail était déjà connu.
import { SOURCES, envoyerLibrairie, inscrire, normaliser, plausible, store } from '../lib/liste-mail.js';

const json = (status, corps) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export default async (req) => {
  if (req.method !== 'POST') return json(405, { error: 'methode' });
  const brut = await req.text();
  if (brut.length > 1024) return json(413, { error: 'trop_long' });
  let d; try { d = JSON.parse(brut); } catch { return json(400, { error: 'json' }); }
  if (!d || typeof d !== 'object') return json(400, { error: 'json' });
  if (d.site) return json(200, { ok: true, mail: false }); // champ invisible rempli : un robot
  if (!Object.hasOwn(SOURCES, d.source)) return json(400, { error: 'source' });
  const email = normaliser(d.email);
  if (!plausible(email)) return json(400, { error: 'email_invalide' });
  const S = store();
  try { await inscrire(S, { email, source: d.source }); }
  catch (e) { console.error('[liste-mail] inscription', e.message); return json(502, { error: 'stockage' }); }
  // Un mail raté n'annule pas l'inscription : la page donne déjà le lien.
  const mail = d.source === 'librairie' && await envoyerLibrairie(S, email).catch((e) => { console.error('[liste-mail] envoi', e.message); return false; });
  return json(200, { ok: true, mail });
};

export const config = { path: '/api/liste-mail', rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
