import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
/** playback speed relative to the recording; physics always runs in playback time */
export const SPEED = 1;

export function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** smooth 1D noise in -1..1 */
export function noise(t, seed = 0) {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return lerp(hash(i + seed * 57.3), hash(i + 1 + seed * 57.3), u) * 2 - 1;
}

export function ctex(w, h, draw, { repeat, srgb = true, wrap = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(...repeat);
  t.anisotropy = 8; return t;
}
/** speckle/streak canvas used for bump and roughness */
export function grain(kind, seed = 3, size = 256) {
  return ctex(size, size, (g, w, h) => {
    const r = rng(seed); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
    if (kind === 'fabric') {
      for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
        const v = ((x + y) / 4) % 2 ? 150 : 100; g.fillStyle = `rgb(${v + r() * 30},${v},${v})`; g.fillRect(x, y, 3, 3);
      }
    } else if (kind === 'fur') {
      for (let i = 0; i < 5200; i++) {
        const v = 40 + r() * 190; g.strokeStyle = `rgba(${v},${v},${v},.55)`; g.lineWidth = .8 + r() * 1.6;
        const x = r() * w, y = r() * h, l = 10 + r() * 26; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + r() * 6 - 3, y + l / 2, x + r() * 8 - 4, y + l); g.stroke();
      }
    } else if (kind === 'metal') {
      for (let i = 0; i < 260; i++) { const v = 60 + r() * 140; g.fillStyle = `rgba(${v},${v},${v},.10)`; g.beginPath(); g.ellipse(r() * w, r() * h, 6 + r() * 46, 4 + r() * 24, r() * 3, 0, TAU); g.fill(); }
      for (let i = 0; i < 90; i++) { const v = r() > .5 ? 210 : 50; g.strokeStyle = `rgba(${v},${v},${v},.28)`; g.lineWidth = .5 + r(); const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + r() * 60 - 30, y + r() * 24 - 12); g.stroke(); }
    } else {
      for (let i = 0; i < 2600; i++) { const v = 60 + r() * 150; g.fillStyle = `rgba(${v},${v},${v},.25)`; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 5, 0, TAU); g.fill(); }
    }
  }, { srgb: false });
}
const G = {}; export const gr = k => G[k] ??= grain(k);

export const M = {
  std: (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .7, ...o }),
  cloth: (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .95, sheen: .5, sheenRoughness: .6, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), .3), bumpMap: rep(gr('fabric'), 3), bumpScale: .9, side: 2, ...o }),
  fur: (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 1, bumpMap: rep(gr('fur'), 1.5), bumpScale: 5, ...o }),
  metal: (color = '#c3c6cc', o = {}) => new THREE.MeshStandardMaterial({ color, metalness: .88, roughness: .55, roughnessMap: gr('metal'), bumpMap: gr('metal'), bumpScale: .5, ...o }),
  skin: (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .52, clearcoat: .12, clearcoatRoughness: .5, ...o }),
  leather: (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .62, bumpMap: rep(gr('spots'), 2), bumpScale: 2, ...o }),
};
export function rep(t, n, m = n) { const c = t.clone(); c.repeat.set(n, m); c.needsUpdate = true; return c; }

export function mesh(geo, mat, p, r, parent) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true;
  if (p) m.position.set(...p); if (r) m.rotation.set(...r); parent?.add(m); return m;
}
export const rbox = (w, h, d, r = .04, s = 3) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const sph = (r, a = 24, b = 16) => new THREE.SphereGeometry(r, a, b);
export const cyl = (a, b, h, s = 24, open = false) => new THREE.CylinderGeometry(a, b, h, s, 1, open);
export const group = (p, parent) => { const g = new THREE.Group(); if (p) g.position.set(...p); parent?.add(g); return g; };
export function inst(geo, mat, items, parent, shadow = true) {
  const m = new THREE.InstancedMesh(geo, mat, items.length), o = new THREE.Object3D(), c = new THREE.Color();
  items.forEach((it, i) => {
    o.position.set(...it.p); o.rotation.set(...(it.r || [0, 0, 0])); const s = it.s ?? 1; Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s);
    o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (it.c) m.setColorAt(i, c.set(it.c));
  });
  m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; parent?.add(m); return m;
}
/** triangle soup from a list of 9-number triangles, flat shaded */
export function tris(list) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(2), 3)); g.computeVertexNormals(); return g;
}
/** curved banana: swept circle with tapered ends */
export function bananaGeo(len = .5, r = .062, bend = 1.35, a = 28, b = 14, u0 = 0, u1 = 1) {
  const pos = [], uv = [], idx = [], R = len / bend;
  for (let i = 0; i <= a; i++) {
    const u = lerp(u0, u1, i / a), th = (u - .5) * bend; const k = r * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1), 3.2)), .5) + (u > .93 ? .012 : .008);
    const cx = R * Math.sin(th), cy = R * (1 - Math.cos(th));
    for (let j = 0; j <= b; j++) {
      const f = j / b * TAU, q = 1 + .05 * Math.cos(f * 5); const x = Math.cos(f) * k * q, z = Math.sin(f) * k * q;
      pos.push(cx - x * Math.sin(th), cy + x * Math.cos(th), z); uv.push(u, j / b);
    }
  }
  for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const p = i * (b + 1) + j, q = p + b + 1; idx.push(p, p + 1, q, q, p + 1, q + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const bananaMat = () => new THREE.MeshStandardMaterial({ side: 2, roughness: .55, map: ctex(256, 64, (g, w, h) => {
  const l = g.createLinearGradient(0, 0, w, 0); l.addColorStop(0, '#4a3216'); l.addColorStop(.05, '#c9a227'); l.addColorStop(.15, '#f6cf33'); l.addColorStop(.85, '#f8d53c'); l.addColorStop(.93, '#b9b23a'); l.addColorStop(1, '#5b4a1c');
  g.fillStyle = l; g.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 50; i++) { g.fillStyle = `rgba(90,60,20,${.1 + r() * .25})`; g.fillRect(r() * w, r() * h, 1 + r() * 6, 1 + r() * 1.5); }
}) });
