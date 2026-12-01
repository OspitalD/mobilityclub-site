// Écritures Blobs CONDITIONNELLES qui tiennent vraiment : If-Match (etag lu) et If-None-Match (création seule).
//
// POURQUOI CE MODULE EXISTE. Avec @netlify/blobs 10.7.9, `setJSON(cle, valeur, { onlyIfMatch | onlyIfNew })` abandonne
// la condition en silence : la bibliothèque étale `...conditions` dans les arguments de makeRequest, qui lit un
// paramètre nommé `conditions` (node_modules/@netlify/blobs/dist/main.js, Store.setJSON). Aucun en-tête ne part, le
// résultat vaut toujours { modified: true }. `set(cle, texte, { onlyIfMatch | onlyIfNew })` transmet bien la
// condition : on écrit donc du JSON avec `set`. Prouvé contre la vraie bibliothèque dans
// tests/blobs-conditionnel-reel.test.mjs (test « CANARI » : il tombera le jour où la bibliothèque est corrigée).
//
// DEUXIÈME PIÈGE. Avec une condition, `set` rend { modified: false } sur 412 et { modified: true, etag } sur TOUT
// AUTRE statut : un 403 (URL signée expirée), un 400, un 5xx après les reprises passent pour une réussite, avec un
// etag vide. On ne croit donc « modified: true » que si l'etag est présent ; sans etag on relit (lecture forte) et on
// compare : l'écriture n'a eu lieu que si le blob contient exactement ce qu'on a envoyé.
//
// Résultat : { ok: true, etag } | { ok: false, raison: 'conflit' | 'non_ecrit' }.
//   conflit    : le serveur a refusé la condition (quelqu'un a écrit entre-temps, ou le blob existe déjà) ;
//   non_ecrit  : le serveur n'a pas appliqué l'écriture (erreur, refus) : rien n'a changé, on ne peut pas dire pourquoi.
// Une exception de la bibliothèque (réseau) n'est PAS attrapée ici : l'appelant décide.

const lireFort = async (S, cle) => {
  try { return await S.get(cle, { type: 'json', consistency: 'strong' }); } catch {
    // Handlers Lambda : `strong` y est refusé (BlobsConsistencyError). Mieux vaut une lecture éventuelle qu'aucune : au
    // pire elle rend une version périmée, donc « non écrit », ce qui est le côté sûr.
    return S.get(cle, { type: 'json' });
  }
};

const confirmer = async (S, cle, texte, etag) => {
  if (etag) return { ok: true, etag };
  let present = null;
  try { present = await lireFort(S, cle); } catch { return { ok: false, raison: 'non_ecrit' }; }
  return present !== null && JSON.stringify(present) === texte ? { ok: true, etag: '' } : { ok: false, raison: 'non_ecrit' };
};

// Remplace `cle` SEULEMENT si son etag est encore `etag`.
export const ecrireSiEtag = async (S, cle, valeur, etag) => {
  if (typeof etag !== 'string' || !etag) return { ok: false, raison: 'sans_etag' };
  const texte = JSON.stringify(valeur);
  const r = await S.set(cle, texte, { onlyIfMatch: etag });
  if (r?.modified === false) return { ok: false, raison: 'conflit' };
  return confirmer(S, cle, texte, r?.etag);
};

// Crée `cle` SEULEMENT si elle n'existe pas. `conflit` = elle existe déjà.
export const ecrireSiNouveau = async (S, cle, valeur) => {
  const texte = JSON.stringify(valeur);
  const r = await S.set(cle, texte, { onlyIfNew: true });
  if (r?.modified === false) return { ok: false, raison: 'conflit' };
  return confirmer(S, cle, texte, r?.etag);
};

// Lecture avec etag pour une lecture-modification-écriture. Forte d'abord (sinon l'etag peut dater de 60 s et
// l'écriture conditionnelle échouerait en boucle), repli éventuel pour les handlers Lambda.
export const lireAvecEtagFort = async (S, cle) => {
  let r;
  try { r = await S.getWithMetadata(cle, { type: 'json', consistency: 'strong' }); } catch { r = await S.getWithMetadata(cle, { type: 'json' }); }
  return r ? { valeur: r.data, etag: r.etag || null, cle } : null;
};
