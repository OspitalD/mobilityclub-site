#!/usr/bin/env node
// Gestion des acheteurs du Kit Fonctionnalités (store Blobs `kit_fonctionnalites`). Pour Damien.
//
//   node scripts/kit-fonctionnalites-admin.mjs lister
//   node scripts/kit-fonctionnalites-admin.mjs couper <email> <raison…> [--go]     remboursement : l'acheteur perd ses skills
//   node scripts/kit-fonctionnalites-admin.mjs rouvrir <email> [--go]
//   node scripts/kit-fonctionnalites-admin.mjs skill <email> <dicter|materiel|montres> [--go]
//        attribue un skill après coup (variante PayPal non lue) et retire « en cours d'attribution »
//
// Sans --go : DRY-RUN, rien n'est écrit. Env : BLOBS_SITE_ID et BLOBS_TOKEN (comme scripts/deposer-skills.mjs).
// Couper ici ne touche PAS au Kit App Sexy (fiche séparée) : kit et skills se paient et se remboursent à part.

import { getStore } from '@netlify/blobs';
import { SKILLS, STORE, cleAcheteur } from '../netlify/lib/kit-fonctionnalites.js';

const AIDE = `Usage :
  lister
  couper <email> <raison…> [--go]
  rouvrir <email> [--go]
  skill <email> <${SKILLS.join('|')}> [--go]
Sans --go : dry-run. Env : BLOBS_SITE_ID, BLOBS_TOKEN.`;

export const appliquer = (fiche, action, arg, now = new Date().toISOString()) => {
  if (action === 'couper') return { ...fiche, coupe_at: now, coupe_raison: String(arg || 'remboursement').slice(0, 200), updated_at: now };
  if (action === 'rouvrir') return { ...fiche, coupe_at: null, coupe_raison: null, updated_at: now };
  if (action === 'skill') {
    if (!SKILLS.includes(arg)) throw new Error(`Skill inconnu : ${arg} (${SKILLS.join(', ')})`);
    return { ...fiche, skills: [...new Set([...(fiche.skills || []), arg])], skill_a_confirmer: false, updated_at: now };
  }
  throw new Error(`Action inconnue : ${action}`);
};

export const main = async (argv, env = process.env, out = console.log, S = null) => {
  const go = argv.includes('--go');
  const [action, email, ...reste] = argv.filter((a) => a !== '--go');
  if (!action || action === '--help' || action === '-h') { out(AIDE); return action ? 0 : 2; }
  if (!S) {
    if (!env.BLOBS_SITE_ID || !env.BLOBS_TOKEN) { out('Il faut BLOBS_SITE_ID et BLOBS_TOKEN dans l\'environnement.'); return 2; }
    S = getStore({ name: STORE, siteID: env.BLOBS_SITE_ID, token: env.BLOBS_TOKEN });
  }
  if (action === 'lister') {
    const { blobs } = await S.list({ prefix: 'acheteurs/' });
    for (const b of blobs) {
      const f = await S.get(b.key, { type: 'json' });
      out(`${f?.email} · skills: ${(f?.skills || []).join(', ') || '—'}${f?.skill_a_confirmer ? ' · SKILL À CONFIRMER' : ''}${f?.kit ? ' · kit' : ''}${f?.coupe_at ? ` · COUPÉ (${f.coupe_raison})` : ''}`);
    }
    out(`${blobs.length} acheteur(s).`);
    return 0;
  }
  if (!email) { out(AIDE); return 2; }
  const cle = cleAcheteur(email.trim().toLowerCase());
  const fiche = await S.get(cle, { type: 'json' });
  if (!fiche) { out(`Aucun acheteur Kit Fonctionnalités pour ${email}.`); return 1; }
  const apres = appliquer(fiche, action, action === 'couper' ? reste.join(' ') : reste[0]);
  out(`${go ? 'ÉCRIT' : 'DRY-RUN'} · ${email} · ${action} → skills: ${(apres.skills || []).join(', ') || '—'} · coupé: ${apres.coupe_at ? 'oui' : 'non'} · à confirmer: ${apres.skill_a_confirmer ? 'oui' : 'non'}`);
  if (go) await S.setJSON(cle, apres);
  else out('Rien n\'est écrit. Relance avec --go pour appliquer.');
  return 0;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(1); });
}
