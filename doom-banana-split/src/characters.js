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
class Rig {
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

/* ------------------------------------------------------------------ DOOM */
const F = { FT0: [0, .52, .38], FT1: [.28, .5, .34], FT2: [.46, .42, .14], BC: [0, .2, .5], B1: [.1, .13, .53], B2: [.28, .23, .48], B3: [.45, .3, .3], T: [.5, .06, .08], E1: [.1, .06, .42], E2: [.42, .18, .34], E3: [.41, .0, .36], E4: [.12, -.04, .42], NB: [0, .11, .55], NT: [0, -.1, .71], NW: [.12, -.12, .5], C1: [.14, -.05, .5], C2: [.46, -.02, .38], CM: [.33, -.12, .5], CL: [.43, -.27, .32], U0: [0, -.2, .52], U1: [.27, -.21, .46], N0: [0, -.16, .52] };
const J = { L0: [0, -.35, .49], L1: [.27, -.33, .44], J1: [.42, -.3, .26], C0: [0, -.58, .47], C1: [.2, -.57, .41], J2: [.36, -.47, .24], P0: [0, -.45, .515], P1: [.15, -.45, .475] };
const T1 = ['FT0 FT1 BC', 'FT1 B2 BC', 'BC B2 B1', 'FT1 FT2 B3', 'FT1 B3 B2', 'FT2 T B3', 'B3 T C2', 'B3 C2 E2', 'BC B1 NB', 'NB B1 C1', 'NB C1 NW', 'NB NW NT', 'NT NW N0', 'C1 C2 CM', 'C1 CM NW', 'NW CM U1', 'NW U1 U0', 'NW U0 N0', 'CM C2 CL', 'CM CL U1', 'C2 T CL', 'E3 C2 C1', 'E3 C1 E4', 'E4 C1 B1', 'E2 C2 E3'];
const T2 = ['L0 L1 P1', 'L0 P1 P0', 'P0 P1 C1', 'P0 C1 C0', 'L1 J1 J2', 'L1 J2 P1', 'P1 J2 C1'];
const TD = ['B1 B2 E1', 'B2 E2 E1', 'B2 B3 E2', 'B1 E1 E4', 'E1 E2 E3', 'E1 E3 E4'];
const faceTris = (P, L) => L.flatMap(s => { const [a, b, c] = s.split(' ').map(k => P[k]); const m = p => [-p[0], p[1], p[2]]; return [[...a, ...c, ...b], [...m(a), ...m(b), ...m(c)]]; }).map(t => { // orient outward (+z)
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = t; const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); return nz < 0 ? [ax, ay, az, cx, cy, cz, bx, by, bz] : t; });

export class Doom extends Rig {
  constructor({ cape = false } = {}) {
    super(); this.spec = { hip: 0, L: [.82, .72, .3], R: [-.82, .72, .3] };
    const steel = M.metal('#a9acb2', { roughness: .62 }), bright = M.metal('#b9bbc0', { roughness: .78, metalness: .55, flatShading: true, roughnessMap: null, bumpScale: .35 }), dark = M.leather('#26231f'), strap = M.leather('#171513'), brown = M.leather('#3d2c20'), rivet = M.metal('#b8bbc0', { roughness: .35 });
    const green = M.cloth('#2f5f33'), greenD = M.cloth('#15301a'), tile = M.std('#246336', { roughness: .5, metalness: .1, bumpMap: gr('spots'), bumpScale: 1 }), black = M.std('#08080a', { roughness: .4 });
    const B = this.body, rv = [];
    // legs and skirt
    for (const s of [-1, 1]) { mesh(rbox(.46, .5, .52, .03), brown, [s * .25, .3, 0], null, this.root); mesh(rbox(.49, .1, .55, .02), strap, [s * .25, .46, 0], null, this.root); mesh(rbox(.5, .09, .58, .02), strap, [s * .25, .2, 0], null, this.root); mesh(rbox(.46, .1, .62, .03), dark, [s * .25, .05, .04], null, this.root); }
    this.flaps = []; for (let i = 0; i < 7; i++) { const x = (i - 3) * .155, g = group([x, .68, .315 - Math.abs(i - 3) * .006], B); const m = mesh(rbox(.17, .34 + (i % 2) * .05, .03, .012), green, [0, -.16, 0], [0, 0, (i - 3) * .04], g); this.flaps.push({ g, a: 0, v: 0, ph: i }); m.userData.i = i; }
    mesh(rbox(1, .3, .5, .02), greenD, [0, .56, -.02], null, B);
    // torso
    mesh(rbox(1.06, .98, .56, .05), dark, [0, 1.09, 0], null, B); mesh(rbox(1.1, .1, .62, .02), strap, [0, .69, 0], null, B); mesh(rbox(.17, .13, .05, .02), steel, [0, .69, .32], null, B); mesh(rbox(.09, .06, .06, .01), black, [0, .69, .325], null, B);
    for (const x of [-.44, -.36, .36, .44]) rv.push({ p: [x, .69, .315] });
    const tl = []; for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) tl.push({ p: [(i - 3) * .106, .8 + j * .098, .295], c: j % 2 ? '#ffffff' : '#e6efe6' });
    mesh(rbox(.78, .62, .05, .02), M.std('#0c3014'), [0, 1.045, .27], null, B); inst(rbox(.098, .089, .06, .016, 2), tile, tl, B); inst(sph(.008, 8, 6), rivet, tl.map(t => ({ p: [t.p[0], t.p[1] + .028, .327] })), B, false);
    for (const s of [-1, 1]) { mesh(rbox(.09, .72, .07, .02), strap, [s * .43, 1.08, .28], null, B); for (let k = 0; k < 6; k++) rv.push({ p: [s * .43, .8 + k * .11, .318] }); }
    mesh(rbox(.98, .13, .14, .03), strap, [0, 1.43, .26], null, B); for (let k = 0; k < 9; k++) rv.push({ p: [(k - 4) * .085, 1.425, .333] });
    // clasps
    this.disc = []; for (const s of [-1, 1]) { const g = group([s * .43, 1.4, .37], B); mesh(cyl(.13, .135, .05, 36), steel, null, [Math.PI / 2, 0, 0], g); mesh(new THREE.TorusGeometry(.122, .014, 10, 36), rivet, [0, 0, .028], null, g); mesh(cyl(.075, .075, .02, 28), black, [0, 0, .028], [Math.PI / 2, 0, 0], g); mesh(sph(.03), rivet, [0, 0, .04], null, g); for (let k = 0; k < 8; k++) mesh(box(.012, .055, .012), steel, [Math.cos(k * TAU / 8) * .045, Math.sin(k * TAU / 8) * .045, .04], [0, 0, k * TAU / 8 + Math.PI / 2], g); this.disc.push(g); }
    // cowl and lapels
    const cw = new THREE.BufferGeometry(), cp = [], ci = [], n = 48, mm = 7, r = rng(4); const wob = Array.from({ length: n }, () => r());
    for (let i = 0; i <= n; i++) for (let j = 0; j <= mm; j++) { const th = i / n * TAU, u = j / mm, f = Math.max(0, Math.cos(th)); const R0 = lerp(.3, .56 + .05 * wob[i % n], u); cp.push(Math.sin(th) * R0 * 1.02, 1.62 - .17 * u * u - .015 * Math.pow(f, 3) + .035 * Math.sin(u * 3.1) + .012 * Math.sin(th * 13 + u * 4), Math.cos(th) * R0 * .62 + .04); }
    for (let i = 0; i < n; i++) for (let j = 0; j < mm; j++) { const p = i * (mm + 1) + j, q = p + mm + 1; ci.push(p, p + 1, q, q, p + 1, q + 1); }
    cw.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cw.setAttribute('uv', new THREE.Float32BufferAttribute(cp.flatMap((_, i) => i % 3 ? [] : [cp[i] * 2, cp[i + 2] * 2]), 2)); cw.setIndex(ci); cw.computeVertexNormals(); mesh(cw, green, null, null, B);
    for (const s of [-1, 1]) { const g = new THREE.ExtrudeGeometry(new THREE.Shape([[0, 0], [.33, .02], [.38, -.12], [.23, -.17], [.05, -.09]].map(p => new THREE.Vector2(p[0] * s, p[1]))), { depth: .025, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 }); mesh(g, green, [s * .15, 1.57, .33], [-.38, s * .18, s * -.05], B); }
    // head
    const H = this.head = group([0, 1.6, .02], B), FG = group([0, .36, .02], H); FG.scale.setScalar(.74);
    mesh(tris(faceTris(F, T1)), bright, null, null, FG).material.side = 2; mesh(tris(faceTris(F, TD)), M.std('#1a1a1e', { side: 2, roughness: .5, flatShading: true }), null, null, FG);
    mesh(box(.8, .95, .3), black, [0, -.02, -.02], null, FG); mesh(rbox(.56, .085, .05, .01), black, [0, -.265, .455], null, FG); inst(rbox(.042, .045, .03, .008, 2), rivet, Array.from({ length: 7 }, (_, i) => ({ p: [(i - 3) * .073, -.258, .485 - Math.abs(i - 3) * .003] })), FG, false);
    const jaw = this.jaw = group([0, -.1, .05], FG); mesh(tris(faceTris(J, T2)), bright, [0, .1, -.05], null, jaw); mesh(box(.5, .1, .3), black, [0, -.27, .24], null, jaw); inst(rbox(.04, .03, .03, .006, 2), rivet, Array.from({ length: 6 }, (_, i) => ({ p: [(i - 2.5) * .075, -.222, .42] })), jaw, false);
    this.eyes = [-1, 1].map(s => { const g = group([s * .265, .07, .415], FG); g.rotation.y = s * .22; mesh(new THREE.ShapeGeometry(new THREE.Shape([[-.15, -.07], [.15, -.075], [.155, .1], [-.13, .04]].map(p => new THREE.Vector2(p[0] * s, p[1])))), M.std('#dcdad4', { side: 2, roughness: .35, emissive: '#55534e', emissiveIntensity: .35 }), null, null, g).castShadow = false;
      const p = group([0, 0, .012], g); const pm = mesh(sph(.042), M.std('#050506', { roughness: .12 }), null, null, p); pm.scale.set(.85, 1.1, .35); mesh(sph(.011, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff' }), [.014, .02, .016], null, p);
      const lid = group([0, .085, .03], g); mesh(box(.31, .07, .035), black, [s * .01, .015, -.004], null, lid); const low = mesh(box(.3, .024, .02), black, [0, -.095, .01], [0, 0, s * .03], g); return { p, lid, low, s }; });
    // hood
    const hood = (inset, back) => { const g = new THREE.BufferGeometry(), P = [], U = [], I = [], A = 44, K = 16; for (let i = 0; i <= A; i++) { const th = lerp(-2.25, 2.25, i / A), c = Math.cos(th), s = Math.sin(th); for (let j = 0; j <= K; j++) { const v = j / K, k = Math.pow(1 - Math.pow(v, 2.6), .5), peak = .038 * Math.exp(-((th / .3) ** 2)) * (1 - v * .7); const fold = .012 * Math.sin(th * 9 + v * 5) * v * (1 - v) * 4; const w = 1 + .16 * Math.max(0, -c); P.push((.455 - inset + fold) * s * w * k, .04 + (.468 - inset + fold) * c * (c < 0 ? 1.15 : 1) * k + peak + .04 * v, .33 + .05 * c - v * .86); U.push(i / A * 3, v * 2); } } for (let i = 0; i < A; i++) for (let j = 0; j < K; j++) { const p = i * (K + 1) + j, q = p + K + 1; I.push(p, q, p + 1, q, q + 1, p + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return { g, P, K, A }; };
    const HG = group([0, .36, 0], H), h1 = hood(0), h2 = hood(.045); mesh(h1.g, green, null, null, HG); mesh(h2.g, greenD, [0, 0, -.01], null, HG);
    const rim = []; for (let i = 0; i <= h1.A; i++) { const o = i * (h1.K + 1) * 3; rim.push(V(h1.P[o] * .955, .04 + (h1.P[o + 1] - .04) * .955, h1.P[o + 2] + .005)); } mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim), 80, .034, 10), green, null, null, HG);
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, .55, .39), V(0, .565, .2), V(0, .555, -.05), V(0, .455, -.32)]), 20, .008, 6), greenD, null, null, HG);
    // arms
    const arm = s => { const S = V(s * .63, 1.42, 0), up = group(null, B), fore = group(null, B); mesh(cyl(.13, .12, .46), dark, [0, -.2, 0], null, up); mesh(rbox(.33, .24, .36, .03), steel, [0, -.16, 0], null, up); for (let k = 0; k < 3; k++) mesh(rbox(.36, .028, .39, .01), strap, [0, -.08 - k * .08, 0], null, up);
      mesh(sph(.13), dark, null, null, fore); mesh(rbox(.44, .52, .44, .025), steel, [0, -.36, 0], null, fore); mesh(rbox(.485, .1, .485, .015), steel, [0, -.17, 0], null, fore); mesh(rbox(.47, .05, .47, .01), strap, [0, -.25, 0], null, fore); for (const z of [-1, 1]) { mesh(rbox(.36, .27, .03, .012), steel, [0, -.42, z * .225], null, fore); mesh(rbox(.03, .27, .36, .012), steel, [z * .225, -.42, 0], null, fore); }
      const t = [], rr = []; for (let k = 0; k < 5; k++) for (const z of [-1, 1]) { t.push({ p: [(k - 2) * .085, -.635, z * .19] }, { p: [z * .19, -.635, (k - 2) * .085] }); } inst(rbox(.062, .06, .062, .012, 2), steel, t, fore); mesh(rbox(.36, .1, .36, .04), strap, [0, -.64, 0], null, fore); for (let k = 0; k < 4; k++) mesh(rbox(.083, .17, .3, .03), steel, [(k - 1.5) * .088, -.7, 0], null, fore); mesh(rbox(.1, .2, .1, .03), steel, [-s * .2, -.64, .13], [.35, 0, s * .2], fore); for (const a of [-1, 1]) for (const b of [-1, 1]) for (const z of [-1, 1]) { rr.push({ p: [a * .15, -.42 + b * .105, z * .243] }, { p: [z * .243, -.42 + b * .105, a * .15] }); } inst(sph(.012, 8, 6), rivet, rr, fore, false);
      const pad = group([s * .76, 1.53, -.01], B); pad.rotation.z = -s * .2; for (let k = 0; k < 4; k++) { mesh(rbox(.56 - k * .02, .05, .54 - k * .02, .012), k % 2 ? strap : steel, [s * k * .03, .07 - k * .05, 0], [0, 0, -s * k * .05], pad); } for (const a of [-1, 0, 1]) rv.push(); return { S, a: .4, b: .42, pole: V(s * .55, -.9, -.35), hint: V(0, .3, 1), up, fore, pad }; };
    this.aL = arm(1); this.aR = arm(-1); this.grip = { L: group([0, -.7, 0], this.aL.fore), R: group([0, -.7, 0], this.aR.fore) };
    inst(sph(.014, 10, 8), rivet, rv.filter(Boolean), B, false);
    // chain (physics)
    const inv = new THREE.Matrix4(); this.links = new THREE.InstancedMesh(new THREE.TorusGeometry(.021, .0062, 8, 14), rivet, 24); this.links.castShadow = true; this.links.frustumCulled = false; this.world.add(this.links);
    this.chain = new Rope(17, .76, { drag: .9, collide: p => { p.applyMatrix4(inv); const z = p.y > 1.36 ? .375 : .35; if (p.z < z) p.z = z; p.applyMatrix4(B.matrixWorld); } });
    if (cape) { this.cape = new Cloth(13, 13, 1.12, 1.42, M.cloth('#2a5530')); this.world.add(this.cape.mesh); }
    const iv = V(), pl = V(), windV = V(); let prevY = null;
    this.phys = (dt, st) => {
      inv.copy(B.matrixWorld).invert(); const A = V(-.33, 1.385, .405).applyMatrix4(B.matrixWorld), C = V(.33, 1.385, .405).applyMatrix4(B.matrixWorld); this.chain.step(A, C, dt);
      const vy = prevY === null ? 0 : (A.y - prevY) / dt; prevY = A.y;
      for (const f of this.flaps) { const drive = -this.ln.x * 1.0 + .05 * noise(this.t * 1.3, f.ph) - vy * .08; f.v += (-GRAVK * (f.a - drive) - 3.2 * f.v) * dt; f.a += f.v * dt; f.g.rotation.x = Math.min(.05, -Math.abs(f.a) * .9) - .04; }
      if (this.cape) { const w = st.wind ?? 1; this.cape.step(u => pl.set(lerp(-.55, .55, u), 1.5 - .05 * Math.sin(u * Math.PI), -.3 - .05 * Math.sin(u * Math.PI)).applyMatrix4(B.matrixWorld).clone(), dt, p => windV.set(w * (.5 + .7 * noise(this.t * .9 + p.y, 3)), .1, w * (-.55 + .7 * noise(this.t * .7 + p.x, 5))), p => { iv.copy(p).applyMatrix4(inv); if (iv.z > -.33 && Math.abs(iv.x) < .62 && iv.y > .5) { iv.z = -.33; p.copy(iv.applyMatrix4(B.matrixWorld)); } if (p.y < .02) p.y = .02; }); }
    };
  }
  draw(st) {
    const o = st.mouth ?? 0; this.jaw.position.y = -.1 - o * .085; this.jaw.rotation.x = o * .16; const br = st.brow ?? .5, lid = st.lid ?? .75, [gx, gy] = st.gaze ?? [0, 0];
    for (const e of this.eyes) { e.p.position.set(gx * .075 + e.s * -.01, gy * .035 - .012, .012); e.lid.position.y = lerp(.035, .13, lid); e.lid.rotation.z = e.s * lerp(-.05, .34, br); e.low.position.y = lerp(-.05, -.095, lid) - (st.wideEye ?? 0) * .02; }
    const P = this.chain.p, n = this.links.count, q = new THREE.Object3D(); for (let i = 0; i < n; i++) { const u = i / (n - 1) * (P.length - 1), k = Math.min(P.length - 2, u | 0), f = u - k; q.position.lerpVectors(P[k], P[k + 1], f); _a.subVectors(P[k + 1], P[k]); q.quaternion.setFromUnitVectors(V(1, 0, 0), _a.normalize()); q.rotateX(i % 2 ? Math.PI / 2 : 0); q.scale.set(1.25, .85, 1); q.updateMatrix(); this.links.setMatrixAt(i, q.matrix); } this.links.instanceMatrix.needsUpdate = true; this.cape?.sync();
  }
}
const GRAVK = 9.81 / .3; // flap stiffness = g / length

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
