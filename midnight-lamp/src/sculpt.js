// Digital clay: shapes are signed distance functions blended together, turned into a smooth mesh,
// then given facial "muscles" (morph targets) and real hair strands.
import * as THREE from 'three';
import { V, rng, clamp, lerp, ss, noise } from './util.js';

const { sqrt, min, max, abs, exp } = Math;
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const ball = (x, y, z, a, b, c, r) => { x -= a; y -= b; z -= c; return sqrt(x * x + y * y + z * z) - r; };
export const ell = (x, y, z, a, b, c, rx, ry, rz) => { x = (x - a) / rx; y = (y - b) / ry; z = (z - c) / rz; const k = sqrt(x * x + y * y + z * z); x /= rx; y /= ry; z /= rz; const q = sqrt(x * x + y * y + z * z); return q < 1e-9 ? -min(rx, ry, rz) : k * (k - 1) / q; };
export const cap = (x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) => { bx -= ax; by -= ay; bz -= az; x -= ax; y -= ay; z -= az; const h = clamp((x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz)); x -= bx * h; y -= by * h; z -= bz * h; return sqrt(x * x + y * y + z * z) - (ra + (rb - ra) * h); };
export const G = (x, s) => exp(-(x * x) / (s * s));
/** smooth 3D value noise, -1..1 */
const h3 = (x, y, z) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1; };
export const n3 = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = t => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k), L = (u, v, t) => u + (v - u) * t; return L(L(L(h3(i, j, k), h3(i + 1, j, k), a), L(h3(i, j + 1, k), h3(i + 1, j + 1, k), a), b), L(L(h3(i, j, k + 1), h3(i + 1, j, k + 1), a), L(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), a), b), c); };

/** signed distance -> smooth mesh (surface nets). paint(p, n, out) fills linear rgb. */
export function sculpt(f, [x0, y0, z0, x1, y1, z1], cell, paint) {
  const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1, nz = Math.ceil((z1 - z0) / cell) + 1, D = new Float32Array(nx * ny * nz), B = 6, id = (i, j, k) => (k * ny + j) * nx + i, R = B * cell * .87 * 1.7;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const d = f(x0 + (i + B / 2) * cell, y0 + (j + B / 2) * cell, z0 + (k + B / 2) * cell), near = abs(d) < R, I = min(nx, i + B), J = min(ny, j + B), K = min(nz, k + B);
    for (let c = k; c < K; c++) for (let b = j; b < J; b++) for (let a = i; a < I; a++) D[id(a, b, c)] = near ? f(x0 + a * cell, y0 + b * cell, z0 + c * cell) : d; }
  const vi = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], C = [0, 1, 2, 3, 4, 5, 6, 7], ED = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let m = 0; for (const c of C) { v[c] = D[id(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))]; if (v[c] < 0) m |= 1 << c; } if (m === 0 || m === 255) continue;
    let X = 0, Y = 0, Z = 0, n = 0; for (const [a, b] of ED) if ((m >> a & 1) !== (m >> b & 1)) { const t = v[a] / (v[a] - v[b]); X += lerp(a & 1, b & 1, t); Y += lerp(a >> 1 & 1, b >> 1 & 1, t); Z += lerp(a >> 2, b >> 2, t); n++; }
    vi[id(i, j, k)] = P.length / 3; P.push(x0 + (i + X / n) * cell, y0 + (j + Y / n) * cell, z0 + (k + Z / n) * cell); }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = D[id(i, j, k)] < 0;
    if (s !== D[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j - 1, k)], vi[id(i, j, k)], !s);
    if (s !== D[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], s);
    if (s !== D[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i - 1, j, k)], vi[id(i, j, k)], !s); }
  const n = P.length / 3, N = new Float32Array(P.length), Q = new Float32Array(P), Cc = new Float32Array(P.length), U = new Float32Array(n * 2), e = cell * .45, g = [0, 0, 0], c = [1, 1, 1];
  for (let i = 0; i < n; i++) { let x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2];
    for (let r = 0; r < 2; r++) { const d = f(x, y, z); g[0] = f(x + e, y, z) - f(x - e, y, z); g[1] = f(x, y + e, z) - f(x, y - e, z); g[2] = f(x, y, z + e) - f(x, y, z - e); const l = sqrt(g[0] ** 2 + g[1] ** 2 + g[2] ** 2) || 1; g[0] /= l; g[1] /= l; g[2] /= l; if (!r) { const s = clamp(d, -cell * .4, cell * .4) * .8; x -= g[0] * s; y -= g[1] * s; z -= g[2] * s; } }
    Q.set([x, y, z], i * 3); N.set(g, i * 3); if (paint) { paint([x, y, z], g, c); Cc.set(c, i * 3); } else Cc.fill(1, i * 3, i * 3 + 3); U[i * 2] = Math.atan2(x, z) * .5; U[i * 2 + 1] = y; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(Q, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setIndex(I); return geo;
}
/** morph targets from displacement functions fn(p, out); shading follows the new shape */
export function muscles(geo, F, names, normals = true) {
  const P = geo.attributes.position.array, n = P.length / 3, o = [0, 0, 0], nrm = A => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(A, 3)); g.setIndex(geo.index); g.computeVertexNormals(); return g.attributes.normal.array; }, N0 = normals ? nrm(P) : null;
  geo.morphTargetsRelative = true; geo.morphAttributes.position = []; if (normals) geo.morphAttributes.normal = [];
  for (const k of names) { const D = new Float32Array(P.length); for (let i = 0; i < n; i++) { o[0] = o[1] = o[2] = 0; F[k]([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], o); D.set(o, i * 3); } geo.morphAttributes.position.push(new THREE.BufferAttribute(D, 3)); if (normals) { const A = P.map((v, i) => v + D[i]), N = nrm(A); geo.morphAttributes.normal.push(new THREE.BufferAttribute(N.map((v, i) => v - N0[i]), 3)); } }
  return geo;
}
/** strands: each root grows step by step, sliding over the surface instead of through it */
export function strands(geo, f, { n, seed = 1, len, dir, color, width = .006, seg = 3, off = .004, stiff = .6, keep, wave = 0, tip = 1.5 }) {
  const P = geo.attributes.position.array, Nn = geo.attributes.normal.array, I = geo.index.array, r = rng(seed), T = I.length / 3, cum = new Float32Array(T); let A = 0; const a = V(), b = V(), c = V(), p = V(), q = V(), nn = V(), d = V(), side = V(), g = V(), gr = V();
  for (let t = 0; t < T; t++) { a.fromArray(P, I[t * 3] * 3); b.fromArray(P, I[t * 3 + 1] * 3).sub(a); c.fromArray(P, I[t * 3 + 2] * 3).sub(a); A += b.cross(c).length(); cum[t] = A; }
  const pos = [], nor = [], col = [], idx = [], e = .004, cc = [0, 0, 0]; let made = 0;
  for (let i = 0; i < n; i++) { const w = r() * A; let lo = 0, hi = T - 1; while (lo < hi) { const m = lo + hi >> 1; cum[m] < w ? lo = m + 1 : hi = m; } let u = r(), v = r(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const k = 1 - u - v, A0 = I[lo * 3] * 3, B0 = I[lo * 3 + 1] * 3, C0 = I[lo * 3 + 2] * 3;
    for (const [o, S] of [[p, P], [nn, Nn]]) o.set(S[A0] * k + S[B0] * u + S[C0] * v, S[A0 + 1] * k + S[B0 + 1] * u + S[C0 + 1] * v, S[A0 + 2] * k + S[B0 + 2] * u + S[C0 + 2] * v); nn.normalize(); if (keep && !keep(p, nn, r)) continue;
    const L = len(p, nn, r); if (L <= .002) continue; const st = L / seg, j0 = pos.length / 3, ph = r() * 6.28, lift = off * (.4 + r() * 1.6), jit = V(r() - .5, r() - .5, r() - .5); d.copy(nn); color(p, nn, r, cc); const w0 = width * (.7 + r() * .6), sh = .75 + r() * .5; q.copy(p).addScaledVector(nn, -.004); side.set(jit.z, jit.x * .3, jit.y).cross(nn).normalize(); if (side.lengthSq() < .1) side.set(1, 0, 0);
    for (let s = 0; s <= seg; s++) { const t = s / seg, wd = w0 * (1 - t * t * .85), kk = sh * lerp(.45, tip, t);
      if (s < seg) { pos.push(q.x - side.x * wd / 2, q.y - side.y * wd / 2, q.z - side.z * wd / 2, q.x + side.x * wd / 2, q.y + side.y * wd / 2, q.z + side.z * wd / 2); for (const m of [-.35, .35]) nor.push(nn.x + side.x * m, nn.y + side.y * m, nn.z + side.z * m); for (let z = 0; z < 2; z++) col.push(cc[0] * kk, cc[1] * kk, cc[2] * kk); const o = j0 + s * 2; s < seg - 1 ? idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) : idx.push(o, o + 1, o + 2); } else { pos.push(q.x, q.y, q.z); nor.push(nn.x, nn.y, nn.z); col.push(cc[0] * kk, cc[1] * kk, cc[2] * kk); break; }
      dir(q, nn, gr, t); g.copy(gr).addScaledVector(jit, .35).normalize(); d.lerp(g, 1 - stiff).normalize(); q.addScaledVector(d, st); if (wave) q.addScaledVector(side, Math.sin(t * 9 + ph) * wave * st);
      if (f) { const D = f(q.x, q.y, q.z); if (D < lift * 3) { const gx = f(q.x + e, q.y, q.z) - D, gy = f(q.x, q.y + e, q.z) - D, gz = f(q.x, q.y, q.z + e) - D, l = sqrt(gx * gx + gy * gy + gz * gz) || 1; nn.set(gx / l, gy / l, gz / l); if (D < lift) q.addScaledVector(nn, lift - D); } } }
    made++; }
  const G2 = new THREE.BufferGeometry(); G2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G2.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G2.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); G2.setIndex(idx); G2.userData.count = made; return G2;
}
/** hand built from a bone chain per finger; palm faces -Z, fingers run down -Y, thumb on -X */
export function handSDF({ curl = [.35, .5, .4], thumb = [.5, .3, .25], splay = .05, k = 1, fat = 1, long = 1 }) {
  const C = [], F = [[-.062, .16, 1], [-.02, .176, 1.05], [.022, .165, 1], [.06, .132, .88]];
  F.forEach(([x, L, t], i) => { let y = -.175 + abs(i - 1.3) * .008, z = 0, a = 0, X = x; const sx = (i - 1.5) * splay; [.46, .31, .25].forEach((s, j) => { a += curl[j] * (1 + i * .06); const l = L * s * long, y2 = y - Math.cos(a) * l, z2 = z - Math.sin(a) * l, r = (.0225 - j * .0022) * t * fat; C.push([X, y, z, X + sx * l, y2, z2, r, r * .93, i, j]); X += sx * l; y = y2; z = z2; }); });
  let p = V(-.055, -.045, -.012), a = V(-thumb[0], -.75, -thumb[1]).normalize(); [.075, .062, .05].forEach((l, j) => { const q = p.clone().addScaledVector(a, l * long), r = (.029 - j * .003) * fat; C.push([p.x, p.y, p.z, q.x, q.y, q.z, r, r * .92, 4, j]); p = q; a = V(a.x * (1 - thumb[2]), a.y - thumb[2] * .4 * (thumb[3] ? -1 : 1), a.z - thumb[2] * .3).normalize(); if (thumb[3]) a = V(-1, .12, .08).normalize(); });
  const f = (x, y, z) => { x /= k; y /= k; z /= k; let d = ell(x, y, z, 0, -.105, 0, .098, .1, .038 * fat); d = smin(d, cap(x, y, z, 0, .06, 0, 0, -.03, 0, .046 * fat, .055 * fat), .05); d = smin(d, ell(x, y, z, -.055, -.085, -.018, .04, .062, .034 * fat), .03); let q = 9; for (let i = 0; i < 5; i++) { let h = 9; for (let j = 0; j < 3; j++) { const c = C[i * 3 + j]; h = smin(h, cap(x, y, z, c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7]), .012); } q = smin(q, h, .006); } d = smin(d, q, .022); return d * k; };
  f.tips = C.filter(c => c[9] === 2); f.k = k; return f;
}
export const nailAt = (f, p, n) => { for (const c of f.tips) { const k = f.k, t = c, dx = t[3] - t[0], dy = t[4] - t[1], dz = t[5] - t[2], l = sqrt(dx * dx + dy * dy + dz * dz), x = p[0] / k - t[0], y = p[1] / k - t[1], z = p[2] / k - t[2], h = (x * dx + y * dy + z * dz) / l / l; if (h < .35 || h > 1.6) continue; const rx = x - dx * h, ry = y - dy * h, rz = z - dz * h; if (sqrt(rx * rx + ry * ry + rz * rz) > t[6] * 1.5) continue; const by = dz / l, bz = -dy / l; if (abs(n[0]) < .62 && n[1] * by * -1 + n[2] * bz > .55) return ss(.35, .5, h); } return 0; };
/** eyeball picture: iris at +Z */
export function eyeTex(ctex, { iris, ring, white, size = 62, veins = .25 }) { return ctex(1024, 512, (g, w, h) => { g.fillStyle = white; g.fillRect(0, 0, w, h); const r = rng(5), cx = w * .25, cy = h / 2, T = Math.PI * 2; g.strokeStyle = `rgba(170,60,50,${veins})`;
  for (let i = 0; i < 60; i++) { const a = r() * T; g.lineWidth = .5 + r() * 1.3; g.beginPath(); g.moveTo(cx + Math.cos(a) * 190, cy + Math.sin(a) * 190); g.quadraticCurveTo(cx + Math.cos(a + .2) * 140, cy + Math.sin(a + .2) * 140, cx + Math.cos(a + r() * .3) * size * 1.35, cy + Math.sin(a + r() * .3) * size * 1.35); g.stroke(); }
  const d = g.createRadialGradient(cx, cy, 0, cx, cy, size * 1.08); d.addColorStop(0, iris); d.addColorStop(.8, iris); d.addColorStop(.92, ring); d.addColorStop(1, ring + '00'); g.fillStyle = d; g.beginPath(); g.arc(cx, cy, size * 1.08, 0, T); g.fill();
  for (let i = 0; i < 260; i++) { const a = r() * T, q = r(); g.strokeStyle = q > .55 ? `rgba(255,225,170,${.1 + r() * .25})` : `rgba(15,8,3,${.12 + r() * .25})`; g.lineWidth = .7 + r() * 1.2; g.beginPath(); g.moveTo(cx + Math.cos(a) * size * .42, cy + Math.sin(a) * size * .42); g.lineTo(cx + Math.cos(a + .05) * size * (.6 + r() * .32), cy + Math.sin(a + .05) * size * (.6 + r() * .32)); g.stroke(); }
  g.fillStyle = '#040303'; g.beginPath(); g.arc(cx, cy, size * .42, 0, T); g.fill(); const s = g.createLinearGradient(0, cy - 190, 0, cy); s.addColorStop(0, 'rgba(30,12,8,.55)'); s.addColorStop(1, 'rgba(30,12,8,0)'); g.fillStyle = s; g.fillRect(0, 0, w, cy); }); }
