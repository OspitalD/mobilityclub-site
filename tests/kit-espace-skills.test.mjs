// Espace acheteur : acheteurs de skills (Kit Fonctionnalités) avec ou sans le kit. Un acheteur de skills
// SANS kit se connecte avec le même code et ne voit QUE ses skills. Blobs et Resend simulés.
import { test, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

// ── Blobs simulé : JSON, binaire, texte, onlyIfNew, list avec prefix ─────────────
const stores = new Map();
const magasin = (nom) => { if (!stores.has(nom)) stores.set(nom, new Map()); return stores.get(nom); };

mock.module('@netlify/blobs', {
  namedExports: {
    connectLambda: () => {},
    getStore: (opt) => {
      const M = magasin(typeof opt === 'string' ? opt : opt?.name);
      return {
        get: async (key, { type } = {}) => {
          if (!M.has(key)) return null;
          const e = M.get(key);
          if (type === 'json') return e.kind === 'json' ? structuredClone(e.v) : JSON.parse(Buffer.from(e.v).toString('utf8'));
          if (type === 'arrayBuffer') {
            const b = Buffer.from(e.kind === 'json' ? JSON.stringify(e.v) : e.v);
            return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
          }
          return e.kind === 'json' ? JSON.stringify(e.v) : Buffer.from(e.v).toString('utf8');
        },
        set: async (key, value, { onlyIfNew } = {}) => {
          if (onlyIfNew && M.has(key)) return { modified: false };
          M.set(key, { kind: 'raw', v: typeof value === 'string' ? value : Buffer.from(value) });
          return { modified: true };
        },
        // Comme la vraie bibliothèque 10.7.9 : setJSON IGNORE onlyIfNew / onlyIfMatch ; seule set les applique.
        setJSON: async (key, value) => {
          M.set(key, { kind: 'json', v: structuredClone(value) });
          return { modified: true };
        },
        delete: async (key) => { M.delete(key); },
        list: async ({ prefix = '' } = {}) => ({ blobs: [...M.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }),
      };
    },
  },
});

const { default: api } = await import('../netlify/functions/kit-app-sexy-api.js');
const { hashEmail } = await import('../netlify/lib/methode-ikea.js');
const { deposerSkill, LIVRAISON_SKILLS } = await import('../netlify/lib/kit-fonctionnalites.js');

const ORIGIN = 'https://www.mobilityclub.co';
const ADMIN = 'admin-token-de-test-suffisamment-long';
let mails;
const kit = () => magasin('kit_app_sexy');

const appel = async (chemin, { method = 'GET', body, raw, cookie, auth, origin, type = 'application/json', form } = {}) => {
  const headers = {
    ...(cookie ? { cookie } : {}),
    ...(auth ? { authorization: `Bearer ${auth}` } : {}),
    ...(origin ? { origin } : {}),
  };
  let corps;
  if (form) corps = form;
  else if (raw !== undefined) { corps = raw; headers['Content-Type'] = type; }
  else if (body !== undefined) { corps = JSON.stringify(body); headers['Content-Type'] = type; }
  const res = await api(new Request(`${ORIGIN}/api/kit-app-sexy/${chemin}`, { method, headers, ...(corps !== undefined && !['GET', 'HEAD'].includes(method) ? { body: corps } : {}) }));
  const brut = res.status === 204 ? Buffer.alloc(0) : Buffer.from(await res.arrayBuffer());
  const ct = res.headers.get('content-type') || '';
  return {
    status: res.status,
    headers: res.headers,
    buf: brut,
    text: brut.toString('utf8'),
    body: ct.includes('json') ? JSON.parse(brut.toString('utf8')) : null,
    cookie: (res.headers.get('set-cookie') || '').split(';')[0],
    setCookie: res.headers.get('set-cookie') || '',
  };
};
const admin = (chemin, opts = {}) => appel(`admin/${chemin}`, { auth: ADMIN, ...opts });

const fiche = (email, extra = {}) => {
  const e = email.toLowerCase();
  const f = { email: e, rang: 1, audit: true, bonus: true, source: 'paypal', note: null, coupe_at: null, coupe_raison: null, purge_at: null, created_at: '2026-11-01T10:00:00.000Z', updated_at: '2026-11-01T10:00:00.000Z', onboarding: null, achats: [{ capture_id: `CAP-${e}`, order_id: 'O1', montant: '199.00', paid_at: '2026-11-01T10:00:00.000Z' }], ...extra };
  kit().set(`buyers/${hashEmail(e)}`, { kind: 'json', v: f });
  return f;
};

const foncStore = () => magasin('kit_fonctionnalites');
const acheteurSkills = (email, skills, extra = {}) => {
  const e = email.toLowerCase();
  foncStore().set(`acheteurs/${hashEmail(e)}`, { kind: 'json', v: { email: e, skills, kit: false, achats: [{ capture_id: `CAP-${e}`, montant: '150.00', offre: '1skill', paid_at: '2026-11-30T10:00:00.000Z' }], created_at: '2026-11-30T10:00:00.000Z', updated_at: '2026-11-30T10:00:00.000Z', ...extra } });
};

const dernierCode = (re) => {
  const m = [...mails].reverse().find((x) => re.test(x.subject));
  return m.subject.slice(-6);
};
const connecter = async (email, re = /^Ton code Kit (App Sexy|Fonctionnalités) : \d{6}$/) => {
  const r1 = await appel('request-code', { method: 'POST', body: { email } });
  assert.equal(r1.status, 200);
  const r2 = await appel('verify-code', { method: 'POST', body: { email, code: dernierCode(re) } });
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  return r2.cookie;
};
const ZIP = (n = 300) => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(n, 7)]);
const apresLeQuinze = () => mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-16T10:00:00+01:00') });

beforeEach(() => {
  stores.clear();
  mails = [];
  process.env.METHODE_IKEA_SESSION_SECRET = 'x'.repeat(40);
  process.env.METHODE_IKEA_ADMIN_TOKEN = ADMIN;
  delete process.env.METHODE_IKEA_ADMIN_ORIGINS;
  process.env.RESEND_API_KEY = 're_test';
  process.env.URL = ORIGIN;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === 'https://api.resend.com/emails') {
      mails.push(JSON.parse(options.body));
      return new Response('{"id":"mail"}');
    }
    throw new Error(`fetch inattendu: ${url}`);
  };
});
afterEach(() => { mock.timers.reset(); });

// ── Profils ─────────────────────────────────────────────────────────────────
const CLES_DU_KIT = ['livraisons', 'dossier', 'captures', 'rang', 'audit', 'bonus', 'perso', 'bonus_echeance'];
const ROUTES_DU_KIT = ['dossier', 'captures', 'contenu/video', 'contenu/grille', 'fichier/audit/kit.zip', 'perso/page/', 'perso/fichier/rendu.zip'];

test('skills SANS kit : même code par email (en-tête Kit Fonctionnalités), connexion, et QUE ses skills', async () => {
  acheteurSkills('skill@exemple.fr', ['dicter']);
  const cookie = await connecter('skill@exemple.fr');
  const m = mails.find((x) => /^Ton code Kit Fonctionnalités : \d{6}$/.test(x.subject));
  assert.ok(m, 'email de code dédié');
  assert.match(m.html, />Kit Fonctionnalités · Damien Ospital</);
  assert.doesNotMatch(m.html, /Kit App Sexy/);
  const r = await appel('moi', { cookie });
  assert.equal(r.status, 200);
  assert.equal(r.body.kit, false);
  assert.equal(r.body.email, 'skill@exemple.fr');
  assert.deepEqual(r.body.skills, [{ slug: 'dicter', titre: 'Dicter sa séance', date: LIVRAISON_SKILLS, etat: 'a_venir' }]);
  for (const k of CLES_DU_KIT) assert.ok(!(k in r.body), `« ${k} » (kit) ne doit pas apparaître`);
  assert.doesNotMatch(r.text, /video|grille|audit|captures|dossier/i, 'aucune trace du kit dans la réponse');
});

test('skills SANS kit : toutes les routes du kit refusent (403 no_kit), jamais de contenu', async () => {
  acheteurSkills('skill@exemple.fr', ['dicter', 'materiel', 'montres']);
  const cookie = await connecter('skill@exemple.fr');
  for (const route of ROUTES_DU_KIT) {
    const r = await appel(route, { cookie });
    assert.equal(r.status, 403, route);
    assert.ok(![200, 302].includes(r.status));
  }
  const post = await appel('captures', { method: 'POST', cookie, form: (() => { const f = new FormData(); f.set('image', new File([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])], 'a.png', { type: 'image/png' })); return f; })() });
  assert.equal(post.status, 403);
  assert.equal([...magasin('kit_app_sexy').keys()].filter((k) => k.startsWith('captures/') || k.startsWith('buyers/')).length, 0, 'rien écrit côté kit');
});

test('avant le 15/12 : « arrive le 15 décembre », aucun lien, téléchargement refusé même avec le zip déposé', async () => {
  acheteurSkills('skill@exemple.fr', ['dicter']);
  assert.equal((await deposerSkill('dicter', ZIP())).octets, 304);
  const cookie = await connecter('skill@exemple.fr');
  const r = await appel('moi', { cookie });
  assert.equal(r.body.skills[0].etat, 'a_venir');
  assert.ok(!('url' in r.body.skills[0]));
  const d = await appel('skill/dicter', { cookie });
  assert.equal(d.status, 403);
  assert.equal(d.body.error, 'pas_encore');
  assert.equal(d.buf.length < 100, true, 'aucun octet du zip');
});

test('après le 15/12 : en préparation tant que le zip n\'est pas déposé, puis lien et téléchargement', async () => {
  apresLeQuinze();
  acheteurSkills('skill@exemple.fr', ['montres']);
  const cookie = await connecter('skill@exemple.fr');
  assert.equal((await appel('moi', { cookie })).body.skills[0].etat, 'en_preparation');
  assert.equal((await appel('skill/montres', { cookie })).status, 404);
  await deposerSkill('montres', ZIP(500));
  const r = await appel('moi', { cookie });
  assert.deepEqual(r.body.skills[0], { slug: 'montres', titre: 'Brancher les montres', date: LIVRAISON_SKILLS, etat: 'disponible', url: '/api/kit-app-sexy/skill/montres' });
  const d = await appel('skill/montres', { cookie });
  assert.equal(d.status, 200);
  assert.deepEqual(d.buf, ZIP(500));
  assert.match(d.headers.get('content-disposition'), /attachment; filename="skill-montres\.zip"/);
  assert.equal(d.headers.get('cache-control'), 'private, no-store');
  assert.equal(d.headers.get('x-content-type-options'), 'nosniff');
});

test('un skill NON acheté : 403, même zip déposé et date passée ; sans session : 401 ; slug inconnu : 404', async () => {
  apresLeQuinze();
  acheteurSkills('skill@exemple.fr', ['dicter']);
  await deposerSkill('dicter', ZIP());
  await deposerSkill('materiel', ZIP(999));
  const cookie = await connecter('skill@exemple.fr');
  assert.equal((await appel('skill/dicter', { cookie })).status, 200);
  const non = await appel('skill/materiel', { cookie });
  assert.equal(non.status, 403);
  assert.equal(non.body.error, 'pas_achete');
  assert.equal((await appel('skill/montres', { cookie })).status, 403);
  assert.equal((await appel('skill/dicter')).status, 401);
  assert.equal((await appel('skill/inconnu', { cookie })).status, 404);
  assert.equal((await appel('skill/..%2Fdicter', { cookie })).status, 404);
});

test('kit SEUL : pas de skills dans la réponse, le kit est intact, téléchargement de skill refusé', async () => {
  apresLeQuinze();
  fiche('kit@exemple.fr');
  await deposerSkill('dicter', ZIP());
  const cookie = await connecter('kit@exemple.fr');
  const r = await appel('moi', { cookie });
  assert.equal(r.status, 200);
  assert.equal(r.body.kit, true);
  assert.ok(!('skills' in r.body));
  assert.ok(Array.isArray(r.body.livraisons) && r.body.livraisons.length === 3);
  assert.equal((await appel('skill/dicter', { cookie })).status, 403);
  assert.equal((await appel('dossier', { cookie })).status, 200);
});

test('kit ET skills : voit les deux ; le code part avec l\'en-tête du kit', async () => {
  apresLeQuinze();
  const e = 'duo@exemple.fr';
  fiche(e);
  acheteurSkills(e, ['dicter', 'montres'], { kit: true });
  await deposerSkill('dicter', ZIP());
  const cookie = await connecter(e);
  assert.ok(mails.some((x) => /^Ton code Kit App Sexy : \d{6}$/.test(x.subject)));
  const r = await appel('moi', { cookie });
  assert.equal(r.body.kit, true);
  assert.equal(r.body.livraisons.length, 3);
  assert.deepEqual(r.body.skills.map((s) => [s.slug, s.etat]), [['dicter', 'disponible'], ['montres', 'en_preparation']]);
  assert.equal((await appel('skill/dicter', { cookie })).status, 200);
  assert.equal((await appel('dossier', { cookie })).status, 200);
});

// 30/11 : kit et skills se paient à part. Le kit coupé ne ferme plus des skills payés à part (test
// « kit coupé mais skills payés à part »), mais ferme ceux qui ne viennent QUE du pack (même paiement).
test('skills sans kit : email inconnu = même réponse, aucun email ; kit coupé = skills du pack fermés aussi', async () => {
  acheteurSkills('skill@exemple.fr', ['dicter']);
  const inconnu = await appel('request-code', { method: 'POST', body: { email: 'personne@exemple.fr' } });
  assert.deepEqual(inconnu.body, { sent: true });
  assert.equal(mails.length, 0);
  const e = 'coupe@exemple.fr';
  fiche(e, { coupe_at: '2026-11-02T00:00:00.000Z' });
  acheteurSkills(e, ['dicter', 'materiel', 'montres'], { achats: [{ capture_id: 'CAP-PACK', montant: '299.00', offre: 'pack', paid_at: '2026-11-30T10:00:00.000Z' }] });
  await appel('request-code', { method: 'POST', body: { email: e } });
  assert.equal(mails.length, 0);
});

test('deposerSkill : slug, zip et taille contrôlés', async () => {
  assert.deepEqual(await deposerSkill('autre', ZIP()), { erreur: 'invalid_slug' });
  assert.deepEqual(await deposerSkill('dicter', Buffer.from('pas un zip')), { erreur: 'invalid_zip' });
  assert.deepEqual(await deposerSkill('dicter', Buffer.concat([ZIP(), Buffer.alloc(5_000_000)])), { erreur: 'too_large' });
});

test('scripts/deposer-skills : dry-run par défaut (rien écrit), --go écrit, refus d\'un slug ou d\'un faux zip, env exigée', async () => {
  const { executer } = await import('../scripts/deposer-skills.mjs');
  const { writeFileSync, mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(`${tmpdir()}/dep-`);
  writeFileSync(`${dir}/ok.zip`, ZIP(50));
  writeFileSync(`${dir}/ko.zip`, 'pas un zip');
  const sortie = [];
  const out = (t) => sortie.push(t);
  const env = { BLOBS_SITE_ID: 'site', BLOBS_TOKEN: 'tok' };
  assert.equal(await executer(['dicter', `${dir}/ok.zip`], env, out), 0);
  assert.equal([...foncStore().keys()].filter((k) => k.startsWith('skills')).length, 0, 'dry-run : rien écrit');
  assert.match(sortie.join('\n'), /dry-run, rien écrit/);
  assert.equal(await executer(['dicter', `${dir}/ok.zip`, '--go'], {}, out), 2, 'sans BLOBS_* : refus');
  assert.equal(await executer(['bidule', `${dir}/ok.zip`, '--go'], env, out), 2);
  assert.equal(await executer(['dicter', `${dir}/ko.zip`, '--go'], env, out), 1);
  assert.equal([...foncStore().keys()].filter((k) => k.startsWith('skills')).length, 0);
  assert.equal(await executer(['dicter', `${dir}/ok.zip`, '--go'], env, out), 0);
  assert.ok(foncStore().has('skills/dicter') && foncStore().has('skills-meta/dicter'));
});

// ── Correctifs relecture adverse (30/11) ─────────────────────────────────────

test('alias : un acheteur du kit qui a payé ses skills avec son ALIAS les voit et les télécharge', async () => {
  fiche('paypal@exemple.fr');
  assert.equal((await admin('alias', { method: 'POST', body: { email: 'paypal@exemple.fr', autre: 'perso@exemple.fr' } })).status, 200);
  acheteurSkills('perso@exemple.fr', ['montres']);
  const cookie = await connecter('perso@exemple.fr');
  const r = await appel('moi', { cookie });
  assert.equal(r.body.kit, true);
  assert.deepEqual(r.body.skills.map((s) => s.slug), ['montres']);
  deposerSkill('montres', ZIP());
  apresLeQuinze();
  assert.equal((await appel('skill/montres', { cookie })).status, 200);
});

test('skills coupés (remboursés) : plus de code, plus de skills', async () => {
  acheteurSkills('rembourse@exemple.fr', ['dicter'], { coupe_at: '2026-12-01T10:00:00.000Z', coupe_raison: 'remboursement' });
  await appel('request-code', { method: 'POST', body: { email: 'rembourse@exemple.fr' } });
  assert.equal(mails.length, 0, 'aucun code envoyé');
});

test('kit coupé mais skills payés à part : l\'espace reste ouvert, en vue skills seuls', async () => {
  fiche('duo@exemple.fr', { coupe_at: '2026-12-01T10:00:00.000Z', coupe_raison: 'remboursement kit' });
  acheteurSkills('duo@exemple.fr', ['dicter', 'materiel']);
  const cookie = await connecter('duo@exemple.fr');
  const r = await appel('moi', { cookie });
  assert.equal(r.body.kit, false);
  assert.deepEqual(r.body.skills.map((s) => s.slug), ['dicter', 'materiel']);
  assert.equal((await appel('dossier', { cookie })).status, 403, 'rien du kit');
});

test('skill à confirmer (variante PayPal non lue) : connexion possible et message, pas un espace vide', async () => {
  acheteurSkills('confirmer@exemple.fr', [], { skill_a_confirmer: true });
  const cookie = await connecter('confirmer@exemple.fr');
  const r = await appel('moi', { cookie });
  assert.equal(r.body.skill_a_confirmer, true);
  assert.deepEqual(r.body.skills, []);
});

test('purge RGPD : la fiche Kit Fonctionnalités part avec celle du kit', async () => {
  fiche('rgpd@exemple.fr');
  acheteurSkills('rgpd@exemple.fr', ['dicter']);
  const r = await admin('acheteur?email=rgpd%40exemple.fr', { method: 'DELETE' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(foncStore().has(`acheteurs/${hashEmail('rgpd@exemple.fr')}`), false);
});
