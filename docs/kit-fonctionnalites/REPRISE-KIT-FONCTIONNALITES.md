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
1. Premier module : « adapter la séance au matériel » OU « dicter sa séance ». ← question posée, pas répondue.
2. Nom définitif, promesse, prix, mode d'accès (achat / liste d'attente / prévente).
3. Ajouter ou non les 5 axes en notes dans le squelette (question posée, pas répondue).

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
Demander à Damien : premier module « matériel » ou « dicter sa séance » ? (2 min)
