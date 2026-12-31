// The Midnight Lamp: twelve shots. Times are seconds in the finished video.
import * as THREE from 'three';
import { V, M, mesh, cyl, group, clamp, lerp, ss, noise, SPEED } from './util.js';
import { light } from './sets.js';
import * as P from './places.js';
import { Vendor as Pip, Moss } from './people.js';
import { Mothwick, Glimm } from './critters.js';

const add = (a, b) => a.map((v, i) => v + b[i]);
/** baseline performance: lip sync from the voice track, idle drift, blinks */
function live(ctx, sp, r, seed, o = {}) {
  const m = ctx.mouth(sp, r), c = (r + seed * 1.37) % (2.7 + seed % 3 * .5), bl = c < .15 ? Math.abs(c - .075) / .075 : 1, e = { mouth: m, wide: ctx.wide(r), gaze: [.25 * noise(r * .9, seed), .2 * noise(r * .8, seed + 4)], ...o };
  e.head = add([.03 * noise(r * 1.2, seed) - m * .06, .08 * noise(r * .75, seed + 1), .035 * noise(r * .9, seed + 2)], o.head ?? [0, 0, 0]); e.lid = (o.lid ?? .88) * bl; e.lean = add([.012 * noise(r * .7, seed + 6), .03 * noise(r * .5, seed + 7), 0], o.lean ?? [0, 0, 0]);
  for (const k of ['L', 'R']) if (o[k]) e[k] = add(o[k], [.03 * noise(r * 1.1, seed + (k === 'L' ? 11 : 13)), .035 * noise(r * 1.3, seed + (k === 'L' ? 15 : 17)) + m * .05, .02 * noise(r, seed + 19)]); return e;
}
const at = (keys, r) => { let v = keys[0][1]; for (const [t, x] of keys) if (r >= t) v = x; return v; };
function shot(a, b, setup) {
  return { a, b, make(ctx) {
    const scene = new THREE.Scene(), q = { scene, actors: [], sims: [], post: {}, cam: {} }; setup(q, scene, ctx); const c = q.cam, k = new THREE.PerspectiveCamera(c.fov ?? 32, ctx.asp, .1, 60), t = V(), p0 = V(...c.p), p1 = V(...(c.p2 ?? c.p)), l0 = V(...c.l), l1 = V(...(c.l2 ?? c.l));
    return { scene, cam: k, post: q.post, pre: q.pre, over: q.over, free: () => q.sims.forEach(s => s.free?.()), step(r, dt, tt) { for (const A of q.actors) { A.st = A.act(Math.max(r, a), tt); A.move?.(A.c, r, tt); A.c.step(A.st, dt); } for (const s of q.sims) s.step?.(dt, tt, r); },
      draw(r, tt) { for (const A of q.actors) A.c.draw(A.st); for (const s of q.sims) s.draw?.(r, tt); const u = c.ease === false ? (r - a) / (b - a) : ss(0, 1, (r - a) / (b - a)), sh = c.shake ?? .006; k.position.lerpVectors(p0, p1, u).add(t.set(noise(tt * 1.4, 71) * sh, noise(tt * 1.7, 73) * sh, 0)); t.lerpVectors(l0, l1, u); k.up.set(Math.sin(c.roll ?? 0), Math.cos(c.roll ?? 0), 0); k.lookAt(t); k.updateMatrixWorld(); return { focus: k.position.distanceTo(t) - (q.fz ?? .3) }; } };
  } };
}
const cast = (q, C, act, { pos = [0, 0, 0], ry = 0, move } = {}) => { const c = new C().addTo(q.scene); c.root.position.set(...pos); c.root.rotation.y = ry; q.actors.push({ c, act, move }); return c; };
const moon = { env: 'dark', ei: 1.1, key: [-3, 5, 4], kc: '#b7c8ff', ki: 2, fill: [3, 2, 4], fc: '#ffb27a', fi: .7, rim: [2, 4, -4], rc: '#9fc0ff', ri: 2.6, hs: '#5a6aa8', hg: '#3a2a30', hi: .9 };
const inside = { ...moon, ei: .8, ki: 1.9, fi: 1.1, hi: 1.0 }, dockL = { ...moon, size: 4.2 };
const barrel = s => { const g = group([.35, 0, .2], s); mesh(cyl(.4, .4, .5, 32), M.std('#7a4a30', { roughness: .7 }), [0, .25, 0], null, g).scale.set(1, 1, 1); for (const y of [.09, .41]) mesh(cyl(.415, .415, .05, 36), M.metal('#5a5f68', { roughness: .5 }), [0, y, 0], null, g); };
const OPEN = { L: [.66, 1.25, .45], R: [-.66, 1.25, .45] }, CLASP = { L: [.13, 1.12, .5], R: [-.13, 1.1, .5] };

export const SHOTS = [
  // 1 the lighthouse goes dark
  shot(0, 4.2, (q, s, c) => { P.night(s, -18, 48, 7.5, [.76, .22]); q.sims.push(P.sea(s, { y: -.35 }), P.tower(s, { power: r => r < 3 ? 1 : r < 3.65 ? (Math.sin(r * 61) > .1 ? .85 : .08) : 0 })); light(s, c, { ...moon, size: 8, at: [0, 2, 0] }); q.cam = { fov: 40, p: [-1.6, 1.4, 16.5], p2: [-.6, 1.7, 14.6], l: [.2, 5.5, 0], l2: [.2, 5.3, 0] }; q.post = { exp: 1.25, ap: 0, bloom: .3 }; }),
  // 2 Lord Mothwick is not pleased
  shot(4.2, 8.4, (q, s, c) => { q.sims.push(P.parlour(s)); light(s, c, inside); cast(q, Mothwick, r => live(c, 'M', r, 3, r < 6.3 ? { ...CLASP, browL: .35, browR: .35, smile: .35, flap: .05 } : { ...OPEN, lid: 1, browL: -.5, browR: -.5, smile: .1, flap: .42, hz: 6, head: [-.05, 0, .05] }), { pos: [0, 0, -.35] }); q.cam = { fov: 35, p: [.35, 1.85, 4.9], p2: [.2, 1.85, 4.2], l: [0, 1.62, 0] }; q.post = { ap: .03, exp: 1.3, bloom: .25 }; }),
  // 3 Pip explains
  shot(8.4, 12.6, (q, s, c) => { q.sims.push(P.parlour(s)); light(s, c, { ...inside, ki: 2.6, fc: '#ffd9b8', fi: .8 }); cast(q, Pip, r => live(c, 'P', r, 5, r < 10.4 ? { L: [.42, 1.1, .5], R: [-.45, .98, .55], smile: .35, browL: .3, browR: .3 } : { L: [.4, 1.02, .55], R: [-.62, 1.38, .5], smile: .6, browY: .02, gaze: [-.7, .1], head: [0, -.25, .04] }), { pos: [0, .03, -.15] }); q.cam = { fov: 33, p: [-.3, 1.75, 4.5], p2: [-.22, 1.75, 4.1], l: [0, 1.52, 0] }; q.post = { ap: .03, exp: 1.3, bloom: .25 }; }),
  // 4 something glows in the water
  shot(12.6, 17.1, (q, s, c) => { const d = P.dock(s); q.sims.push(d); light(s, c, dockL); cast(q, Glimm, r => live(c, 'G', r, 7, { lid: .72, L: [.72, .62, .45], R: [-.72, .62, .45], smile: .5 }), { pos: [0, -2.6, -2.1], move: (g, r, t) => { g.root.position.y = lerp(-2.7, -.28, 1 - Math.exp(-Math.max(0, r - 12.8) * 1.9) * Math.cos(Math.max(0, r - 12.8) * 2.4)) + .05 * Math.sin(t * 1.7); } }); q.cam = { fov: 38, p: [.5, 1.7, 5.6], p2: [.2, 1.65, 4.6], l: [0, 1.15, -1.6] }; q.post = { ap: .015, exp: 1.3, bloom: .35 }; }),
  // 5 the offer
  shot(17.1, 21.1, (q, s, c) => { const d = P.dock(s); q.sims.push(d); light(s, c, { ...dockL, fill: [3, 1.6, 3], fc: '#8affe0', fi: 1.4 }); cast(q, Mothwick, r => live(c, 'M', r, 3, r < 19.2 ? { ...CLASP, smile: .8, browL: .2, browR: .2, flap: .1, head: [.08, .18, 0] } : { L: [.62, 1.4, .5], R: [-.3, 1.15, .5], smile: .85, lid: .95, flap: .28, hz: 4, head: [0, .22, -.06] }), { pos: [-.15, 0, 0], ry: .3 }); q.cam = { fov: 34, p: [.5, 1.7, 4.6], p2: [.4, 1.7, 4.2], l: [-.1, 1.55, 0] }; q.post = { ap: .02, exp: 1.3, bloom: .25 }; }),
  // 6 the price
  shot(21.1, 25.1, (q, s, c) => { const d = P.dock(s); q.sims.push(d); light(s, c, dockL); cast(q, Glimm, r => live(c, 'G', r, 7, { lid: r < 23 ? .62 : .95, L: [.6, .6, .5], R: r < 23 ? [-.6, .6, .5] : [-.72, 1.25, .35], smile: .6, head: [r < 23 ? .04 : -.08, -.12, 0] }), { pos: [0, .02, 0] }); q.cam = { fov: 35, p: [-.45, 1.45, 4.5], p2: [-.3, 1.42, 3.7], l: [0, 1.36, 0] }; q.post = { ap: .02, exp: 1.25, bloom: .3 }; }),
  // 7 building the sundae
  shot(25.1, 33.6, (q, s, c) => { q.sims.push(P.parlour(s, { candle: false }), P.sundae(s, { p: [.35, .94, .72], drop: .56 })); light(s, c, { ...inside, ki: 2.4, at: [0, 2.4, .3], size: 3.4 }); cast(q, Pip, r => live(c, 'P', r, 5, { L: [.42, 1.12, .42], R: [-.42, 1.05, .5], smile: .6, gaze: [.5, clamp((r - 26) * .3, -.3, 1)], head: [-clamp((r - 26) * .05, 0, .34), .3, 0], browY: .03 }), { pos: [-.62, .03, -.35] }); q.cam = { fov: 40, p: [.1, 1.75, 4.6], p2: [-.1, 2.65, 7.2], l: [0, 1.5, .4], l2: [.05, 2.45, .4] }; q.post = { ap: .012, exp: 1.3 }; q.pre = .1; }),
  // 8 Moss has concerns
  shot(33.6, 36.6, (q, s, c) => { const d = P.dock(s); q.sims.push(d); light(s, c, { ...dockL, ki: 3.4, fi: 1.9, ri: 4, hi: 1.7, ei: 1.5 }); cast(q, Moss, r => live(c, 'O', r, 8, { L: [.5, .95, .5], R: r > 34.6 ? [-.35, 1.5, .55] : [-.6, .7, .4], smile: .4, browL: .4, browR: -.1, gaze: [.4, r < 35.4 ? .9 : -.1], head: [r < 35.4 ? -.2 : .06, .15, 0] })); q.cam = { fov: 34, p: [.4, 1.7, 4.9], p2: [.3, 1.75, 4.3], l: [0, 1.6, 0] }; q.post = { ap: .02, exp: 1.7 }; }),
  // 9 the wind picks up
  shot(36.6, 41.4, (q, s, c) => { const d = P.dock(s); barrel(s); q.sims.push(d, P.sundae(s, { p: [.35, .5, .2], floor: 0, kick: [[.75, .3], [1.25, -.5], [1.75, -.85]], head: [-1.0, 1.22, .05, .62] })); light(s, c, { ...dockL, at: [0, 1.6, 0] }); cast(q, Glimm, r => live(c, 'G', r, 7, { lid: 1, mouth: r > 38.4 ? .75 : .15, gaze: [.5, r < 39 ? .8 : 0], L: r > 38.3 ? [.7, 1.2, .4] : [.6, .6, .45], R: r > 38.3 ? [-.7, 1.2, .4] : [-.6, .6, .45], head: [r < 39 ? -.12 : 0, .25, 0], snap: 1.6 }), { pos: [-1.0, 0, 0] }); cast(q, Mothwick, r => live(c, 'M', r, 3, { ...(r > 38 ? { L: [.6, 1.75, .3], R: [-.6, 1.75, .3], flap: .55, hz: 7 } : { ...CLASP, flap: .08 }), lid: 1, browL: .5, browR: .5, smile: r < 38 ? .7 : 0, gaze: [-.5, .4], head: [-.08, -.3, 0], snap: 1.6 }), { pos: [1.55, 0, -.45], ry: -.35 }); q.cam = { fov: 43, p: [.1, 1.5, 7.9], p2: [0, 1.45, 7.0], l: [.1, 1.75, 0], l2: [0, 1.35, 0], shake: .014 }; q.post = { ap: .01, exp: 1.35, bloom: .25 }; }),
  // 10 the verdict
  shot(41.4, 45.4, (q, s, c) => { const d = P.dock(s); q.sims.push(d); light(s, c, dockL); const g = cast(q, Glimm, r => live(c, 'G', r, 7, { lid: r < 42.6 ? .3 : r < 43.6 ? .85 : .7, smile: 1, glow: lerp(.15, 1.5, ss(43.2, 44.2, r)), L: [.55, .62, .5], R: [-.55, .62, .5], head: [r < 42.6 ? .1 : -.04, .06, 0] }), { pos: [0, .02, 0] }); [[-.22, .5, -.02, .28, 1, .95], [.43, .3, -.05, -.75, 3, .7], [-.5, .12, .05, 1.1, 0, .55]].forEach(([x, y, z, rz, i, k]) => { const m = P.scoop(g.head, i); m.position.set(x, y, z); m.rotation.set(.1, i, rz); m.scale.setScalar(k); }); const ch = P.cherry(g.head); ch.position.set(-.27, .74, .02); q.cam = { fov: 35, p: [.35, 1.5, 4.3], p2: [.2, 1.48, 3.6], l: [0, 1.42, 0] }; q.post = { ap: .02, exp: 1.25, bloom: .35 }; }),
  // 11 the party
  shot(45.4, 49.6, (q, s, c) => { q.sims.push(P.lampRoom(s)); light(s, c, { ...moon, ki: 2.2, fc: '#8affe0', fi: 1.2, size: 3.6 }); const bop = (r, k) => Math.abs(Math.sin((r - 45.4) * Math.PI * 1.75)) * k; cast(q, Glimm, r => live(c, 'G', r, 7, { glow: 1.4, smile: 1, mouth: .35 + .2 * Math.sin(r * 9), L: [.7, 1.05, .3], R: [-.7, 1.05, .3], head: [0, .1, .1 * Math.sin((r - 45.4) * 5.5)] }), { pos: [.82, 0, -.3], ry: -.2, move: (g, r) => { g.root.position.y = bop(r, .1); } }); cast(q, Mothwick, r => live(c, 'M', r, 3, { L: [.62, 1.72 + .12 * Math.sin(r * 11), .3], R: [-.62, 1.72 - .12 * Math.sin(r * 11), .3], flap: .6, hz: 3.5, smile: 1, lid: .95, head: [-.05, .12, .12 * Math.sin((r - 45.4) * 5.5)] }), { pos: [-.72, 0, .1], ry: .2, move: (g, r) => { g.root.position.y = .1 + bop(r + .28, .2); } }); q.cam = { fov: 40, p: [-.2, 1.7, 6.7], p2: [0, 1.75, 6.0], l: [0, 1.62, 0] }; q.post = { ap: .014, exp: 1.3, bloom: .35 }; }),
  // 12 light restored
  shot(49.6, 53, (q, s, c) => { P.night(s, -18, 48, 7.5, [.76, .22]); q.sims.push(P.sea(s, { y: -.35 }), P.tower(s, { color: '#7dffdc', power: r => ss(49.6, 50.1, r) })); light(s, c, { ...moon, size: 8, at: [0, 2, 0] }); q.cam = { fov: 40, p: [-.6, 1.7, 14.6], p2: [-1.6, 1.4, 17], l: [.2, 5.3, 0], l2: [.2, 5.5, 0] }; q.post = { exp: 1.25, ap: 0, bloom: .3 }; q.over = (g, W, H, r) => { const u = W / 1080, o = clamp((r - 50.6) / .5) * clamp((53 - r) / .4); g.save(); g.globalAlpha = o; g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 30 * u; g.fillStyle = '#d9fff2'; g.font = `${130 * u}px Anton`; g.fillText('THE END', W / 2, 330 * u); g.restore(); }; }),
];
