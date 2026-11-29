#!/usr/bin/env node
// Dépose le zip d'un skill du Kit Fonctionnalités dans l'espace acheteur. À lancer par Damien le 15/12.
//
//   node scripts/deposer-skills.mjs <dicter|materiel|montres> <fichier.zip> [...autres paires] [--go]
//
//   Exemple : node scripts/deposer-skills.mjs dicter ~/skills/dicter.zip materiel ~/skills/materiel.zip montres ~/skills/montres.zip --go
//
// Sans --go : DRY-RUN, rien n'est écrit (le script lit le zip, vérifie slug, format et taille, et dit ce qu'il ferait).
// Avec --go : écrit dans le store Blobs `kit_fonctionnalites` du site (clés skills/<slug> et skills-meta/<slug>).
//             Redéposer un skill remplace le zip précédent (même lien pour les acheteurs).
// Variables d'environnement (les mêmes que pour tout accès Blobs hors Netlify) :
//   BLOBS_SITE_ID   identifiant du site Netlify (Site configuration → Site ID)
//   BLOBS_TOKEN     jeton personnel Netlify (User settings → Applications → Personal access tokens)
//
// Les acheteurs voient le bouton de téléchargement dès que le zip est déposé ET que la date du 15 décembre
// 2026 est atteinte (avant, le lien ne s'affiche pas, même si le zip est déjà là). Aucun email n'est envoyé.
// Le zip ne doit JAMAIS être commité : le dépôt est public.

import { readFile } from 'node:fs/promises';
import { getStore } from '@netlify/blobs';
import { LIVRAISON_SKILLS, SKILLS, SKILL_MAX_OCTETS, STORE, deposerSkill } from '../netlify/lib/kit-fonctionnalites.js';

const AIDE = `Usage : node scripts/deposer-skills.mjs <${SKILLS.join('|')}> <fichier.zip> [... autres paires] [--go]
  Sans --go : dry-run (rien n'est écrit). Avec --go : dépose dans le store « ${STORE} ».
  Env : BLOBS_SITE_ID et BLOBS_TOKEN (requis avec --go).
  Taille max d'un zip : ${(SKILL_MAX_OCTETS / 1e6).toFixed(0)} Mo. Livraison visible aux acheteurs : ${LIVRAISON_SKILLS.slice(0, 10)}.`;

// → [{ slug, chemin }] ou lève une erreur d'usage
export const lirePaires = (args) => {
  if (!args.length || args.length % 2) throw new Error('Il faut des paires « skill fichier.zip ».');
  const paires = [];
  for (let i = 0; i < args.length; i += 2) {
    const [slug, chemin] = [args[i], args[i + 1]];
    if (!SKILLS.includes(slug)) throw new Error(`Skill inconnu : « ${slug} » (attendu : ${SKILLS.join(', ')}).`);
    if (paires.some((p) => p.slug === slug)) throw new Error(`Skill en double : « ${slug} ».`);
    paires.push({ slug, chemin });
  }
  return paires;
};

export const executer = async (argv, env = process.env, out = console.log) => {
  const args = argv.filter((a) => a !== '--go');
  const go = argv.includes('--go');
  if (argv.includes('--help') || argv.includes('-h') || !argv.length) { out(AIDE); return 0; }
  let paires;
  try { paires = lirePaires(args); } catch (e) { out(`${e.message}\n\n${AIDE}`); return 2; }

  let S = null;
  if (go) {
    if (!env.BLOBS_SITE_ID || !env.BLOBS_TOKEN) { out('Avec --go il faut BLOBS_SITE_ID et BLOBS_TOKEN dans l\'environnement.'); return 2; }
    S = getStore({ name: STORE, siteID: env.BLOBS_SITE_ID, token: env.BLOBS_TOKEN });
  }
  let echec = false;
  for (const { slug, chemin } of paires) {
    let octets;
    try { octets = await readFile(chemin); } catch { out(`${slug} : fichier illisible (${chemin})`); echec = true; continue; }
    // Même contrôle que l'écriture réelle (zip, taille) : le dry-run ne promet rien que --go refuserait.
    const rien = { set: async () => {}, setJSON: async () => {} };
    const verdict = await deposerSkill(slug, octets, S || rien);
    if (verdict.erreur) { out(`${slug} : refusé (${verdict.erreur}) — ${chemin}`); echec = true; continue; }
    out(`${slug} : ${go ? 'DÉPOSÉ' : 'dry-run, rien écrit'} — ${verdict.octets} octets (${chemin})`);
  }
  if (!go && !echec) out('\nDry-run terminé. Relance avec --go pour déposer.');
  return echec ? 1 : 0;
};

if (import.meta.url === `file://${process.argv[1]}`) process.exit(await executer(process.argv.slice(2)));
