#!/usr/bin/env node
// Le pont site → Eden. Une tâche Claude lit les e-mails en attente, les ajoute dans Eden (add_contacts, 50 au plus), puis les marque.
//   node scripts/liste-mail.mjs lister                 → { lot: [{ ref, email, tag, at }], reste }
//   node scripts/liste-mail.mjs marquer --refs a,b     → { marques }
// Env : BLOBS_SITE_ID et BLOBS_TOKEN (comme scripts/deposer-skills.mjs). Les e-mails sont privés : ne rien copier ailleurs.
import { getStore } from '@netlify/blobs';
import { STORE, aVerser, marquerVerses } from '../netlify/lib/liste-mail.js';

const [commande, option, valeur] = process.argv.slice(2);
const stop = (m) => { console.error(m); process.exit(2); };
const { BLOBS_SITE_ID: siteID, BLOBS_TOKEN: token } = process.env;
if (!['lister', 'marquer'].includes(commande)) stop('Usage : liste-mail.mjs lister | marquer --refs a,b');
if (!siteID || !token) stop('Il faut BLOBS_SITE_ID et BLOBS_TOKEN dans l\'environnement.');
const S = getStore({ name: STORE, siteID, token });
if (commande === 'lister') console.log(JSON.stringify(await aVerser(S), null, 2));
else {
  const refs = option === '--refs' ? String(valeur || '').split(',').filter(Boolean) : [];
  if (!refs.length || !refs.every((r) => /^[a-f0-9]{64}\/[a-z]+$/.test(r))) stop('--refs attend les « ref » donnés par lister, séparés par des virgules.');
  console.log(JSON.stringify(await marquerVerses(S, refs)));
}
