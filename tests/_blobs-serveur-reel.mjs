// Faux SERVEUR Blobs pour la VRAIE bibliothèque @netlify/blobs (aucun mock.module : ce fichier ne doit pas être
// importé par un test qui charge un mock Blobs (_kit-blobs-mock.mjs…), le mock remplacerait la bibliothèque).
//
// POURQUOI. Les mocks du dépôt remplacent la bibliothèque : ils ont appliqué `onlyIfMatch` à setJSON, que la
// vraie bibliothèque (10.7.9) abandonne en silence (setJSON étale `...conditions` au lieu de passer `conditions`
// à makeRequest, voir node_modules/@netlify/blobs/dist/main.js, Store.setJSON). Des tests de course verts, une
// écriture sans condition en production. Ici c'est la vraie bibliothèque qui parle HTTP à un serveur qui, lui,
// applique If-Match / If-None-Match comme Netlify (412), pose un ETag, et se laisse saboter à la demande.
//
// `echecPut(cle)` : renvoie ce statut (403, 500…) SANS écrire, avec la réponse qu'aurait le serveur (pas d'ETag).
// `avantPut(cle)` : crochet appelé juste avant d'appliquer un PUT (un écrivain concurrent).
// `entetes` : journal des en-têtes des PUT (pour prouver que If-Match / If-None-Match PARTENT).
import { getStore } from '@netlify/blobs';

export const SITE = 'site-test';
export const EDGE = 'https://edge.blobs.test';

export const creerServeur = () => {
  const donnees = new Map(); // `${store}/${cle}` → { texte, etag }
  const serveur = { donnees, puts: [], echecPut: null, avantPut: null, seq: 0, requetes: [] };

  const lire = (store, cle) => donnees.get(`${store}/${cle}`);
  serveur.lireJSON = (store, cle) => { const e = lire(store, cle); return e ? JSON.parse(e.texte) : undefined; };
  serveur.poser = (store, cle, valeur) => { const etag = `"e${++serveur.seq}"`; donnees.set(`${store}/${cle}`, { texte: JSON.stringify(valeur), etag }); return etag; };

  serveur.fetch = async (url, options = {}) => {
    const u = new URL(url);
    const methode = String(options.method || 'GET').toUpperCase();
    const morceaux = u.pathname.split('/').filter(Boolean); // [siteID, "site:<store>", ...clé]
    const store = (morceaux[1] || '').replace(/^site:/, '');
    const cle = morceaux.slice(2).join('/');
    const entetes = Object.fromEntries(Object.entries(options.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    serveur.requetes.push({ methode, store, cle, entetes });
    const reponse = (corps, statut = 200, h = {}) => new Response(corps, { status: statut, headers: h });

    if (methode === 'GET' && !cle) {
      const prefix = u.searchParams.get('prefix') || '';
      const blobs = [...donnees.entries()]
        .filter(([k]) => k.startsWith(`${store}/`) && k.slice(store.length + 1).startsWith(prefix))
        .map(([k, e]) => ({ key: k.slice(store.length + 1), etag: e.etag, size: e.texte.length }));
      return reponse(JSON.stringify({ blobs, directories: [] }), 200, { 'content-type': 'application/json' });
    }
    if (methode === 'GET') {
      const e = lire(store, cle);
      return e ? reponse(e.texte, 200, { etag: e.etag }) : reponse('', 404);
    }
    if (methode === 'DELETE') { donnees.delete(`${store}/${cle}`); return reponse('', 204); }
    if (methode === 'PUT') {
      serveur.puts.push({ store, cle, entetes });
      if (serveur.avantPut) await serveur.avantPut(cle, store);
      const echec = serveur.echecPut?.(cle, store);
      if (echec) return reponse('refusé', echec);
      const e = lire(store, cle);
      if (entetes['if-none-match'] === '*' && e) return reponse('', 412);
      if (entetes['if-match'] && (!e || e.etag !== entetes['if-match'])) return reponse('', 412);
      const etag = `"e${++serveur.seq}"`;
      donnees.set(`${store}/${cle}`, { texte: typeof options.body === 'string' ? options.body : String(options.body), etag });
      return reponse('', 200, { etag });
    }
    return reponse('', 405);
  };

  // `strong` : le store lit à l'origine (uncachedEdgeURL), comme le script d'administration.
  serveur.store = (name = 'affiliation', extra = {}) => getStore({
    name, siteID: SITE, token: 'jeton-test', edgeURL: EDGE, uncachedEdgeURL: EDGE, fetch: serveur.fetch, ...extra,
  });

  // Pour le code qui appelle getStore({ name }) tout seul (ex. store() de kit-app-sexy.js) : contexte d'environnement
  // + fetch global. À défaire avec `serveur.detacher()`.
  serveur.attacher = () => {
    const avant = { ctx: process.env.NETLIFY_BLOBS_CONTEXT, fetch: globalThis.fetch };
    process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: EDGE, uncachedEdgeURL: EDGE, siteID: SITE, token: 'jeton-test' })).toString('base64');
    globalThis.fetch = (u, o) => serveur.fetch(u, o);
    serveur.detacher = () => {
      if (avant.ctx === undefined) delete process.env.NETLIFY_BLOBS_CONTEXT; else process.env.NETLIFY_BLOBS_CONTEXT = avant.ctx;
      globalThis.fetch = avant.fetch;
    };
  };
  return serveur;
};
