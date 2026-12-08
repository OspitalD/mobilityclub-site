// Offrir le jeu (carte cadeau de Noël, 79 €). Voir netlify/lib/cadeau.js.
//   GET  ?etat=1                         → { ouverte, prix, fin, maintenant, aujourdhui, dernier_jour } (heure du serveur)
//   GET  ?c=<code>                       → la carte : { code, destinataire, acheteur, mot, utilise } (jamais l'e-mail : le code circule sur une carte imprimée)
//   POST {action:'create', acheteur_prenom, acheteur_email, destinataire_prenom, destinataire_email, mot, envoi, renonciation:true}
//                                         → commande PayPal à 79 € décidée ici (refusée après le 24/12 23 h 59 Paris)
//   POST {action:'capture', order_id}    → capture (montant exact 79,00 EUR) → cadeau + code + mail acheteur (PDF)
//                                           (+ envoi immédiat au destinataire si la date est déjà passée / « maintenant »)
//   POST {action:'activer', c, email}    → ouvre l'accès app à vie (acces-app.js, formule « jeu »), une seule fois
// L'accès ne s'ouvre JAMAIS à l'achat : seulement à l'activation par le destinataire.
import { randomUUID } from 'node:crypto';
import { connectLambda } from '@netlify/blobs';
import { accesConfigure, ouvrirAccesApp, enregistrerVenteCadeauApp } from '../lib/acces-app.js';
import {
  CODE_RE,
  CUSTOM_PREFIX,
  DERNIER_JOUR,
  FIN_OFFRE,
  LIBELLE,
  MONTANT,
  PREFIX_COMMANDE,
  PRIX,
  activerCadeau,
  aujourdhuiParis,
  emailPlausible,
  enregistrerCadeau,
  envoyerMailAcheteur,
  envoyerSiDu,
  estVenteCadeau,
  lireCadeau,
  montantCadeauValide,
  normaliserCode,
  offreOuverte,
  store,
  validerFormulaire,
} from '../lib/cadeau.js';

const paypalBase = () =>
  process.env.PAYPAL_ENV === 'sandbox' ? 'https://api-m.sandbox.paypal.com' : 'https://api-m.paypal.com';

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

export const siteOrigin = () =>
  String(process.env.JEU_ORIGIN || process.env.URL || 'https://www.mobilityclub.co').replace(/\/$/, '');

const accessToken = async () => {
  const credentials = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const response = await fetch(`${paypalBase()}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!response.ok) throw new Error(`paypal_oauth_${response.status}`);
  return (await response.json()).access_token;
};

const paypalRequest = async (path, { method = 'POST', body, requestId } = {}) => {
  const token = await accessToken();
  const response = await fetch(`${paypalBase()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(requestId ? { 'PayPal-Request-Id': requestId } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => ({}));
  return { response, data };
};

const parseBody = (req) => {
  const raw = req.isBase64Encoded ? Buffer.from(req.body || '', 'base64').toString('utf8') : req.body || '';
  if (raw.length > 10_000) throw Object.assign(new Error('payload_too_large'), { statusCode: 413 });
  try {
    return JSON.parse(raw || '{}');
  } catch {
    throw Object.assign(new Error('invalid_json'), { statusCode: 400 });
  }
};

const etat = (now = Date.now()) => ({
  ouverte: offreOuverte(now),
  prix: PRIX,
  fin: new Date(FIN_OFFRE).toISOString(),
  maintenant: new Date(now).toISOString(),
  aujourdhui: aujourdhuiParis(now),
  dernier_jour: DERNIER_JOUR,
});

const creer = async (body, S) => {
  if (!offreOuverte()) return json(410, { error: 'offre_fermee' });
  if (body.renonciation !== true) return json(400, { error: 'renonciation_requise' });
  const v = validerFormulaire(body);
  if (v.erreur) return json(400, { error: v.erreur });
  const d = v.donnees;

  const token = randomUUID();
  const customId = `${CUSTOM_PREFIX}${token}`;
  const { response, data } = await paypalRequest('/v2/checkout/orders', {
    requestId: `cadeau-create-${token}`,
    body: {
      intent: 'CAPTURE',
      purchase_units: [
        {
          reference_id: 'cadeau-79',
          custom_id: customId,
          description: LIBELLE,
          amount: { currency_code: 'EUR', value: MONTANT, breakdown: { item_total: { currency_code: 'EUR', value: MONTANT } } },
          items: [{ name: LIBELLE, quantity: '1', category: 'DIGITAL_GOODS', unit_amount: { currency_code: 'EUR', value: MONTANT } }],
        },
      ],
      payment_source: {
        paypal: {
          email_address: d.acheteur.email,
          experience_context: {
            brand_name: 'Mobility Club',
            locale: 'fr-FR',
            landing_page: 'NO_PREFERENCE',
            shipping_preference: 'NO_SHIPPING',
            user_action: 'PAY_NOW',
            return_url: `${siteOrigin()}/offrir?paypal=return`,
            cancel_url: `${siteOrigin()}/offrir?paypal=cancel`,
          },
        },
      },
    },
  });
  if (!response.ok) throw new Error(`paypal_create_${response.status}`);
  const approveUrl = data.links?.find((l) => ['payer-action', 'approve'].includes(l.rel))?.href;
  if (!data.id || !approveUrl) throw new Error('paypal_create_incomplete');

  // Trace : la capture (et le webhook) y relisent destinataire, mot et date ; preuve de la renonciation (L221-28).
  await S.setJSON(`${PREFIX_COMMANDE}${encodeURIComponent(data.id)}`, {
    order_id: data.id,
    custom_id: customId,
    prix: MONTANT,
    ...d,
    renonciation_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  });
  return json(201, { ok: true, prix: PRIX, approve_url: approveUrl });
};

const capturer = async (body, S) => {
  const orderId = String(body.order_id || '');
  if (!/^[A-Z0-9]{8,40}$/.test(orderId)) return json(400, { error: 'invalid_order' });
  const commande = await S.get(`${PREFIX_COMMANDE}${encodeURIComponent(orderId)}`, { type: 'json' }).catch(() => null);
  if (!commande) return json(404, { error: 'commande_inconnue' });

  let result = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, { requestId: `cadeau-capture-${orderId}` });
  // 422 = déjà capturée (double clic, retour rejoué) : on relit la commande.
  if (!result.response.ok && result.response.status === 422) {
    result = await paypalRequest(`/v2/checkout/orders/${encodeURIComponent(orderId)}`, { method: 'GET' });
  }
  if (!result.response.ok) throw new Error(`paypal_capture_${result.response.status}`);
  const capture = result.data?.purchase_units?.[0]?.payments?.captures?.[0];
  if (result.data.status !== 'COMPLETED' || capture?.status !== 'COMPLETED') return json(402, { error: 'paiement_incomplet' });

  const customId = capture.custom_id || commande.custom_id;
  if (!estVenteCadeau(customId) || !montantCadeauValide(capture.amount?.value, capture.amount?.currency_code)) {
    console.error('[offrir] montant inattendu', capture.amount?.value, capture.amount?.currency_code, customId);
    return json(409, { error: 'montant_inattendu' });
  }
  const r = await enregistrerCadeau({ captureId: capture.id, orderId, montant: capture.amount.value, source: 'capture_site' }, S);
  if (!r.cadeau) throw new Error('cadeau_non_enregistre');
  // Le paiement est fait : un mail en panne ne doit pas faire croire à un échec. Le webhook le retentera.
  await envoyerMailAcheteur(S, r.cadeau, siteOrigin()).catch((err) => console.error('[offrir] mail acheteur:', err?.message));
  await envoyerSiDu(S, r.code, siteOrigin()).catch((err) => console.error('[offrir] envoi destinataire:', err?.message));
  // Registre des ventes de l'app (possessions, lot 2) : écrit AUSSI ici, au cas où le webhook n'arriverait jamais.
  // Sans effet bloquant (le paiement est fait) ; le webhook le retentera, l'app est idempotente par l'id `cadeau:<capture>`.
  if (accesConfigure()) {
    await enregistrerVenteCadeauApp({ captureId: capture.id, montant: capture.amount.value, canalId: customId || null, payeAt: capture.create_time })
      .catch((err) => console.error('[offrir] vente cadeau app:', err?.message));
  }
  return json(200, { ok: true, code: r.code, destinataire: r.cadeau.destinataire.prenom, mot: Boolean(r.cadeau.mot), envoi: r.cadeau.envoi, envoi_at: r.cadeau.envoi_at });
};

const activer = async (body, S) => {
  const code = normaliserCode(body.c);
  if (!CODE_RE.test(code)) return json(404, { error: 'code_inconnu' });
  if (!emailPlausible(body.email)) return json(400, { error: 'email_invalide' });
  if (!accesConfigure()) {
    console.error('[offrir] variables manquantes: DASHBOARD_ADMIN_TOKEN');
    return json(503, { error: 'not_configured' });
  }
  const r = await activerCadeau(S, { code, email: body.email }, ouvrirAccesApp);
  if (r.erreur === 'code_inconnu') return json(404, { error: 'code_inconnu' });
  if (r.erreur === 'deja_utilise') return json(409, { error: 'deja_utilise', meme_email: Boolean(r.meme_email) });
  return json(200, { ok: true });
};

const lireCarte = async (S, c) => {
  const cadeau = await lireCadeau(S, normaliserCode(c));
  if (!cadeau) return json(404, { error: 'code_inconnu' });
  return json(200, {
    code: cadeau.code,
    destinataire: cadeau.destinataire.prenom,
    acheteur: cadeau.acheteur.prenom,
    mot: cadeau.mot || '',
    utilise: Boolean(cadeau.active_at),
  });
};

export const handler = async (req) => {
  if (req.blobs) connectLambda(req);
  const S = store();
  try {
    if (req.httpMethod === 'GET') {
      const q = req.queryStringParameters || {};
      if (q.c) return await lireCarte(S, q.c);
      return json(200, etat());
    }
    if (req.httpMethod !== 'POST') return json(405, { error: 'method_not_allowed' });
    const body = parseBody(req);
    if (body.action === 'activer') return await activer(body, S);
    if (!process.env.PAYPAL_CLIENT_ID || !process.env.PAYPAL_CLIENT_SECRET) return json(503, { error: 'paypal_not_configured' });
    if (body.action === 'create') return await creer(body, S);
    if (body.action === 'capture') return await capturer(body, S);
    return json(400, { error: 'invalid_action' });
  } catch (err) {
    console.error('[offrir] erreur:', err?.message);
    return json(err?.statusCode || 502, { error: 'offrir_failed' });
  }
};
