// La page de vente embarque les liens plein prix en dur (bascule côté navigateur) : ils doivent
// rester ceux des constantes du serveur, et le texte statique doit rester l'état « lancement ».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LIENS_PLEIN_PRIX } from '../netlify/lib/kit-fonctionnalites.js';

const page = readFileSync(new URL('../kit-fonctionnalites/index.html', import.meta.url), 'utf8');

test('page Kit Fonctionnalités : les liens plein prix de la page sont ceux de LIENS_PLEIN_PRIX', () => {
  const dansPage = new Set([...page.matchAll(/data-plein-href="([^"]+)"/g)].map((m) => m[1]));
  assert.deepEqual([...dansPage].sort(), ['3skills', '1skill', 'pack'].map((k) => LIENS_PLEIN_PRIX[k]).sort());
  for (const l of Object.values(LIENS_PLEIN_PRIX)) assert.match(l, /^https:\/\/www\.paypal\.com\/ncp\/payment\/[A-Z0-9]+$/);
});

test('page Kit Fonctionnalités : texte statique = lancement (liens de lancement), CGV liées, script de bascule chargé', () => {
  assert.match(page, /href="https:\/\/www\.paypal\.com\/ncp\/payment\/7MLME32EW6DZN" data-paypal="150"/);
  assert.match(page, /10 places au prix de lancement/);
  assert.match(page, /En payant, tu acceptes les <a href="\/cgv-kit-fonctionnalites\.html">CGV<\/a>/);
  assert.match(page, /<script src="\/kit-fonctionnalites\/places\.js" defer>/);
});

test('CGV Kit Fonctionnalités : brouillon marqué, mentions du vendeur du kit, 15/12, grille TTC complète', () => {
  const cgv = readFileSync(new URL('../cgv-kit-fonctionnalites.html', import.meta.url), 'utf8');
  const kit = readFileSync(new URL('../cgv-kit-app-sexy.html', import.meta.url), 'utf8');
  assert.match(cgv, /^<!-- BROUILLON — à relire par Damien/);
  const vendeur = /Damien Ospital, entrepreneur individuel[^<]*/.exec(kit)[0];
  assert.ok(cgv.includes(vendeur), 'mêmes mentions légales du vendeur que la CGV du kit');
  assert.match(cgv, /15 décembre 2026/);
  assert.match(cgv, /remboursé intégralement/);
  assert.match(cgv, /14 jours/);
  for (const prix of ['150 €', '97 €', '250 €', '200 €', '299 €', '300 €', '400 €', '500 €', '599 €']) assert.ok(cgv.includes(prix), prix);
});
