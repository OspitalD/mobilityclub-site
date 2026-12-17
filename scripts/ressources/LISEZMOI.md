# Pages « 4 semaines » (lead magnets)

Une seule mise en page pour toutes les séances. Chaque séance du Reel = une fiche.

- `modele-tete.html` : l'en-tête et le style (gabarit de /squat).
- `exercices.json` : titre simple, vidéo (serveur ou site, **jamais YouTube**) et consignes de chaque exercice. Écrit une fois, réutilisé partout.
- `fiches/<slug>.json` : les textes de la séance et les doses des 4 semaines, copiées de l'algo (buildSession).
- `generer.mjs` : fiche → `ressources/<slug>.html`, en ligne à `/ressources/<slug>`, hors index.

## Ajouter une séance

1. `node usine/algo/progression4.mjs <repo mobility-dashboard> epaule > /tmp/prog.json`
2. `node scripts/ressources/nouvelle-fiche.mjs /tmp/prog.json epaule-pull-02 ÉPAULES pull`
3. Relire les champs `_a_relire` de la fiche, compléter les exercices nouveaux dans `exercices.json` (puis retirer leur `_a_relire`).
4. `node scripts/ressources/generer.mjs epaule-pull-02`, PR, fusion = en ligne.
5. Règle PlugKit du Reel : bouton « Mes 4 semaines » vers `/ressources/epaule-pull-02`.

Ne jamais modifier `ressources/*.html` à la main : `tests/ressources.test.mjs` le détecte.
