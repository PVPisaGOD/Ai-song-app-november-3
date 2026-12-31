import * as THREE from 'three';
import { V, M, mesh, rbox, box, sph, cyl, group, inst, tris, rng, clamp, lerp, ctex, grain, gr, rep, TAU, bananaGeo, bananaMat, noise } from './util.js';
import { Rope, Cloth, Spring3, DT } from './physics.js';

const _a = V(), _b = V(), _w = V(), _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V();
/** point an object's -Y axis along `dir`, keeping +Z near `hint` */
function aim(o, dir, hint) { _y.copy(dir).normalize().negate(); _z.copy(hint).addScaledVector(_y, -hint.dot(_y)).normalize(); _x.crossVectors(_y, _z); _m.makeBasis(_x, _y, _z); o.quaternion.setFromRotationMatrix(_m); }
/** analytic two-bone IK */
function ik(arm, target) {
  const { S, a, b, pole, up, fore } = arm; const d0 = _a.subVectors(target, S).length(), d = clamp(d0, Math.abs(a - b) + .02, a + b - .005); const dir = _a.divideScalar(d0 || 1).clone();
  const c = (a * a + d * d - b * b) / (2 * a * d), s = Math.sqrt(Math.max(0, 1 - c * c)); const perp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const E = S.clone().addScaledVector(dir, a * c).addScaledVector(perp, a * s), H = S.clone().addScaledVector(dir, d);
  up.position.copy(S); aim(up, _b.subVectors(E, S), arm.hint); fore.position.copy(E); _b.subVectors(H, E); if (arm.wrist) { const l = _b.length(); _w.set(0, Math.max(0, _b.z / l) + .15, -_b.y / l); } aim(fore, _b, arm.wrist ? _w : arm.hint);   // wrist: back of the hand turns naturally as the arm lifts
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
