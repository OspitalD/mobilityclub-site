# REPRISE — Kit Fonctionnalités (29/11/2026)

> Point d'entrée pour l'autre compte. Lire en entier avant d'agir (5 min).
> Damien est TDAH : réponses courtes, une action à la fois, durées en minutes.
> Écriture des textes de vente = Damien. Claude range et corrige, n'invente ni promesse ni prix.

## Où on en est (une ligne)
Squelette de page commité en local, rien poussé ; décision en cours : quel module lancer en premier.

## L'idée (source : DM Instagram avec Sébastien Billard, 29/11)
- Fil : https://www.instagram.com/direct/t/108823513849815/
- Une « boîte à skills » : le coach pioche une fonctionnalité plug and play, la combine au **Kit App Sexy** (kit design déjà vendu), et elle sort adaptée à son app.
- À terme : un pack de 2 à 3 kits.
- Liste de Seb : nutrition (log repas + calories), montres (Garmin/Polar/Strava), dicter sa séance, clone vocal pour les bilans, adapter la séance au matériel.
- Objection de Seb à « si je sors ça tu le prendrais ? » : « Je sais pas honnêtement. J'ai déjà commencé et ça me semble beaucoup plus à ma portée. Ça dépend si je galère. »

## Ce qui est fait
1. Squelette de page : `kit-fonctionnalites/index.html` (8 blocs, 19 cases « À ÉCRIRE », noindex, jetons du Kit App Sexy, vérifié à 375 px sans débordement).
2. Dépôt : `~/Projects/wt-kit-fonctionnalites`, branche `feat/kit-fonctionnalites-squelette` (depuis origin/main du site `mobilityclub-site`), commit `aa947ec` + ce document. **Rien poussé.**
3. Axes tirés d'Antoine BM (vidéo « vendre des formations en 2027 ») et d'Aurélien Roy (Vision #67). Analyse complète déjà écrite : `~/Projects/kit-app-sexy-audits/sources/apprentissages/LECONS.md`.

## Ce qui a été conclu avec Damien
1. **Pas de catalogue au lancement.** Un seul module vendu comme un résultat, puis un module à la fois, le pack (et un éventuel abonnement de mises à jour) seulement à la fin.
2. **Le moat = des fonctionnalités que Damien a déjà construites et utilise dans SON app** (preuve réelle, pièges déjà payés).
3. Donc le premier module doit être **déjà prouvé** chez lui. État de la liste de Seb :
   - Adapter la séance au matériel → FAIT (lieux & matériel, LIVE 12/07)
   - Dicter sa séance → FAIT (coach vocal V2 LIVE)
   - Montres → WHOOP LIVE, Polar en cours, Strava parqué, Garmin candidature en attente
   - Nutrition → PAS fait (seulement pesée + compléments)
   - Clone vocal bilans → PAS fait
4. Le conseil initial « nutrition en premier » est **annulé** (pas de preuve chez Damien).

## Décisions en attente (Damien)
1. ~~Premier module~~ → **TRANCHÉ 29/11 : « Dicter sa séance »** (coach vocal V2 prouvé chez Damien ; Seb le veut « plus efficace que le tel » et ne l'a pas fait lui-même, alors qu'il a déjà bricolé « adapter au matériel »). Squelette recentré sur ce module (bloc 4 + FAQ).
2. Nom définitif, promesse, prix, mode d'accès (achat / liste d'attente / prévente).
3. Ajouter ou non les 5 axes en notes dans le squelette (question posée, pas répondue).

## Les 3 skills de lancement (validés par Damien 29/11 — textes = brouillons de Claude, à réécrire par Damien)
1. **Dicter sa séance** — Avant : le membre écrit sur WhatsApp « j'ai que 20 min / mal à l'épaule », le coach ajuste à la main. Après : il le dit à l'app, elle confirme et adapte la séance du jour. Promesse : « Tes membres parlent à ton app, leur séance s'adapte. Tu n'as plus rien à ajuster à la main. »
2. **Adapter la séance au matériel** — Avant : vacances / hôtel / pas de barre → séance infaisable, sautée ou redemandée. Après : il choisit son lieu, l'app remplace les exos selon le matériel. Promesse : « Où qu'ils soient, tes membres ont une séance faisable. »
3. **Montres** — 2 skills, AUCUN temps humain de Damien (précisé 29/11) :
   - (a) **skill branchement** : fait le branchement technique dans l'app du coach ;
   - (b) **skill assistant « main dans la main »** pour les démarches auprès des marques, en 2 étapes : ① il prépare avec le coach toutes les infos demandées (société, app, usage des données, URL de retour…) ; ② l'IA remplit elle-même les formulaires des marques à partir de ces infos. C'est exactement comme ça que Damien a fait ses propres demandes.
   - Matière source pour (b) : les dossiers réels de Damien — `docs/polar/` et `docs/whoop/` du dashboard, candidature Garmin (mémoire `project_garmin.md`).
   - Preuve : WHOOP LIVE chez Damien, Polar en cours, Garmin candidature envoyée 24/10, Strava parqué (≈ 60 €/an, 10 membres max). Avant/après/promesse : à écrire.
   - ⚠️ L'étape ② doit s'arrêter avant l'envoi : accepter les conditions d'une marque et soumettre la demande = au coach, pas à l'IA.
- Écarté du lancement : check-in du matin (remplacé par Montres), retour vidéo (Mux payant), nutrition et clone vocal (pas faits chez Damien).
- ~~Temps humain à borner~~ : sans objet, l'accompagnement est un skill (29/11).

## Prix — grille de Damien (29/11, remplace le modèle « < 100 € / −50 % »)
| | Early bird | Ensuite |
|---|---|---|
| 1 skill — acheteur du Kit App Sexy | 97 € | 200 € |
| 1 skill — sans kit | 150 € | 300 € |
| 3 skills (2 + 1 offert) — avec kit | 200 € | 400 € |
| 3 skills (2 + 1 offert) — sans kit | 250 € | 500 € |
- ✅ Tableau VALIDÉ par Damien le 29/11 (1er chiffre = avec kit, 2e = sans kit).
- Cohérent : pack = prix de 2 skills (avec kit), un peu moins que 2 (sans kit : 250 < 300, 500 < 600).
- La remise « acheteurs du kit » fait ≈ −35 % (97 vs 150) puis −33 % (200 vs 300), plus −50 %.
- Fin de l'early bird : **10 places** (décidé 29/11), un seul compteur toutes lignes confondues (reco Claude, non confirmée). Le compteur affiché doit être réel (ventes vraies).

## Les 5 axes (résumé)
1. Un seul module vendu comme résultat chronométré (Antoine : « tu vends l'atteinte d'un résultat » ; Aurélien : « raisonner en value », pas 50 skills).
2. Mécanisme nouveau : la fonctionnalité sort habillée au style de l'app du coach (combinée au Kit App Sexy).
3. Réponse à l'objection de Seb : on vend du temps + les erreurs déjà payées (Aurélien : « tu vends du temps »).
4. Mises à jour = abonnement possible (Aurélien : maintenance → « petit MRR » ; Antoine dit l'inverse : l'IA fait le SAV). À trancher.
5. Valider avant de construire : acheteurs du Kit App Sexy + groupe de Seb (Aurélien : parler à 10-20 clients d'abord).

## ⚠️ À savoir
- La preuve vaut pour l'app de Damien (Netlify/Blobs/son moteur), pas encore pour l'app d'un autre coach : tester le skill sur l'app de Seb avant de vendre.
- « Plug and play » risqué pour montres et clone vocal (accès Garmin/Strava, comptes payants, Strava ≈ 60 €/an et 10 membres max).
- Chiffres d'Antoine/Aurélien déclarés, non vérifiés ; transcriptions automatiques à réécouter avant citation publique.
- Pousser la branche = deploy du site : annoncer à Damien et attendre son OK.

## Prochain pas
Cartographier le coach vocal V2 (pipeline, fournisseurs, ce qu'un membre peut dire, dépendances à reproduire chez un autre coach) → section « Module 1 » ci-dessous, puis décider le format du skill exportable.

## Module 1 — Dicter sa séance (carte du coach vocal, lue sur origin/main du dashboard le 29/11)
> Le checkout local du dashboard est sur une branche périmée (`feat/voice-location-override`) : lire avec `git show origin/main:<chemin>`.

**Circuit, en 4 temps**
1. Micro : `src/v2/coach/ecoute.js` (MediaRecorder via `src/native/voix.js`), audio jamais conservé, repli sur saisie écrite ; UI `src/v2/coach/Coach.jsx`.
2. Transcription : `netlify/functions/onboarding-transcribe.js`, réglée par `lib/voice/stt.js` → **Groq whisper-large-v3** par défaut (repli OpenAI whisper-1). ✅ vérifié.
3. Compréhension : `netlify/functions/voice-command.js`, réglée par `lib/voice/llm.js` → **claude-haiku-4-5** par défaut (✅ vérifié), registre FERMÉ d'intentions `lib/voice/intents.js`. La function n'applique rien. `voice-turn.js` = transcription + routage en un appel.
4. Effet : le front confirme puis applique ; `voiceBuildOverride` (`src/native/voice-dispatch.js`) écrit `user.session_override` (zones de douleur, fatigue, durée max) lu par `session-today.js` ; sinon calendrier, matériel, fréquence, programme.

**Ce qu'un membre peut dire (exemples réels)** : « j'ai que 10 minutes », « j'ai mal aux épaules, genre 3 sur 10 », « lance ma séance », « j'ai acheté des haltères », « je passe à 4 fois par semaine », « ajoute du padel jeudi », « remets ma séance d'hier à aujourd'hui », « change cet exo », « travaille plutôt mes épaules ». Phrases à risque testées dans `tests/native/voice-dispatch.test.js`.

**Ce qu'un autre coach devra brancher** : clés `GROQ_API_KEY` + `ANTHROPIC_API_KEY` (+ variables `STT_VENDOR`, `VOICE_VENDOR`, `VOICE_MODEL`, arrêt d'urgence `FEATURE_VOICE_ONBOARDING`), stockage (store `onboarding_voice`, `events`), auth + limite de débit + quota IA. Coût estimé par la carte : ≈ 0,0027 $ par vocal (≈ 9 $/mois pour 320 membres) — non revérifié.

**Ce que ça veut dire pour le skill**
- Le cœur exportable = registre fermé d'intentions + confirmation avant d'appliquer + phrases à risque testées. C'est la méthode, ce qui ne se recopie pas d'un prompt.
- Le branchement final (« ce que l'app change ») dépend du modèle de données du coach : le skill doit demander à l'IA de l'acheteur de cartographier SON app pour relier chaque intention.
- Limites connues : genou pas reconnu comme zone de douleur (épaules, hanches, chevilles, colonne seulement) ; pas de « je suis à la salle » sur main.

Docs : `docs/ops/coach-vocal-variables.md` (main), `docs/coach-vocal/cadrage-elargissement.md`, `docs/coach-vocal/validation-14-reponses.md`.

**Format TRANCHÉ 29/11 : skill Claude Code + mini-vidéo d'installation (≈ 5 min, comme Antoine).** La vidéo répond à l'objection de Seb (« ça dépend si je galère »).

**Prochaine étape** : écrire le skill (cartographie de l'app de l'acheteur → registre fermé d'intentions → confirmation avant d'appliquer → phrases à risque testées), puis test d'installation sur l'app de Seb, puis tournage de la vidéo (Damien).

## Idée annoncée 29/11 : catalogue d'inspiration par abonnement
- Damien va créer un catalogue d'inspiration vendu par abonnement (produit séparé des skills). Contenu, prix, format : non définis.
- Lien probable : les fiches du skill `copie-conforme` (mécaniques d'UI mesurées, rangées en catalogue).
- ⚠️ Licences : Process interdit l'usage de ses composants dans un kit/bibliothèque revendue (mémoire `reference_process_licence.md`) ; vérifier aussi 10K Design. Les fiches copie-conforme ne doivent pas reprendre les éléments d'une marque (mascotte, son, logo, illustration).

## Pages de prévente (29/11, local, rien poussé)
- `/espace-pro/` : catalogue des offres pro, structure de antoinebm.com/produit (en-tête, signature, grille), DA Kit App Sexy. 2 cartes : Kit Fonctionnalités (prévente, 10 places, dès 97 €) et Kit App Sexy (399 €). Lien « Mon espace acheteur » → `/kit-app-sexy/espace/` (l'espace acheteur existant n'est PAS déplacé : des acheteurs ont déjà le lien).
- `/kit-fonctionnalites/` : vraie page de prévente (le squelette est remplacé). Textes = brouillon de Claude à partir des mots validés ; Damien relit.
- Vérifié Playwright 375 et 1366 : aucun débordement, aucune erreur, aucun fichier manquant.
- A-BRANCHER avant mise en ligne : 4 liens PayPal (97 / 150 / 200 / 250 €), la date de livraison, comment vérifier qu'un acheteur a bien le Kit App Sexy (prix 97/200 €), noindex à retirer.
- ⚠️ La page `/kit-app-sexy/` en prod affiche encore « 199 € jusqu'au 22/11, puis 399 € » (date passée) : à corriger, et vérifier le montant réel du lien PayPal.

## Finalisation prévente (29/11, local, rien poussé)
- Livraison affichée : **15 décembre** (remboursé si non livré).
- Prix acheteurs du kit (97 € / 200 €) : **uniquement dans l'espace acheteur** (`/kit-app-sexy/espace/`, bloc « Réservé aux acheteurs du kit », source `kit-espace-app`, rebuild fait). La page publique renvoie vers l'espace pour ces prix ; elle porte en direct 150 € et 250 €.
- 4 liens PayPal : formulaires de création ouverts via le connecteur PayPal, à valider par Damien ; liens à coller dans `kit-fonctionnalites/index.html` (`data-a-brancher="paypal-150"`, `"paypal-250"`) et `kit-espace-app/src/textes.ts` (`A-BRANCHER-PAYPAL-97`, `-200`), puis rebuild de l'espace.
- Lien 1 skill : champ obligatoire « Quel skill ? » au paiement.
- Vérifié : `npm test` 237/237 ; Playwright 375 et 1366, page + espace (API simulée) : aucun débordement, aucune erreur.
- Skills en cours d'écriture dans `~/Projects/kit-fonctionnalites-skills` (dépôt local privé, hors site public).
- Reste avant mise en ligne : liens PayPal, retirer noindex, OK de Damien pour pousser (= deploy).

## Pack Kit App Sexy + 3 skills (VALIDÉ 29/11)
- **299 € au lancement (10 places), 599 € ensuite.** Lien PayPal 299 € : formulaire ouvert, à valider par Damien, à brancher sur `data-a-brancher="paypal-299"`.
- Page refaite sur la trame de la page produit d'Antoine (Kit de Montage IA) : structure reprise, pas le texte.
- ⚠️ « Adapter au matériel » : le choix du lieu n'est PAS sur main (branche `feat/materiel-par-lieu` non fusionnée) ; la page dit « choix du lieu en cours ». Fusionner avant le 15/12 ou changer la promesse.
- Skills v1 : `~/Projects/kit-fonctionnalites-skills` (4 dossiers, tests hors ligne verts, jamais essayés sur une vraie app).

## Liens PayPal branchés (29/11)
- 97 € 1 skill kit `2WBK5MX3G24MC` (variante Skill) · 150 € 1 skill `7MLME32EW6DZN` (variante Skill) · 200 € 3 skills kit `KPZCMNT7PHYMU` · 250 € 3 skills `XVM6NZK6GLFX4` · 299 € pack `XV64J8NB2F4BC`. Tous répondent 200.
- 299 € ajouté aux montants « vente du kit » (`KIT_PRIX` par défaut) : l'acheteur du pack reçoit l'accès au Kit App Sexy. ⚠️ Si `KIT_PRIX` est défini dans Netlify, y ajouter 299.00 à la main.
- Ventes de skills (97/150/200/250) : aucun traitement automatique, livraison manuelle le 15/12 (email PayPal de chaque vente).
- noindex retiré de /kit-fonctionnalites/ (reste sur /espace-pro/). Pousser = mise en ligne : OK de Damien requis.

## EN LIGNE 29/11 16:3x (deploy 6b0c440c, commit 6670996, poussé sur main)
- GitHub Actions bloqué (facturation) → publication manuelle : worktree propre détaché, `docs/ tests/ kit-espace-app/ README.md .github` RETIRÉS de la copie, `npm ci --omit=dev`, `netlify-cli@26.0.1 deploy --prod --site fc8d69e0-2b8f-44b6-aef8-f9524e80104d --dir=. --functions=netlify/functions --skip-functions-cache`.
- ⚠️ Avant ce deploy, `docs/` du site était servi en public (ex. /docs/methode-ikea-admin-api.md = 200). Maintenant 404. Toute publication future avec `--dir=.` (deploy.yml compris) le republie : retirer docs/ ou ajouter une règle 404 dans netlify.toml.
- Vérifié en ligne : /kit-fonctionnalites/, /espace-pro/, /kit-app-sexy/espace/ = 200 avec le nouveau contenu ; /api/kit-app-sexy/moi = 401 ; webhook GET = 405.
- En cours : skill dicter-sa-seance restructuré (cadrage demandes/réponses + clés API fournisseurs + branchement technique).

## VENTE AUTOMATIQUE EN LIGNE (30/11, deploy 6b0db9cf, commit faf1afe sur main)
- Webhook : ventes reconnues par le NOM D'ARTICLE PayPal (préfixe tolérant), avant kit / IKEA / Club. 97 € sans nom ou sans commande → 500 (PayPal réessaie), jamais IKEA. Store Blobs `kit_fonctionnalites`.
- Compteur réel : GET /api/kit-fonctionnalites/places (vérifié : 10/10). À 0 : la page, l'espace pro et l'espace acheteur basculent seuls au plein prix (liens plein prix : 300 2JN93UZX5NW4U · 200 kit BFZGRWU9W2U64 · 500 SXXEXCHW7R5Q4 · 400 kit 73UF5HFTBNCD2 · 599 9WN8JDLALRJQA).
- À la 10e vente, l'alerte dit de DÉSACTIVER les 5 liens de lancement dans PayPal (à faire à la main).
- Espace acheteur : skills seuls / kit / les deux ; skills coupés séparément du kit (sauf skills du pack).
- Zips DÉPOSÉS en prod le 30/11 (dicter 63 Ko, materiel 27 Ko, montres = les 2 skills montres, 47 Ko). Le serveur les ouvre le 15/12 00:00 (Paris) : livraison automatique. Redéposer = `scripts/deposer-skills.mjs … --go`.
- Admin : `scripts/kit-fonctionnalites-admin.mjs lister | couper <email> <raison> | rouvrir <email> | skill <email> <dicter|materiel|montres>` (dry-run sans --go ; BLOBS_SITE_ID=fc8d69e0-… BLOBS_TOKEN = jeton du CLI netlify).
- Reste : CGV (cgv-kit-fonctionnalites.html) = BROUILLON à relire par Damien ; pas d'email auto « c'est disponible » le 15/12 ; variante PayPal (skill choisi) jamais vue sur une vraie vente ; skills montres sans test exécutable ; tester les skills sur l'app de Seb ; tourner la vidéo (VIDEO-INSTALLATION.md du dépôt skills).
