// /jeu — démarrage de l'objet héros de la direction choisie (?dir=a|b|c). Sans WebGL, la page reste entière.
const dir = document.documentElement.dataset.dir;
function webglOk() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }
if (webglOk() && /^[abcd]$/.test(dir || '')) {
  let c = document.querySelector('.objet canvas.objet3d');
  if (dir === 'b' || dir === 'd') { c = document.createElement('canvas'); c.className = 'scene-voyage'; c.setAttribute('aria-hidden', 'true'); document.body.appendChild(c); }
  import(`./dir-${dir}.js`).then((m) => m.default(c)).then(() => document.documentElement.classList.add('gl-ok')).catch((e) => console.warn('3D indisponible', e));
}
