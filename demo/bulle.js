// La bulle du cerveau, reprise de l'écran de séance : l'orbe se pose sur ce qu'on montre, des points pixel en sortent, puis la bulle s'ouvre.
const TONS = { c: '#6E55F2', m: '#5640D6', n: '#3D2AAE', e: '#A898FF', k: '#261A6E', w: '#F7F2FF', h: '#FFFFFF', d: '#7A63F0', l: '#CBB9FF', p: '#C4B5FF', q: '#7FA8FF' };
const PX = ['...........q..................', '..............................', '...........q......p...........', '...........p......q...........', '.........................q....', '.....p..................q.....', '......q....eeeeeeee....p......', '.........eemmmmmmmmnn.........', '........eemmccmmmmmmnn........', '.......eemccccccmmmmnnn.......', '.......emccwwwwcwwwwmnn.......', 'q.qp..emmwwwwwwcwwwwwwnk..qp..', '......emwwwddwhcwwddwwwk......', '......emwwdwwwdcdwwwdwwk......', '......emwdwwdwwcwwdwwdwk......', '......emwwwdwwdcdwwdwwwk......', '......emwddwwdwcwdwwddwk......', '......emlwwwdwlmlwdwwwlk......', '..pq..emmlwwwllmllwwwlnk..pq.q', '.......nmmllllmmmllllnk.......', '.......nnnmmllmmnllnnkk.......', '........nnnnnnnnnnnnkk........', '.........nnnnnnnnnnkk.........', '......p....kkkkkkkk....q......', '.....q..................p.....', '....q.........................', '...........q......p...........', '...........p......q...........', '..............................', '..................q...........'];
const N = 16;
export function creerBulle(scene, liste) {
  const el = document.createElement('div'); el.id = 'pin'; el.dataset.etat = 'cachee';
  let c = '', r = ''; PX.forEach((l, y) => [...l].forEach((k, x) => { if (TONS[k]) { const s = `<rect x="${x}" y="${y}" width="1.03" height="1.03" fill="${TONS[k]}"/>`; if ('pq'.includes(k)) r += s; else c += s; } }));
  el.innerHTML = `<div class="viseur"><i></i><i></i><i></i><i></i></div><div class="pts">${'<i></i>'.repeat(N)}</div><svg class="orbe" viewBox="0 0 30 30" shape-rendering="crispEdges" aria-hidden="true"><g class="rayons">${r}</g><g>${c}</g></svg><div id="bulle" aria-live="polite"><b id="cap"></b><span id="sub"></span></div>`;
  scene.append(el);
  const [vis, pts, orbe, bulle] = el.children, P = [...pts.children]; let but = null, w = 0, h = 0, cote = '', min = 0;
  const pose = (e, x, y) => { e.style.left = `${x.toFixed(1)}px`; e.style.top = `${y.toFixed(1)}px`; };
  const cacher = () => { clearTimeout(min); if (el.dataset.etat === 'cachee') return; el.dataset.etat = 'rentre'; min = setTimeout(() => { el.dataset.etat = 'cachee'; but = null; }, 320); };
  let der = null, rt = 0; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (der && el.dataset.etat === 'sort') montrer(...der); }, 180); });
  const montrer = (p, proj, zones) => { der = [p, proj, zones];
    clearTimeout(min); el.dataset.etat = 'cachee'; but = p.pt; el.classList.toggle('nu', !!p.nu); el.querySelector('#cap').textContent = p.cap; el.querySelector('#sub').textContent = p.sub || '';
    const S = scene.getBoundingClientRect(), T = proj({ x: -14, y: -60, w: 418, h: 870 }), L = liste.getBoundingClientRect();
    const place = T.x - Math.max(Math.min(L.right - S.left, 440), document.querySelector('#demo h2').getBoundingClientRect().right - S.left) - 8, large = S.width >= 900 && place > 270; bulle.style.width = `${large ? Math.min(310, place - 46) : Math.min(300, S.width - 40)}px`;
    w = bulle.offsetWidth; h = bulle.offsetHeight; const r = proj(but);
    if (large) cote = 'g'; else {
      const g = zones[0] && proj(zones[0]), haut = r.y - 67 - h, bas = r.y + r.h + 67, libre = (y) => y > (S.width < 900 ? 104 : 74) && y + h < T.y + T.h + 8 && !(g && y < g.y + g.h && y + h > g.y);
      cote = p.cote && libre(p.cote === 'h' ? haut : bas) ? p.cote : libre(haut) ? 'h' : libre(bas) ? 'b' : r.y > S.height / 2 ? 'h' : 'b';
    }
    suivre(proj, 0); void el.offsetWidth; el.dataset.etat = 'sort';
  };
  function suivre(proj, z) {
    if (!but) return; const S = scene.clientWidth, H = scene.clientHeight, r = proj(but, z), m = 5, x = r.x - m, y = r.y - m, W = r.w + 2 * m, HH = r.h + 2 * m;
    vis.style.width = `${W.toFixed(1)}px`; vis.style.height = `${HH.toFixed(1)}px`; pose(vis, x, y);
    let a, b, bx, by; const cy = y + HH / 2, cx = x + Math.min(W / 2, 70);
    if (cote === 'g') { const T = proj({ x: -14, y: -60, w: 418, h: 870 }); bx = T.x - 46 - w; by = Math.max(84, Math.min(H - h - 44, cy - h / 2)); a = [x - 15, cy]; b = [bx + w, Math.max(by + 22, Math.min(by + h - 22, cy))]; bulle.style.transformOrigin = `100% ${(((b[1] - by) / h) * 100).toFixed(0)}%`; }
    else { bx = Math.max(12, Math.min(S - w - 12, r.x + r.w / 2 - w / 2)); by = cote === 'h' ? Math.max(96, y - 62 - h) : y + HH + 62; a = [cx, cote === 'h' ? y - 15 : y + HH + 15]; b = [Math.max(bx + 24, Math.min(bx + w - 24, cx)), cote === 'h' ? by + h : by]; bulle.style.transformOrigin = `${(((b[0] - bx) / w) * 100).toFixed(0)}% ${cote === 'h' ? 100 : 0}%`; }
    pose(orbe, a[0] - 22, a[1] - 22); bulle.style.left = `${bx.toFixed(1)}px`; bulle.style.top = `${by.toFixed(1)}px`;
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), u = d - 24, n = Math.max(2, Math.min(N, Math.round(u / 13)));
    P.forEach((e, i) => { const on = i < n; e.style.display = on ? 'block' : 'none'; if (!on) return; const q = (i + 0.5) / n, t = (18 + u * q) / d, s = Math.round(3 + 4 * q); e.style.width = e.style.height = `${s}px`; e.style.left = `${(a[0] + dx * t - s / 2).toFixed(1)}px`; e.style.top = `${(a[1] + dy * t - s / 2).toFixed(1)}px`; e.style.setProperty('--i', (q * 0.3).toFixed(2) + 's'); });
  }
  return { montrer, cacher, suivre, get visible() { return el.dataset.etat === 'sort'; } };
}
