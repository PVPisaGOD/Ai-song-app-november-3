import * as THREE from 'three';
import { V, M, mesh, rbox, box, sph, cyl, group, inst, tris, rng, clamp, lerp, ctex, grain, gr, rep, TAU, bananaGeo, bananaMat, noise } from './util.js';
import { Rope, Cloth, Spring3, DT } from './physics.js';

const _a = V(), _b = V(), _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V();
/** point an object's -Y axis along `dir`, keeping +Z near `hint` */
function aim(o, dir, hint) { _y.copy(dir).normalize().negate(); _z.copy(hint).addScaledVector(_y, -hint.dot(_y)).normalize(); _x.crossVectors(_y, _z); _m.makeBasis(_x, _y, _z); o.quaternion.setFromRotationMatrix(_m); }
/** analytic two-bone IK */
function ik(arm, target) {
  const { S, a, b, pole, up, fore } = arm; const d0 = _a.subVectors(target, S).length(), d = clamp(d0, Math.abs(a - b) + .02, a + b - .005); const dir = _a.divideScalar(d0 || 1).clone();
  const c = (a * a + d * d - b * b) / (2 * a * d), s = Math.sqrt(Math.max(0, 1 - c * c)); const perp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const E = S.clone().addScaledVector(dir, a * c).addScaledVector(perp, a * s), H = S.clone().addScaledVector(dir, d);
  up.position.copy(S); aim(up, _b.subVectors(E, S), arm.hint); fore.position.copy(E); aim(fore, _b.subVectors(H, E), arm.hint);
}
export class Rig {
  constructor() { this.root = new THREE.Group(); this.world = new THREE.Group(); this.body = group(null, this.root); this.sp = {}; this.ropes = []; this.t = 0; }
  addTo(s) { s.add(this.root, this.world); return this; }
  /** advance the inertial followers and secondary physics by dt (final-time seconds) */
  step(st, dt) {
    const f = this.spec, L = V(...(st.L ?? f.L)), R = V(...(st.R ?? f.R)), h = V(...(st.head ?? [0, 0, 0])), ln = V(...(st.lean ?? [0, 0, 0]));
    const k = (n, F, z) => this.sp[n] ??= new Spring3(F, z); const fr = st.snap ?? 1;
    this.hL = k('L', 2.6 * fr, .58).step(L, dt); this.hR = k('R', 2.6 * fr, .58).step(R, dt); this.hd = k('h', 2.4 * fr, .6).step(h, dt); this.ln = k('n', 2 * fr, .7).step(ln, dt);
    this.t += dt; const br = Math.sin(this.t * 1.9) * .006; this.body.rotation.set(this.ln.x, this.ln.y, this.ln.z); _a.set(0, f.pv ?? .55, 0); this.body.position.copy(_a).sub(_b.copy(_a).applyEuler(this.body.rotation)); this.body.position.y += br + (st.bob ?? 0);
    this.head.rotation.set(this.hd.x, this.hd.y, this.hd.z); ik(this.aL, this.hL); ik(this.aR, this.hR); this.root.updateMatrixWorld(true); this.phys?.(dt, st);
  }
}

/* ---------------------------------------------------------------- decal faces */
const FACE = {
  vendor: { eye: [.2, .03, .1, .118], iris: '#2f8f4e', skin: '#8f5f45', lid: '#8c4d2e', brow: '#3b1c12', bw: .17, by: .19, mouth: [0, -.235, .16], lip: '#5c2418' },
  thanos: { eye: [.2, .09, .088, .06], iris: '#4f8fc0', skin: '#94538f', lid: '#6d3b6c', brow: '#3a1547', bw: .25, by: .17, mouth: [0, -.14, .15], lip: '#2e0f38', white: '#e8d3cf' },
  bruno: { eye: [.155, .1, .094, .112], iris: '#7a4322', skin: '#b9937a', lid: '#a87858', brow: '#22202f', bw: .15, by: .255, mouth: [0, -.25, .15], lip: '#4a2418' },
};
class Face {
  constructor(kind, w, h, z, parent) {
    this.k = FACE[kind]; this.kind = kind; this.c = document.createElement('canvas'); this.c.width = this.c.height = 768; this.g = this.c.getContext('2d'); this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 8;
    this.m = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshPhysicalMaterial({ map: this.t, transparent: true, roughness: .35, clearcoat: .3, polygonOffset: true, polygonOffsetFactor: -2 }), [0, 0, z], null, parent); this.m.castShadow = false; this.m.renderOrder = 2;
  }
  draw({ open = 0, wide = .5, smile = .5, lid = 1, gaze = [0, 0], browL = 0, browR = 0, browY = 0, smirk = 0 }) {
    const { g, k } = this, W = 768; g.clearRect(0, 0, W, W); const X = x => (x + .5) * W, Y = y => (.5 - y) * W, s = v => v * W; g.lineCap = g.lineJoin = 'round';
    for (const d of [-1, 1]) {
      const [ex, ey, rx, ry] = k.eye, cx = X(d * ex), cy = Y(ey); g.save(); g.beginPath(); g.ellipse(cx, cy, s(rx), s(ry), 0, 0, TAU); g.fillStyle = k.white ?? '#f7f3ee'; g.fill(); g.clip();
      const ix = cx + s(gaze[0] * rx * .55), iy = cy - s(gaze[1] * ry * .5), ir = s(Math.min(rx, ry) * .68); const gd = g.createRadialGradient(ix, iy + ir * .3, ir * .1, ix, iy, ir); gd.addColorStop(0, k.iris); gd.addColorStop(.8, k.iris); gd.addColorStop(1, '#1a2018'); g.fillStyle = gd; g.beginPath(); g.arc(ix, iy, ir, 0, TAU); g.fill(); g.fillStyle = '#08090a'; g.beginPath(); g.arc(ix, iy, ir * .52, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ix - ir * .3, iy - ir * .38, ir * .24, 0, TAU); g.arc(ix + ir * .34, iy + ir * .3, ir * .1, 0, TAU); g.fill();
      const ly = cy - s(ry) + s(ry * 2) * (1 - lid) * 1.02; g.fillStyle = k.lid; g.beginPath(); g.moveTo(cx - s(rx) * 1.2, cy - s(ry) * 1.3); g.lineTo(cx + s(rx) * 1.2, cy - s(ry) * 1.3); g.lineTo(cx + s(rx) * 1.2, ly); g.quadraticCurveTo(cx, ly + s(ry) * .3 * (lid < .15 ? 1 : -.4), cx - s(rx) * 1.2, ly); g.fill(); g.strokeStyle = '#1b0f0b'; g.lineWidth = s(.012); g.beginPath(); g.moveTo(cx - s(rx) * 1.1, ly); g.quadraticCurveTo(cx, ly + s(ry) * .3 * (lid < .15 ? 1 : -.4), cx + s(rx) * 1.1, ly); g.stroke(); g.restore();
      g.strokeStyle = '#1b0f0baa'; g.lineWidth = s(.007); g.beginPath(); g.ellipse(cx, cy, s(rx), s(ry), 0, 0, TAU); g.stroke();
      const b = d < 0 ? browL : browR, by = Y(k.by + browY); g.fillStyle = k.brow; g.save(); g.translate(cx, by); g.rotate(d * b * .5); g.beginPath(); g.moveTo(-s(k.bw / 2), s(.012)); g.quadraticCurveTo(0, -s(k.bw * .33), s(k.bw / 2), s(.008)); g.quadraticCurveTo(0, -s(.005), -s(k.bw / 2), s(.012)); g.fill(); g.restore();
    }
    const [mx, my, mw] = k.mouth, w = s(mw * lerp(.62, 1.1, wide) * (1 - open * .18)), h = s(.012 + open * .15), cy = Y(my), cx = X(mx), sm = s(.07) * (smile * 2 - 1);
    const lx = cx - w, rx = cx + w, lyy = cy - sm * (1 - smirk * .8), ryy = cy - sm * (1 + smirk * .7);
    g.beginPath(); g.moveTo(lx, lyy); g.quadraticCurveTo(cx, cy + sm * .6 - h * .35, rx, ryy); if (open > .06) { g.bezierCurveTo(rx - w * .2, cy + h * 1.7 + sm * .5, lx + w * .2, cy + h * 1.7 + sm * .5, lx, lyy); g.save(); g.fillStyle = '#34100f'; g.fill(); g.clip(); g.fillStyle = '#f6f1e8'; g.beginPath(); g.moveTo(lx, lyy - 4); g.quadraticCurveTo(cx, cy + sm * .6 - h * .35 - 4, rx, ryy - 4); g.lineTo(rx, ryy + h * .1); g.quadraticCurveTo(cx, cy + sm * .6 + h * .22, lx, lyy + h * .1); g.fill(); g.fillStyle = '#c2545a'; g.beginPath(); g.ellipse(cx, cy + h * 1.35 + sm * .4, w * .6, h * .5, 0, 0, TAU); g.fill(); g.restore(); }
    const o = new Path2D(); o.moveTo(lx, lyy); o.quadraticCurveTo(cx, cy + sm * .6 - h * .35, rx, ryy); if (open > .06) o.bezierCurveTo(rx - w * .2, cy + h * 1.7 + sm * .5, lx + w * .2, cy + h * 1.7 + sm * .5, lx, lyy); g.strokeStyle = k.lip; g.lineWidth = s(.013); g.stroke(o); this.t.needsUpdate = true;
  }
}
function fist(parent, mat, s, big = 1) { const g = group([0, 0, 0], parent); mesh(rbox(.2 * big, .19 * big, .19 * big, .05 * big), mat, [0, -.08 * big, 0], null, g); for (let i = 0; i < 4; i++) mesh(rbox(.047 * big, .13 * big, .08 * big, .02 * big), mat, [(i - 1.5) * .049 * big, -.115 * big, .085 * big], [.25, 0, 0], g); g.thumb = mesh(rbox(.055 * big, .15 * big, .06 * big, .024 * big), mat, [-s * .11 * big, -.05 * big, .07 * big], [.4, 0, -s * .5], g); return g; }

/* ---------------------------------------------------------------- VENDOR */
const stripes = () => ctex(256, 256, (g, w, h) => { g.fillStyle = '#f3efe6'; g.fillRect(0, 0, w, h); g.fillStyle = '#7fcfb4'; for (let i = 0; i < 6; i++) g.fillRect(i * w / 6, 0, w / 12, h); });
export class Vendor extends Rig {
  constructor() {
    super(); this.spec = { hip: 0, L: [.5, .92, .5], R: [-.42, .95, .52] }; const B = this.body, skin = M.skin('#8f5f45'), st = M.std('#fff', { map: stripes(), roughness: .85, bumpMap: rep(gr('fabric'), 2), bumpScale: .5 }), pink = M.cloth('#d65b86'), dpink = M.cloth('#a93358'), hairM = M.skin('#54281a', { roughness: .38 });
    mesh(rbox(.92, .86, .52, .13, 5), st, [0, 1.12, 0], null, B); mesh(rbox(.44, .5, .03, .03), pink, [0, .92, .262], null, B); mesh(rbox(.46, .035, .035, .01), dpink, [0, 1.17, .264], null, B); for (const s of [-1, 1]) { mesh(rbox(.06, .42, .03, .012), dpink, [s * .2, 1.36, .255], [-.12, 0, s * .16], B); mesh(rbox(.17, .03, .2, .012), M.cloth('#f3efe6'), [s * .13, 1.55, .15], [.5, s * .3, s * -.45], B); }
    // cone badge
    const cone = mesh(new THREE.PlaneGeometry(.26, .26), new THREE.MeshStandardMaterial({ transparent: true, map: ctex(256, 256, (g, w) => { g.fillStyle = '#f7dfe4'; g.beginPath(); g.ellipse(128, 128, 82, 104, 0, 0, TAU); g.fill(); g.fillStyle = '#c98a4a'; g.beginPath(); g.moveTo(94, 128); g.lineTo(162, 128); g.lineTo(128, 206); g.fill(); g.fillStyle = '#fff4ea'; g.beginPath(); g.arc(128, 108, 40, 0, TAU); g.fill(); g.fillStyle = '#c8203a'; g.beginPath(); g.arc(128, 62, 14, 0, TAU); g.fill(); }, { wrap: false }) }), [0, .98, .282], null, B); cone.castShadow = false;
    mesh(rbox(.14, .05, .015, .005), M.std('#222'), [.29, 1.28, .268], [0, 0, -.03], B); mesh(cyl(.13, .15, .12), skin, [0, 1.56, 0], null, B);
    const H = this.head = group([0, 1.57, 0], B); mesh(rbox(.84, .76, .72, .15, 6), skin, [0, .4, 0], null, H); mesh(sph(.042), M.skin('#85543c'), [0, .36, .372], null, H).scale.set(1.15, .85, .7); for (const s of [-1, 1]) mesh(sph(.075), skin, [s * .43, .37, -.02], null, H).scale.set(.5, 1, .8);
    this.face = new Face('vendor', .8, .76, .363, H); this.face.m.position.y = .4;
    // curls
    const r = rng(12), C = []; const put = (x, y, z) => C.push({ p: [x + (r() - .5) * .03, y + (r() - .5) * .04, z + (r() - .5) * .03], r: [r() * 3, r() * 3, r() * 3], s: .85 + r() * .5 });
    const per = (u) => { const w = .85, d = .74, P = 2 * (w + d); let q = u * P; if (q < w) return [-w / 2 + q, d / 2]; q -= w; if (q < d) return [w / 2, d / 2 - q]; q -= d; if (q < w) return [w / 2 - q, -d / 2]; q -= w; return [-w / 2, -d / 2 + q]; };
    for (let i = 0; i < 62; i++) { const [x, z] = per(i / 62); const front = z > .36; const low = front ? .665 + .03 * Math.sin(x * 14) : (z > .12 ? .5 : .24), n = front ? 4 : 7; for (let k = 0; k < n; k++) put(x, lerp(low, .84, k / (n - 1)), z + (front ? .02 : 0)); }
    for (let i = 0; i < 110; i++) put((r() - .5) * .84, .84 + r() * .04, (r() - .5) * .72); inst(new THREE.TorusGeometry(.038, .021, 8, 14), hairM, C, H); mesh(rbox(.82, .22, .7, .1), hairM, [0, .75, -.01], null, H); mesh(rbox(.84, .5, .4, .1), hairM, [0, .56, -.2], null, H);
    this.tail = group([-.44, .42, -.12], H); inst(new THREE.TorusGeometry(.042, .023, 8, 14), hairM, Array.from({ length: 34 }, () => ({ p: [-.04 - r() * .15, -.02 - r() * .24 + .06, (r() - .5) * .14], r: [r() * 3, r() * 3, r() * 3], s: 1.05 })), this.tail);
    const hat = this.hat = group([.02, .985, .02], H); mesh(rbox(.62, .2, .52, .05), M.cloth('#f8f6f0', { bumpScale: .2 }), [0, .05, 0], null, hat); mesh(rbox(.615, .035, .515, .012), M.cloth('#c9465c'), [0, -.02, 0], null, hat); mesh(rbox(.44, .1, .34, .04), M.cloth('#efece4', { bumpScale: .2 }), [0, .13, 0], null, hat);
    const arm = s => { const up = group(null, B), fore = group(null, B); mesh(rbox(.27, .34, .28, .1), st, [0, -.12, 0], null, up); mesh(rbox(.285, .05, .295, .02), M.cloth('#f3efe6'), [0, -.285, 0], null, up); mesh(new THREE.CapsuleGeometry(.105, .24, 6, 16), skin, [0, -.24, 0], null, up); mesh(new THREE.CapsuleGeometry(.1, .26, 6, 16), skin, [0, -.17, 0], null, fore); const h = group([0, -.35, 0], fore); return { S: V(s * .5, 1.4, .02), a: .38, b: .42, pole: V(s * .9, -.6, -.1), hint: V(0, .4, 1), up, fore, hand: fist(h, skin, s) }; };
    this.aL = arm(1); this.aR = arm(-1); let ta = 0, tv = 0, pz = 0; this.phys = dt => { const a = this.sp.h.v.z + this.sp.h.v.y; const acc = (a - pz) / dt; pz = a; tv += (-9.81 / .16 * ta - 3 * tv - acc * .25) * dt; ta += tv * dt; ta = clamp(ta, -.9, .9); this.tail.rotation.z = ta - this.hd.z; };
  }
  draw(st) { this.face.draw({ open: st.mouth ?? 0, ...st }); for (const [a, k] of [[this.aL, 'thumbL'], [this.aR, 'thumbR']]) { const u = st[k] ?? 0; a.hand.thumb.scale.y = 1 + u * .5; a.hand.thumb.rotation.set(lerp(.4, -.1, u), 0, a.hand.thumb.rotation.z); } }
}

/* ---------------------------------------------------------------- BIG BRUNO */
export class Bruno extends Rig {
  constructor() {
    super(); this.spec = { hip: 0, L: [.72, .52, .28], R: [-.72, .52, .28] }; const B = this.body, fur = M.fur('#363546'), tan = M.skin('#b9937a', { roughness: .65 }), vest = M.std('#c8963c', { roughness: .9, bumpMap: rep(ctex(64, 64, (g) => { g.fillStyle = '#444'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#ccc'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.ellipse(i * 16 + 8, j * 16 + 8, 7, 4, (i + j) % 2 ? .7 : -.7, 0, TAU); g.fill(); } }, { srgb: false }), 4), bumpScale: 6 }), teal = M.std('#2fae97'), bead = M.skin('#8a3a1e', { roughness: .3 });
    for (const s of [-1, 1]) { mesh(rbox(.42, .5, .46, .07), fur, [s * .235, .32, 0], null, this.root); mesh(rbox(.42, .13, .58, .05), tan, [s * .235, .07, .06], null, this.root); for (let i = 0; i < 4; i++) mesh(rbox(.09, .09, .1, .035), tan, [s * .235 + (i - 1.5) * .1, .05, .36], null, this.root); }
    mesh(rbox(1, 1, .58, .12, 5), fur, [0, 1, 0], null, B); const chest = mesh(new THREE.PlaneGeometry(.62, .92), new THREE.MeshStandardMaterial({ transparent: true, roughness: .7, map: ctex(384, 560, (g, w, h) => { const r = rng(5), edge = (f) => { g.beginPath(); for (let i = 0; i <= 150; i++) { const a = i / 150 * TAU, [x, y] = f(a), k = 1 + (i % 2 ? .05 : -.02) + r() * .04; const X = w / 2 + x * k, Y = y; i ? g.lineTo(X, Y) : g.moveTo(X, Y); } g.closePath(); g.fill(); }; g.fillStyle = '#b9937a'; edge(a => [Math.cos(a) * 158, 150 + Math.sin(a) * 125]); edge(a => [Math.cos(a) * 118, 390 + Math.sin(a) * 135]); g.strokeStyle = '#8b5d42'; g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, 170); g.lineTo(w / 2, 450); g.moveTo(80, 235); g.quadraticCurveTo(w / 2, 285, 304, 235); g.moveTo(125, 340); g.lineTo(260, 340); g.moveTo(125, 400); g.lineTo(260, 400); g.stroke(); g.beginPath(); g.arc(w / 2, 470, 7, 0, TAU); g.stroke(); }, { wrap: false }) }), [0, 1.02, .2925], null, B); chest.castShadow = false;
    for (const s of [-1, 1]) { mesh(rbox(.24, .8, .64, .09, 4), vest, [s * .4, 1.08, 0], [0, 0, s * .02], B); mesh(rbox(.035, .78, .02, .008), teal, [s * .285, 1.08, .325], [0, 0, s * .03], B); mesh(rbox(.25, .06, .66, .02), teal, [s * .4, .69, 0], null, B); inst(sph(.011, 8, 6), M.std('#f4f0df'), Array.from({ length: 14 }, (_, i) => ({ p: [s * (.283 + .0008 * i), .73 + i * .054, .338] })), B, false); }
    const H = this.head = group([0, 1.5, .03], B); mesh(rbox(.84, .8, .66, .16, 6), fur, [0, .38, 0], null, H); mesh(rbox(.66, .52, .12, .055, 5), tan, [0, .37, .3], null, H); mesh(rbox(.56, .28, .24, .1, 5), tan, [0, .24, .34], null, H); mesh(rbox(.74, .13, .16, .06), fur, [0, .665, .29], null, H); mesh(sph(.07), M.skin('#4a2430', { roughness: .22 }), [0, .345, .475], null, H).scale.set(1.35, .85, .8);
    for (const s of [-1, 1]) { const e = mesh(cyl(.12, .12, .07, 28), fur, [s * .45, .42, -.02], [0, 0, Math.PI / 2], H); e.scale.z = .9; mesh(cyl(.085, .085, .075, 28), tan, [s * .455, .42, .0], [0, 0, Math.PI / 2], H); }
    for (let i = 0; i < 5; i++) mesh(new THREE.ConeGeometry(.055, .2, 6), fur, [(i - 2) * .05, .82, .02 + i % 2 * .05], [(i % 2) * -.3, 0, (2 - i) * .3], H);
    this.face = new Face('bruno', .66, .66, .3605, H); this.face.m.position.y = .4; this.mouthF = new Face('bruno', .66, .66, .4615, H); this.mouthF.m.position.y = .4;
    const arm = s => { const up = group(null, B), fore = group(null, B); mesh(rbox(.32, .5, .36, .1), fur, [0, -.18, 0], null, up); mesh(rbox(.33, .46, .35, .1), fur, [0, -.2, 0], null, fore); mesh(rbox(.36, .1, .38, .04), M.cloth('#4f9a3a', { bumpScale: 3 }), [0, -.36, 0], null, fore); const h = group([0, -.42, 0], fore); return { S: V(s * .58, 1.33, 0), a: .42, b: .52, pole: V(s * .8, -.4, -.55), hint: V(0, .3, 1), up, fore, hand: fist(h, tan, s, 1.45) }; };
    this.aL = arm(1); this.aR = arm(-1); this.grip = { L: group([0, -.6, .08], this.aL.fore), R: group([0, -.6, .08], this.aR.fore) };
    this.beads = new THREE.InstancedMesh(sph(.036, 16, 12), bead, 23); this.beads.castShadow = true; this.beads.frustumCulled = false; this.world.add(this.beads); this.pend = mesh(bananaGeo(.2, .032, 1.5), bananaMat(), null, null, this.world);
    const inv = new THREE.Matrix4(); this.neck = new Rope(23, 1.13, { drag: .7, tipMass: 5, collide: p => { p.applyMatrix4(inv); if (p.y < 1.52) { if (p.z < .335) p.z = .335; } else if (p.z < .2 && Math.abs(p.x) < .35) p.z = .2; p.applyMatrix4(B.matrixWorld); } });
    this.phys = dt => { inv.copy(B.matrixWorld).invert(); this.neck.step(V(-.33, 1.5, .1).applyMatrix4(B.matrixWorld), V(.33, 1.5, .1).applyMatrix4(B.matrixWorld), dt); };
  }
  draw(st) {
    const f = { ...st, open: st.mouth ?? 0 }; this.face.draw(f); const a = this.face.g; a.clearRect(0, 768 * .56, 768, 768); this.mouthF.draw(f); this.mouthF.g.clearRect(0, 0, 768, 768 * .56); const P = this.neck.p, o = new THREE.Object3D(); P.forEach((p, i) => { o.position.copy(p); o.updateMatrix(); this.beads.setMatrixAt(i, o.matrix); }); this.beads.instanceMatrix.needsUpdate = true;
    const m = P.length >> 1; this.pend.position.copy(P[m]).add(V(0, -.045, .025)); _a.subVectors(P[m + 1], P[m - 1]).normalize(); this.pend.quaternion.setFromUnitVectors(V(1, 0, 0), _a);
  }
}

/* ---------------------------------------------------------------- THANOS */
export class Thanos extends Rig {
  constructor() {
    super(); this.spec = { hip: 0, L: [1, .6, .2], R: [-1, .6, .2] }; const B = this.body, skin = M.skin('#94538f', { bumpMap: gr('spots'), bumpScale: 1.2, roughness: .48 }), gold = M.metal('#c98a35', { roughness: .4 }), navy = M.metal('#2c3a66', { metalness: .5 });
    const H = this.head = group([0, 1.5, 0], B); mesh(rbox(1.06, 1, .84, .17, 7), skin, [0, .56, 0], null, H); mesh(rbox(1, .36, .16, .07, 5), skin, [0, .26, .39], null, H); mesh(rbox(.17, .15, .15, .065, 5), skin, [0, .56, .43], null, H); for (const s of [-1, 1]) mesh(rbox(.09, .24, .2, .04), skin, [s * .55, .5, -.02], null, H); for (let i = 0; i < 11; i++) mesh(rbox(.012, .13, .012, .005), M.std('#4b1c58'), [(i - 5) * .075, .2, .471], null, H); for (let i = 0; i < 2; i++) mesh(rbox(.5 - i * .1, .008, .008, .003), M.std('#6b2b7a'), [.03 - i * .04, .9 + i * .055, .421], [0, 0, .04], H);
    this.face = new Face('thanos', 1.02, 1.02, .4225, H); this.face.m.position.y = .56; this.mouthF = new Face('thanos', 1.02, 1.02, .4725, H); this.mouthF.m.position.y = .56;
    mesh(rbox(1.7, 1, .8, .1), navy, [0, .9, 0], null, B); for (const s of [-1, 1]) { mesh(rbox(.95, .2, .2, .05), gold, [s * .42, 1.3, .38], [0, 0, s * .34], B); mesh(rbox(.8, .1, .16, .03), gold, [s * .5, 1.08, .4], [0, 0, s * .3], B); mesh(rbox(.5, .3, .9, .08), gold, [s * .95, 1.42, 0], [0, 0, -s * .2], B); } mesh(rbox(.34, .34, .12, .03), gold, [0, 1.16, .46], [0, 0, Math.PI / 4], B); mesh(rbox(.2, .2, .13, .02), navy, [0, 1.16, .475], [0, 0, Math.PI / 4], B); mesh(rbox(.12, .12, .14, .02), gold, [0, 1.16, .48], [0, 0, Math.PI / 4], B);
    const arm = s => ({ S: V(s * .9, 1.3, 0), a: .4, b: .4, pole: V(s, -.5, 0), hint: V(0, 0, 1), up: group(null, B), fore: group(null, B) }); this.aL = arm(1); this.aR = arm(-1);
  }
  draw(st) { const f = { ...st, open: st.mouth ?? 0 }; this.face.draw(f); this.face.g.clearRect(0, 768 * .6, 768, 768); this.mouthF.draw(f); this.mouthF.g.clearRect(0, 0, 768, 768 * .6); }
}
