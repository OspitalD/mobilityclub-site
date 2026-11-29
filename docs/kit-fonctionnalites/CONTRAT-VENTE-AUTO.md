# Contrat — vente automatique Kit Fonctionnalités (29/11)

Branche `feat/kit-fonctionnalites-vente-auto` (depuis origin/main = 6670996 = prod). Worktree `~/Projects/wt-kit-fonctionnalites`.
Filet : `npm test 2>&1 | grep -E '^ℹ (tests|pass|fail)|✖'` (base mesurée 238/238). Node 26. `npm ci` déjà fait.

## Arbitrages (ne pas renégocier)
- Prix lancement (10 places, compteur UNIQUE toutes lignes) : 1 skill 150 € (acheteur kit 97 €), 3 skills 250 € (kit 200 €), pack Kit App Sexy + 3 skills 299 €.
- Prix après 10 places : 1 skill 300 € (kit 200 €), 3 skills 500 € (kit 400 €), pack 599 €.
- Livraison 15/12/2026, remboursé si non livré. Prévente.
- Liens PayPal (hébergés ncp, pas de custom_id) — lancement : 97 `2WBK5MX3G24MC`, 150 `7MLME32EW6DZN` (ces 2 ont une variante « Skill » : Dicter sa séance / Adapter la séance au matériel / Brancher les montres), 200 `KPZCMNT7PHYMU`, 250 `XVM6NZK6GLFX4`, 299 `XV64J8NB2F4BC`. Liens « plein prix » : constantes dans `netlify/lib/kit-fonctionnalites.js`, `null` tant qu'absentes → le front garde les liens de lancement.
- Noms d'articles PayPal (tels que créés) : « Kit Fonctionnalités · 1 skill (acheteur Kit App Sexy) », « Kit Fonctionnalités · 1 skill », « Kit Fonctionnalités · 3 skills (acheteur Kit App Sexy) », « Kit Fonctionnalités · 3 skills », « Kit App Sexy + 3 skills (pack lancement) ».
- Textes de vente = Damien ; on n'invente aucune promesse. Emails : courts, factuels, dans la forme des emails du kit (`gabarit`, `p`, `boutonEspace` de netlify/lib/kit-app-sexy.js).

## Défaut vivant à corriger d'abord (BLOQUANT)
97 € = aussi la Méthode IKEA avec appels (`offreIkeaDuMontant`, netlify/functions/paypal-to-skool.js:209, appelé ~:322 ; IKEA se vend AUSSI par lien hébergé). Une vente skill à 97 € ouvre aujourd'hui l'accès IKEA + consomme un ticket d'appel. Inversement, une vente IKEA ne doit JAMAIS devenir une vente skill.
→ Router par le NOM DE L'ARTICLE de la commande PayPal (GET /v2/checkout/orders/{order_id}, `purchase_units[].items[].name` ; `emailDuPayeur` appelle déjà cette route) : nom commençant par « Kit Fonctionnalités » ou « Kit App Sexy + 3 skills » = vente Kit Fonctionnalités. Pour 97 € le montant seul ne décide jamais : commande illisible + 97 € → 500 (PayPal réessaie), jamais IKEA par défaut. Pour un montant qui n'est PAS 97, une commande illisible garde le comportement actuel. Récupérer la variante choisie (Skill) si PayPal l'expose (nom, description, sku) ; sinon `skill: null` et l'alerte à Damien le dit.
- 299 € (pack) : reste une vente du kit (accès espace + email kit + rang kit, déjà en place) ET une vente Kit Fonctionnalités (3 skills). Les deux, un seul email acheteur si possible (sinon deux, mais jamais zéro).

## Données
- Store Blobs `kit_fonctionnalites` (le déclarer partout où les stores du site sont classés — chercher le test/rail qui classe les stores). Cohérence par défaut (PAS `strong` : casse les handlers Lambda en prod) ; idempotence via `setJSON(..., { onlyIfNew: true })`.
- `ventes/<capture_id>` trace idempotente ; `acheteurs/<hash email>` = { email, skills: ['dicter','materiel','montres'] (union), kit: bool, achats: [...], created_at, updated_at } ; `places/<n>` réservation du rang de prévente (comme `attribuerRang` du kit).
- Places restantes = max(0, 10 − rangs pris). Une vente après la 10e place reste acceptée (payée) et compte.

## Lots
Lot A (backend) : `netlify/lib/kit-fonctionnalites.js` (routage, enregistrement, emails acheteur + alerte Damien via `envoyerEmail`, `placesRestantes()`), branchement AVANT kit et IKEA dans paypal-to-skool.js, endpoint public `GET /api/kit-fonctionnalites/places` → `{ restantes, total: 10 }` (cache court), tests : 97 skill ≠ IKEA, 97 IKEA ≠ skill, 299 = kit + skills, idempotence, compteur, commande illisible à 97 → 500.
Lot B (front + accès) : page `/kit-fonctionnalites/` lit les places (« N places restantes » ; à 0 → prix pleins + liens pleins si définis) ; même logique dans l'espace acheteur ; l'espace `/kit-app-sexy/espace/` accepte la connexion d'un acheteur de skills SANS kit et ne lui montre QUE ses skills (« Arrive le 15 décembre », puis téléchargement) ; kit+skills voit les deux ; CGV `cgv-kit-fonctionnalites.html` (dérivée de cgv-kit-app-sexy.html : prévente, rétractation, livraison 15/12, remboursement) liée depuis la page et l'email ; script admin pour déposer les zips des skills le 15/12.
