// All simulation runs in FINAL playback time (after the 1.2x speed-up) with real
// gravity, so falling objects still accelerate at 9.81 m/s^2 in the finished video.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { V } from './util.js';

export const DT = 1 / 240, GRAV = 9.81;
export const initPhysics = () => RAPIER.init();

/** Verlet rope: distance constraints + gravity + air drag, optional collider push-out */
export class Rope {
  constructor(n, len, { drag = .4, iter = 24, tipMass = 1, collide } = {}) {
    this.n = n; this.seg = len / (n - 1); this.drag = drag; this.iter = iter; this.collide = collide;
    this.p = Array.from({ length: n }, () => V()); this.q = this.p.map(v => v.clone()); this.w = this.p.map(() => 1); this.w[n >> 1] = 1 / tipMass; this.live = false;
  }
  reset(a, b) { this.p.forEach((v, i) => { v.lerpVectors(a, b, i / (this.n - 1)); v.y -= Math.sin(i / (this.n - 1) * Math.PI) * .08; this.q[i].copy(v); }); this.live = true; }
  step(a, b, dt, g = GRAV) {
    if (!this.live) this.reset(a, b);
    const { p, q, n } = this, k = Math.exp(-this.drag * dt), t = V();
    for (let i = 1; i < n - 1; i++) { t.subVectors(p[i], q[i]).multiplyScalar(k); q[i].copy(p[i]); p[i].add(t); p[i].y -= g * dt * dt; }
    for (let it = 0; it < this.iter; it++) {
      p[0].copy(a); p[n - 1].copy(b);
      for (let i = 0; i < n - 1; i++) {
        const A = p[i], B = p[i + 1], wa = i === 0 ? 0 : this.w[i], wb = i + 1 === n - 1 ? 0 : this.w[i + 1]; if (!(wa + wb)) continue;
        t.subVectors(B, A); const d = t.length() || 1e-6; t.multiplyScalar((d - this.seg) / d / (wa + wb)); A.addScaledVector(t, wa); B.addScaledVector(t, -wb);
      }
      if (this.collide) for (let i = 1; i < n - 1; i++) this.collide(p[i]);
    }
  }
}

/** Verlet cloth pinned along its top row */
export class Cloth {
  constructor(nx, ny, w, h, mat, { drag = 1.1, flare = .35 } = {}) {
    Object.assign(this, { nx, ny, drag, live: false }); this.P = []; this.Q = []; this.C = [];
    this.geo = new THREE.PlaneGeometry(1, 1, nx - 1, ny - 1); this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    const W = j => w * (1 + flare * j / (ny - 1)), id = (i, j) => j * nx + i;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { this.P.push(V()); this.Q.push(V());
      if (i) this.C.push([id(i - 1, j), id(i, j), W(j) / (nx - 1)]); if (j) this.C.push([id(i, j - 1), id(i, j), h / (ny - 1)]);
      if (i > 1) this.C.push([id(i - 2, j), id(i, j), 2 * W(j) / (nx - 1) * .97]); if (j > 1) this.C.push([id(i, j - 2), id(i, j), 2 * h / (ny - 1) * .99]); }
    this.h = h; this.w0 = w;
  }
  step(pin, dt, wind, collide) {
    const { P, Q, nx, ny } = this, t = V();
    if (!this.live) { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = P[j * nx + i]; v.copy(pin(i / (nx - 1))); v.y -= this.h * j / (ny - 1); v.z -= .25 * j / (ny - 1); Q[j * nx + i].copy(v); } this.live = true; }
    const k = Math.exp(-this.drag * dt);
    for (let i = nx; i < P.length; i++) { t.subVectors(P[i], Q[i]).multiplyScalar(k); Q[i].copy(P[i]); P[i].add(t); P[i].y -= GRAV * dt * dt; const f = wind(P[i]); P[i].addScaledVector(f, dt * dt); }
    for (let it = 0; it < 10; it++) {
      for (let i = 0; i < nx; i++) P[i].copy(pin(i / (nx - 1)));
      for (const [a, b, L] of this.C) { const wa = a < nx ? 0 : 1, wb = b < nx ? 0 : 1; if (!(wa + wb)) continue; t.subVectors(P[b], P[a]); const d = t.length() || 1e-6; t.multiplyScalar((d - L) / d / (wa + wb)); P[a].addScaledVector(t, wa); P[b].addScaledVector(t, -wb); }
      for (let i = nx; i < P.length; i++) collide(P[i]);
    }
  }
  sync() { const a = this.geo.attributes.position; this.P.forEach((v, i) => a.setXYZ(i, v.x, v.y, v.z)); a.needsUpdate = true; this.geo.computeVertexNormals(); }
}

/** Damped pendulum, RK4: th'' = -(g/L) sin th - c th' + drive(t) */
export class Pendulum {
  constructor(L, th = 0, om = 0, c = .35) { Object.assign(this, { L, th, om, c, t: 0 }); }
  step(dt, drive = () => 0) {
    const f = (th, om, t) => [om, -GRAV / this.L * Math.sin(th) - this.c * om + drive(t)], { th, om, t } = this;
    const a = f(th, om, t), b = f(th + a[0] * dt / 2, om + a[1] * dt / 2, t + dt / 2), c = f(th + b[0] * dt / 2, om + b[1] * dt / 2, t + dt / 2), d = f(th + c[0] * dt, om + c[1] * dt, t + dt);
    this.th += dt / 6 * (a[0] + 2 * b[0] + 2 * c[0] + d[0]); this.om += dt / 6 * (a[1] + 2 * b[1] + 2 * c[1] + d[1]); this.t += dt;
  }
}

/** Second-order (mass-spring-damper) follower: gives arms and heads inertia */
export class Spring3 {
  constructor(f = 3, z = .62) { this.k = (Math.PI * 2 * f) ** 2; this.d = 2 * z * Math.PI * 2 * f; this.x = null; this.v = V(); }
  step(target, dt) { if (!this.x) this.x = target.clone(); const a = target.clone().sub(this.x).multiplyScalar(this.k).addScaledVector(this.v, -this.d); this.v.addScaledVector(a, dt); this.x.addScaledVector(this.v, dt); return this.x; }
}

/** Rigid bodies (Rapier, deterministic) */
export class Rigid {
  constructor() { this.world = new RAPIER.World({ x: 0, y: -GRAV, z: 0 }); this.world.timestep = DT * 2; this.items = []; this.acc = 0; }
  fixed(desc, p = [0, 0, 0], q) { const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...p)); if (q) b.setRotation(q, true); return this.world.createCollider(desc.setFriction(.8), b); }
  trimesh(geo, p) { const i = geo.index ? new Uint32Array(geo.index.array) : new Uint32Array(geo.attributes.position.count).map((_, k) => k); return this.fixed(RAPIER.ColliderDesc.trimesh(new Float32Array(geo.attributes.position.array), i), p); }
  add(obj, desc, { p, r = [0, 0, 0], v = [0, 0, 0], w = [0, 0, 0], density = 700, friction = .6, bounce = .15, lin = .05, ang = .4, at = 0 }) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...r));
    const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...p).setRotation(q).setLinearDamping(lin).setAngularDamping(ang).setCcdEnabled(true));
    this.world.createCollider(desc.setDensity(density).setFriction(friction).setRestitution(bounce), b);
    const it = { obj, b, at, v, w, on: at <= 0 }; if (it.on) { b.setLinvel({ x: v[0], y: v[1], z: v[2] }, true); b.setAngvel({ x: w[0], y: w[1], z: w[2] }, true); } else b.setEnabled(false);
    this.items.push(it); return b;
  }
  step(dt, t) {
    this.acc += dt;
    for (const i of this.items) if (!i.on && t >= i.at) { i.on = true; i.b.setEnabled(true); i.b.setLinvel({ x: i.v[0], y: i.v[1], z: i.v[2] }, true); i.b.setAngvel({ x: i.w[0], y: i.w[1], z: i.w[2] }, true); }
    while (this.acc >= DT * 2 - 1e-9) { this.world.step(); this.acc -= DT * 2; }
  }
  sync() { for (const { obj, b, on } of this.items) { obj.visible = on; const t = b.translation(), q = b.rotation(); obj.position.set(t.x, t.y, t.z); obj.quaternion.set(q.x, q.y, q.z, q.w); } }
  free() { this.world.free(); }
}
export { RAPIER };
