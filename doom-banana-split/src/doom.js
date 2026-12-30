import * as THREE from 'three';
import { V, M, mesh, rbox, box, sph, cyl, group, inst, rng, clamp, lerp, ss, ctex, gr, rep, TAU, noise } from './util.js';
import { Rope, Cloth } from './physics.js';
import { Rig } from './characters.js';

const GRAVK = 9.81 / .3, _a = V(), ga = (x, s) => Math.exp(-((x / s) ** 2));

/* ---------------------------------------------------------------- the mask, sculpted as a height field z = H(x, y) */
const keys = (t, K) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [a, p] = K[i - 1], [b, q] = K[i], u = (t - a) / (b - a); return lerp(p, q, u * u * (3 - 2 * u)); } return K.at(-1)[1]; };
const half = y => keys(y, [[-.62, .17], [-.55, .235], [-.42, .3], [-.22, .352], [.02, .385], [.2, .385], [.4, .34], [.52, .255], [.58, .16], [.61, .05]]);
const browY = x => .122 + .075 * x;                     // underside of the stern, level brow
export function H(px, y) {
  const x = Math.abs(px); let z = .45 - .33 * Math.pow(x / .4, 2.6) - .20 * Math.pow(clamp((y - .16) / .44), 2) - .09 * Math.pow(clamp((-y - .3) / .32), 2);
  const b = y - browY(x) - .012, bx = ss(.0, .05, x) * (1 - ss(.31, .4, x)); z += .062 * bx * (b > 0 ? ga(b, .075) : ga(b, .017));   // brow shelf, sharp underneath
  z += .014 * ga(x, .04) * ga(y - .16, .07);                                                                          // bridge between the brows
  z -= .052 * ga(x - .2, .125) * ga(y - .045, .066);                                                                 // eye sockets
  const t = clamp((.13 - y) / .27), w = lerp(.034, .074, t), up = ss(.17, .1, y), dn = ss(-.178, -.142, y); z += lerp(.028, .126, Math.pow(t, 1.25)) * up * dn * Math.min(1, Math.max(0, 1 - x / w) * 1.75); // nose wedge
  z += .046 * ga(x - .27, .1) * ga(y + .075 - .16 * (x - .27), .052);                                                // cheekbones
  z -= .042 * ga(x - .27, .075) * ga(y + .27, .1);                                                                   // hollow cheeks
  const fold = x - (.105 + (-.13 - y) * .55); z -= .017 * ga(fold, .016) * ss(-.12, -.17, y) * ss(-.42, -.33, y);      // folds from nose to jaw
  z += .036 * ga(x, .19) * ga(y + .285, .085); z -= .022 * ga(x, .15) * ga(y + .405, .024);                              // muzzle, crease under the lip
  z += .05 * ga(x, .115) * ga(y + .5, .07) - .012 * ga(x, .012) * ga(y + .52, .05);                                    // chin
  return z;
}
const EYE = [[.092, .086], [.2, .1], [.306, .106], [.314, .058], [.294, .016], [.2, .002], [.112, .018]], MOUTH = [[-.150, -.284], [0, -.280], [.150, -.284], [.158, -.322], [0, -.322], [-.158, -.322]];
const cut = x => { x = Math.abs(x); return x < .158 ? -.322 : lerp(-.322, -.235, clamp((x - .158) / .22)); };  // jaw seam
const dense = (P, n = 9) => P.flatMap((p, i) => { const q = P[(i + 1) % P.length]; return Array.from({ length: n }, (_, k) => [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); });
const mir = P => P.map(p => [-p[0], p[1]]).reverse();
let maskGeo, alphaUp, alphaJaw;
function maskParts() {
  if (maskGeo) return; const A = 110, K = 170, P = [], U = [], I = []; for (let j = 0; j <= K; j++) for (let i = 0; i <= A; i++) { const y = lerp(-.62, .61, j / K), u = i / A * 2 - 1, x = u * half(y); P.push(x, y, H(x, y)); U.push(x + .5, (y + .65) / 1.3); }
  for (let j = 0; j < K; j++) for (let i = 0; i < A; i++) { const p = j * (A + 1) + i, q = p + A + 1; I.push(p, p + 1, q, p + 1, q + 1, q); }
  maskGeo = new THREE.BufferGeometry(); maskGeo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); maskGeo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); maskGeo.setIndex(I); maskGeo.computeVertexNormals();
  const S = 1536, poly = (g, L, c) => { g.fillStyle = c; g.beginPath(); L.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo']((x + .5) * S, (1 - (y + .65) / 1.3) * S)); g.closePath(); g.fill(); };
  const line = Array.from({ length: 81 }, (_, i) => { const x = (i / 80 - .5); return [x, cut(x)]; });
  const mk = up => ctex(S, S, g => { poly(g, [[-.5, -.65], [.5, -.65], [.5, .65], [-.5, .65]], up ? '#fff' : '#000'); poly(g, [...line, [.5, -.65], [-.5, -.65]], up ? '#000' : '#fff'); poly(g, MOUTH, '#000'); if (up) { poly(g, EYE, '#000'); poly(g, mir(EYE), '#000'); } }, { srgb: false, wrap: false });
  alphaUp = mk(true); alphaJaw = mk(false);
}
/** plate thickness: a wall going inwards from an edge that follows the mask surface */
function wall(L, d, closed = true) { const P = [], I = [], n = L.length; L.forEach(([x, y]) => { const z = H(x, y); P.push(x, y, z + .001, x * .985, y, z - d); }); for (let i = 0; i < (closed ? n : n - 1); i++) { const a = i * 2, b = ((i + 1) % n) * 2; I.push(a, b, a + 1, b, b + 1, a + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((_, i) => i % 3 ? [] : [P[i], P[i + 1]]), 2)); g.setIndex(I); g.computeVertexNormals(); return g; }
const bead = (L, r, closed = true, lift = 0) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L.map(([x, y]) => V(x, y, H(x, y) + lift)), closed, 'catmullrom', .1), L.length * 2, r, 7, closed);
const lathe = (P, seg = 32) => new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), seg);

let irisTex; const iris = () => irisTex ??= ctex(1024, 512, (g, w, h) => { // equirect eyeball, iris at u = .25 (+z)
  g.fillStyle = '#cdc3b4'; g.fillRect(0, 0, w, h); const r = rng(5), cx = w * .25, cy = h / 2; g.strokeStyle = 'rgba(170,60,50,.28)'; for (let i = 0; i < 46; i++) { const a = r() * TAU; g.lineWidth = .6 + r() * 1.4; g.beginPath(); g.moveTo(cx + Math.cos(a) * 190, cy + Math.sin(a) * 190); g.quadraticCurveTo(cx + Math.cos(a + .2) * 140, cy + Math.sin(a + .2) * 140, cx + Math.cos(a + r() * .3) * 96, cy + Math.sin(a + r() * .3) * 96); g.stroke(); }
  const d = g.createRadialGradient(cx, cy, 0, cx, cy, 66); d.addColorStop(0, '#050404'); d.addColorStop(.40, '#050404'); d.addColorStop(.46, '#7b4a22'); d.addColorStop(.75, '#8a5527'); d.addColorStop(.93, '#2a170b'); d.addColorStop(1, '#1a100a'); g.fillStyle = d; g.beginPath(); g.arc(cx, cy, 66, 0, TAU); g.fill();
  for (let i = 0; i < 90; i++) { const a = r() * TAU; g.strokeStyle = r() > .5 ? 'rgba(210,150,80,.35)' : 'rgba(40,20,8,.4)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32); g.lineTo(cx + Math.cos(a) * 58, cy + Math.sin(a) * 58); g.stroke(); } });

/** cross-section tables for the tunic: [y, half width, half depth] */
const TW = [[.2, .5], [.45, .47], [.68, .415], [.76, .405], [1, .45], [1.22, .51], [1.38, .5], [1.5, .34], [1.58, .2]], TD = [[.2, .36], [.45, .325], [.68, .262], [.76, .258], [1, .292], [1.22, .325], [1.38, .3], [1.5, .23], [1.58, .16]];
const tunic = (th, y) => { const c = Math.cos(th), s = Math.sin(th), e = .78, f = v => Math.sign(v) * Math.pow(Math.abs(v), e), k = ss(.66, .25, y); const pleat = .022 * k * (Math.sin(th * 15) + .5 * Math.sin(th * 23 + 1)), crease = (y > .74 ? .007 : 0) * Math.sin((y - .7) * 22 + Math.sin(th * 3) * 2.2) * (1 - ss(1.05, 1.35, y)); return [f(s) * (keys(y, TW) + pleat + crease), y, f(c) * (keys(y, TD) + pleat + crease)]; };

export class Doom extends Rig {
  constructor({ cape = true } = {}) {
    super(); maskParts(); this.spec = { hip: 0, L: [.82, .72, .3], R: [-.82, .72, .3] };
    const steel = M.metal('#aeb6c2', { roughness: .5, metalness: .82 }), plate = M.metal('#9ba4b1', { roughness: .52, metalness: .82, side: 2 }), dkst = M.metal('#5c6067', { roughness: .55 }), gold = M.metal('#d2a548', { roughness: .42, metalness: .95 }), rivet = M.metal('#c2c6cc', { roughness: .5 }), black = M.std('#050506', { roughness: .9 }), leather = M.leather('#3a2517'), dark = M.leather('#191715');
    const green = M.cloth('#245430'), hoodM = M.cloth('#1b4526'), greenD = M.cloth('#0f2a16'), trim = M.cloth('#143a1d');
    const B = this.body, rv = [];
    // armoured legs
    for (const s of [-1, 1]) { const L = group([s * .235, 0, 0], this.root); mesh(cyl(.17, .15, .34), dark, [0, .42, 0], null, L); const gv = mesh(lathe([[.15, .06], [.17, .1], [.185, .22], [.2, .32], [.215, .345], [.2, .36]]), plate, null, null, L); gv.scale.z = 1.1; const kn = mesh(sph(.155), steel, [0, .4, .05], null, L); kn.scale.set(1.1, .75, 1); mesh(new THREE.TorusGeometry(.19, .014, 8, 32), rivet, [0, .2, 0], [Math.PI / 2, 0, 0], L);
      const ft = mesh(sph(.2, 28, 16), steel, [0, .055, .1], null, L); ft.scale.set(.92, .52, 1.5); mesh(rbox(.32, .045, .5, .02), dark, [0, .023, .09], null, L); for (let k = 0; k < 3; k++) { const b = mesh(new THREE.TorusGeometry(.176 - k * .012, .013, 8, 24, Math.PI), plate, [0, .06, .13 + k * .075], null, L); b.scale.y = .62; } }
    // tunic: one surface, pleated below the belt and swung by the flap physics
    this.flaps = Array.from({ length: 7 }, (_, i) => ({ a: 0, v: 0, ph: i }));
    { const A = 120, K = 58, P = [], U = [], I = []; for (let j = 0; j <= K; j++) for (let i = 0; i <= A; i++) { P.push(...tunic(i / A * TAU, lerp(.2, 1.58, j / K))); U.push(i / A * 5, j / K * 2); } for (let j = 0; j < K; j++) for (let i = 0; i < A; i++) { const p = j * (A + 1) + i, q = p + A + 1; I.push(p, p + 1, q, p + 1, q + 1, q); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); this.skirt = { g, rest: P, n: (A + 1) * 21 }; const m = mesh(g, green, null, null, B); m.frustumCulled = false; }
    // front placket, belt, buckle and holster
    { const L = []; for (let k = 0; k <= 24; k++) { const y = lerp(.76, 1.45, k / 24); L.push(V(0, y, tunic(0, y)[2] + .004)); } mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L), 40, .009, 6), trim, null, null, B); }
    const belt = (y, r, h, mat, k = 1.03) => { const g = lathe([[1, -h / 2], [1 + r, -h / 2 + .012], [1 + r, h / 2 - .012], [1, h / 2]], 72), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const th = Math.atan2(a.getX(i), a.getZ(i)), R = Math.hypot(a.getX(i), a.getZ(i)), t = tunic(th, y); a.setXYZ(i, t[0] * k * R, a.getY(i) + y, t[2] * k * R); } g.computeVertexNormals(); return mesh(g, mat, null, null, B); };
    belt(.71, .035, .115, leather, 1.02); belt(.762, .05, .012, dark, 1.02); belt(.658, .05, .012, dark, 1.02);
    mesh(rbox(.2, .15, .04, .02), gold, [0, .71, .285], null, B); mesh(rbox(.125, .08, .05, .01), leather, [0, .71, .287], null, B); mesh(rbox(.022, .1, .055, .008), gold, [.015, .71, .292], null, B); for (const x of [-.31, -.24, -.17, .17, .24, .31]) rv.push({ p: [x, .71, tunic(Math.asin(clamp(x / .43)), .71)[2] + .028] });
    { const h = group([-.39, .55, .2], B); h.rotation.set(-.1, -.7, .08); mesh(rbox(.14, .27, .075, .03), leather, null, null, h); mesh(rbox(.15, .1, .085, .025), dark, [0, .09, .004], null, h); mesh(sph(.014), gold, [0, .07, .05], null, h); const p = group([.38, .59, .21], B); p.rotation.set(-.08, .7, 0); mesh(rbox(.17, .16, .08, .025), leather, null, null, p); mesh(rbox(.18, .07, .09, .02), dark, [0, .05, .004], null, p); mesh(sph(.012), gold, [0, .03, .052], null, p); }
    // cloak: layered folds wrapped over the shoulders
    const wrap = (r0, r1, y0, y1, mat, amp, seed, zk = .64) => { const n = 120, m = 16, P = [], U = [], I = [], r = rng(seed), ph = [r() * 6, r() * 6, r() * 6]; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const th = i / n * TAU, u = j / m, f = Math.max(0, Math.cos(th)), fold = amp * u * (Math.sin(th * 11 + ph[0] + u * 2) * .6 + Math.sin(th * 17 + ph[1] - u * 3) * .4 + .5 * Math.sin(th * 5 + ph[2])); const R = lerp(r0, r1, Math.pow(u, .85)) + fold; const roll = u > .93 ? (u - .93) * .25 : 0; P.push(Math.sin(th) * R * 1.04, lerp(y0, y1, Math.pow(u, 1.5)) + .035 * Math.sin(u * 3.1) + fold * .35 - .06 * Math.pow(f, 4) * u - roll, Math.cos(th) * R * zk + .03 - roll * Math.cos(th)); U.push(i / n * 6, u * 1.5); }
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = i * (m + 1) + j, q = p + m + 1; I.push(p, p + 1, q, q, p + 1, q + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return mesh(g, mat, null, null, B); };
    wrap(.26, .655, 1.65, 1.35, hoodM, .04, 4, .66); wrap(.24, .49, 1.7, 1.49, hoodM, .045, 9, .72); mesh(cyl(.2, .25, .3), greenD, [0, 1.56, .02], null, B);
    // gold clasps
    this.disc = []; for (const s of [-1, 1]) { const g = group([s * .4, 1.405, .37], B); g.rotation.y = s * .2; mesh(cyl(.118, .125, .035, 48), gold, null, [Math.PI / 2, 0, 0], g); mesh(new THREE.TorusGeometry(.108, .013, 12, 48), gold, [0, 0, .02], null, g); mesh(new THREE.TorusGeometry(.066, .008, 10, 40), gold, [0, 0, .021], null, g); const c = mesh(sph(.045), gold, [0, 0, .014], null, g); c.scale.z = .5; inst(sph(.009, 10, 8), rivet, Array.from({ length: 12 }, (_, k) => ({ p: [Math.cos(k * TAU / 12) * .087, Math.sin(k * TAU / 12) * .087, .02] })), g, false); this.disc.push(g); }
    // head
    const Hd = this.head = group([0, 1.6, .02], B), FG = group([0, .345, .045], Hd); FG.scale.setScalar(.735);
    const face = am => new THREE.MeshStandardMaterial({ color: '#a9b5c6', metalness: .74, roughness: .5, roughnessMap: rep(gr('metal'), 2), bumpMap: rep(gr('metal'), 2), bumpScale: 1, alphaMap: am, alphaTest: .5, side: 2 }), edge = M.metal('#c4c8cf', { roughness: .4, side: 2 }), inner = M.metal('#4a4e55', { roughness: .6, side: 2 });
    mesh(maskGeo, face(alphaUp), null, null, FG); const vd = mesh(sph(1, 32, 20), black, [0, -.02, -.06], null, FG); vd.scale.set(.35, .56, .36); mesh(box(.325, .12, .02), black, [0, -.32, H(0, -.3) - .15], null, FG);
    for (const E of [EYE, mir(EYE)]) { const L = dense(E); mesh(wall(L, .055), inner, null, null, FG); mesh(bead(L, .0075), edge, null, null, FG); }
    const X = Array.from({ length: 41 }, (_, i) => lerp(-.325, .325, i / 40)), seam = X.map(x => [x, cut(x)]), lip = dense(MOUTH.slice(0, 3), 9).slice(0, 19); mesh(bead(lip, .009, false), edge, null, null, FG); mesh(wall(lip, .05, false), inner, null, null, FG);
    // voice grille: thin dark bars deep inside the mouth slit
    for (let i = 0; i < 13; i++) { const x = (i - 6) * .024; mesh(box(.007, .115, .012), dkst, [x, -.322, H(x, -.30) - .062], null, FG).castShadow = false; }
    const jaw = this.jaw = group([0, 0, 0], FG); mesh(maskGeo, face(alphaJaw), null, null, jaw); mesh(bead(seam, .0045, false, -.001), M.std('#17181b', { roughness: .8 }), null, null, jaw).castShadow = false; mesh(wall(seam, .05, false), inner, null, null, jaw);
    // panel seams and rivets
    const sm = M.std('#17181b', { roughness: .8 }); for (const s of [-1, 1]) { mesh(bead(Array.from({ length: 22 }, (_, i) => { const y = lerp(-.2, .5, i / 21); return [s * half(y) * .87, y]; }), .0042, false, -.001), sm, null, null, FG).castShadow = false; mesh(bead(Array.from({ length: 12 }, (_, i) => [s * lerp(.335, .1, i / 11), .315 + .05 * Math.sin(i / 11 * 1.57)]), .0036, false, -.001), sm, null, null, FG).castShadow = false; mesh(bead(Array.from({ length: 10 }, (_, i) => { const y = lerp(-.35, -.575, i / 9); return [s * lerp(.2, .115, i / 9), y]; }), .004, false, -.001), sm, null, null, jaw).castShadow = false; }
    const pr = [], pj = []; for (const s of [-1, 1]) { for (const y of [-.12, .0, .12, .24, .36, .46]) { const x = s * half(y) * .94; pr.push({ p: [x, y, H(x, y) + .001] }); } for (const x of [.09, .2]) pr.push({ p: [s * x, .405, H(x, .405)] }); for (const y of [-.36, -.45, -.54]) { const x = s * half(y) * .87; pj.push({ p: [x, y, H(x, y) + .001] }); } } inst(sph(.0125, 12, 8), rivet, pr, FG); inst(sph(.0125, 12, 8), rivet, pj, jaw);
    // human eyes behind the slots
    const skin = M.std('#3b2418', { roughness: .8 }), ball = new THREE.MeshPhysicalMaterial({ map: iris(), roughness: .25, clearcoat: 1, clearcoatRoughness: .06, emissive: '#ffffff', emissiveMap: iris(), emissiveIntensity: .2 });
    this.eyes = [-1, 1].map(s => { const g = group([s * .2, .056, H(.2, .056) - .155], FG); g.rotation.y = s * .6; const p = group(null, g); mesh(sph(.112, 40, 28), ball, null, null, p).castShadow = false; mesh(sph(.0105, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff' }), [.02 - s * .05, .022, .1035], null, g).castShadow = false;
      const lid = group([0, .06, .118], g); mesh(rbox(.222, .1, .014, .006), skin, [-s * .008, .05, -.004], null, lid).castShadow = false; const low = mesh(rbox(.222, .08, .014, .006), skin, [-s * .008, -.1, .110], [0, 0, s * .06], g); low.castShadow = false; return { p, lid, low, s }; });
    // hood: deep, peaked, draped over the brow
    const hood = (inset, back) => { const g = new THREE.BufferGeometry(), P = [], U = [], I = [], A = 72, K = 26; for (let i = 0; i <= A; i++) { const th = lerp(-2.45, 2.45, i / A), c = Math.cos(th), s = Math.sin(th), top = Math.max(0, c); for (let j = 0; j <= K; j++) { const v = j / K, k = Math.pow(1 - Math.pow(v, 2.7), .5), peak = .05 * ga(th, .34) * (1 - v * .5), side = 1 - top, fold = (.016 * Math.sin(th * 7 + v * 5) + .009 * Math.sin(th * 13 - v * 8)) * (.35 + side) * ss(0, .25, v) * (1 - v * .5), w = 1 + .22 * Math.max(0, -c);
        P.push((.372 - inset + fold + .02 * v) * s * w * k, .03 + (.44 - inset + fold) * c * (c < 0 ? 1.18 : 1) * k + peak, .34 + .15 * Math.pow(top, 1.5) - .15 * Math.max(0, -c) - v * .86 + .02 * Math.sin(th * 3)); U.push(i / A * 4, v * 2); } }
      for (let i = 0; i < A; i++) for (let j = 0; j < K; j++) { const p = i * (K + 1) + j, q = p + K + 1; I.push(p, q, p + 1, q, q + 1, p + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return { g, P, K, A }; };
    const HG = group([0, .36, 0], Hd), h1 = hood(0), h2 = hood(.04); mesh(h1.g, hoodM, null, null, HG); mesh(h2.g, greenD, [0, 0, -.008], null, HG);
    const rim = []; for (let i = 0; i <= h1.A; i++) { const o = i * (h1.K + 1) * 3; rim.push(V(h1.P[o] * .955, .03 + (h1.P[o + 1] - .03) * .958, h1.P[o + 2] + .004)); } mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim), 120, .024, 12), hoodM, null, null, HG);
    // layered plate arms
    const cuff = lathe([[.105, -.5], [.118, -.47], [.128, -.36], [.15, -.22], [.18, -.1], [.205, -.045], [.212, -.03], [.2, -.022]], 40), band = lathe([[.15, -.055], [.166, -.05], [.17, -.02], [.158, .04], [.146, .05]], 36);
    const arm = s => { const S = V(s * .6, 1.4, 0), up = group(null, B), fore = group(null, B); mesh(cyl(.13, .12, .46), dark, [0, -.2, 0], null, up); for (let k = 0; k < 4; k++) { const b = mesh(band, plate, [0, -.06 - k * .085, 0], null, up); b.scale.setScalar(1.06 - k * .035); }
      const el = mesh(sph(.135), steel, [0, -.005, -.02], null, fore); el.scale.set(1.05, .95, 1.15); mesh(cuff, plate, null, null, fore); mesh(new THREE.TorusGeometry(.208, .012, 10, 44), rivet, [0, -.03, 0], [Math.PI / 2, 0, 0], fore); mesh(new THREE.TorusGeometry(.134, .009, 10, 40), dkst, [0, -.32, 0], [Math.PI / 2, 0, 0], fore); mesh(new THREE.TorusGeometry(.122, .013, 10, 40), rivet, [0, -.47, 0], [Math.PI / 2, 0, 0], fore);
      inst(sph(.0115, 10, 8), rivet, Array.from({ length: 14 }, (_, k) => ({ p: [Math.cos(k * TAU / 14) * .193, -.085, Math.sin(k * TAU / 14) * .193] })), fore, false); for (const q of [-1, 0, 1]) { const f = mesh(rbox(.012, .26, .02, .004), steel, [Math.sin(q * .7) * .152, -.23, Math.cos(q * .7) * .152], [.19 * Math.cos(q * .7), 0, -.19 * Math.sin(q * .7)], fore); f.castShadow = false; }
      // gauntlet hand, curled
      const h = group([0, -.6, 0], fore); mesh(cyl(.1, .108, .08, 28), dark, [0, .07, 0], null, h); mesh(rbox(.235, .19, .15, .05), steel, [0, -.03, .005], null, h); for (let k = 0; k < 3; k++) mesh(rbox(.225 - k * .008, .06, .05, .015), plate, [0, .035 - k * .05, .078], [-.14, 0, 0], h);
      for (let k = 0; k < 4; k++) { const x = (k - 1.5) * .058, L = 1 - Math.abs(k - 1.4) * .07; mesh(sph(.034), steel, [x, -.125, .055], null, h); const f1 = group([x, -.13, .05], h); f1.rotation.x = -1.15; mesh(rbox(.05, .105 * L, .054, .018), plate, [0, -.05 * L, 0], null, f1); const f2 = group([0, -.1 * L, 0], f1); f2.rotation.x = 1.75; f2.scale.z = 1; mesh(sph(.028), steel, null, null, f2); f2.rotation.x = 1.6; mesh(rbox(.047, .09 * L, .05, .018), steel, [0, -.045 * L, 0], null, f2); const f3 = group([0, -.085 * L, 0], f2); f3.rotation.x = 1.2; mesh(rbox(.043, .07 * L, .045, .018), plate, [0, -.032 * L, 0], null, f3); }
      const th = group([-s * .125, -.03, .05], h); th.rotation.set(-.75, 0, s * .28); mesh(sph(.038), steel, null, null, th); mesh(rbox(.056, .11, .06, .022), plate, [0, -.055, 0], null, th); const t2 = group([0, -.11, 0], th); t2.rotation.set(-.1, 0, s * .85); mesh(rbox(.05, .085, .054, .02), steel, [0, -.035, 0], null, t2);
      // pauldron: nested domes
      const pad = group([s * .655, 1.45, -.005], B); pad.rotation.z = -s * .42; for (let k = 0; k < 4; k++) { const d = mesh(new THREE.SphereGeometry(1, 40, 14, 0, TAU, 0, 1.25), k % 2 ? plate : steel, [s * k * .012, .02 - k * .062, 0], [0, 0, -s * k * .09], pad); d.scale.set(.215 + k * .012, .15, .235 + k * .012); const c = Math.sin(1.25); const e = mesh(new THREE.TorusGeometry(1, .035, 8, 48), rivet, [0, Math.cos(1.25), 0], [Math.PI / 2, 0, 0], d); e.scale.set(c, c, 1); }
      return { S, a: .4, b: .42, pole: V(s * .55, -.9, -.35), hint: V(0, .3, 1), up, fore, pad }; };
    this.aL = arm(1); this.aR = arm(-1); this.grip = { L: group([0, -.7, 0], this.aL.fore), R: group([0, -.7, 0], this.aR.fore) };
    inst(sph(.013, 10, 8), gold, rv, B, false);
    // chain (physics)
    const inv = new THREE.Matrix4(); this.links = new THREE.InstancedMesh(new THREE.TorusGeometry(.022, .0068, 8, 16), gold, 23); this.links.castShadow = true; this.links.frustumCulled = false; this.world.add(this.links);
    this.chain = new Rope(17, .76, { drag: .9, collide: p => { p.applyMatrix4(inv); let z = tunic(Math.asin(clamp(p.x / .5, -1, 1)), Math.min(p.y, 1.36))[2] + .028; const c = Math.sqrt(Math.max(0, 1 - (p.x / .68) ** 2)) * .455 + .062; z = lerp(z, Math.max(z, c), ss(1.25, 1.31, p.y)); if (p.z < z) p.z = z; p.applyMatrix4(B.matrixWorld); } });
    if (cape) { this.cape = new Cloth(15, 14, 1.24, 1.4, M.cloth('#1b4526')); this.world.add(this.cape.mesh); }
    const iv = V(), pl = V(), windV = V(); let prevY = null;
    this.phys = (dt, st) => {
      inv.copy(B.matrixWorld).invert(); const A = V(-.335, 1.4, .45).applyMatrix4(B.matrixWorld), C = V(.335, 1.4, .45).applyMatrix4(B.matrixWorld); this.chain.step(A, C, dt);
      const vy = prevY === null ? 0 : (A.y - prevY) / dt; prevY = A.y;
      for (const f of this.flaps) { const drive = -this.ln.x * 1.0 + .05 * noise(this.t * 1.3, f.ph) - vy * .08; f.v += (-GRAVK * (f.a - drive) - 3.2 * f.v) * dt; f.a += f.v * dt; }
      if (this.cape) { const w = st.wind ?? 1; this.cape.step(u => pl.set(lerp(-.6, .6, u), 1.47 - .05 * Math.sin(u * Math.PI), -.3 - .06 * Math.sin(u * Math.PI)).applyMatrix4(B.matrixWorld).clone(), dt, p => windV.set(w * (.5 + .7 * noise(this.t * .9 + p.y, 3)), .1, w * (-.55 + .7 * noise(this.t * .7 + p.x, 5))), p => { iv.copy(p).applyMatrix4(inv); if (iv.z > -.36 && Math.abs(iv.x) < .62 && iv.y > .3) { iv.z = -.36; p.copy(iv.applyMatrix4(B.matrixWorld)); } if (p.y < .02) p.y = .02; }); }
    };
  }
  draw(st) {
    const o = st.mouth ?? 0; this.jaw.position.y = -o * .062; this.jaw.rotation.x = o * .05; const br = st.brow ?? .5, lid = st.lid ?? .75, [gx, gy] = st.gaze ?? [0, 0], wd = st.wideEye ?? 0;
    for (const e of this.eyes) { e.p.rotation.set(-gy * .28 + .02, gx * .42 - e.s * .6, 0); e.lid.position.y = lerp(-.05, .043, lid) + wd * .012; e.lid.rotation.z = e.s * lerp(-.03, .10, br); e.low.position.y = lerp(-.062, -.082, lid) - wd * .006; }
    { const { g, rest, n } = this.skirt, a = g.attributes.position; for (let i = 0; i < n; i++) { const x = rest[i * 3], y = rest[i * 3 + 1], z = rest[i * 3 + 2], d = Math.max(0, .66 - y), u = clamp((x / 1.06 + .5) * 6, 0, 5.999), k = u | 0, f = u - k, an = lerp(this.flaps[k].a, this.flaps[k + 1].a, f); a.setXYZ(i, x, y, z + (z > 0 ? 1 : -.4) * Math.max(-.12, -an * .9) * d * -1 + (z > 0 ? an * .35 * d : 0)); } a.needsUpdate = true; g.computeVertexNormals(); }
    const P = this.chain.p, n = this.links.count, q = new THREE.Object3D(); for (let i = 0; i < n; i++) { const u = i / (n - 1) * (P.length - 1), k = Math.min(P.length - 2, u | 0), f = u - k; q.position.lerpVectors(P[k], P[k + 1], f); _a.subVectors(P[k + 1], P[k]); q.quaternion.setFromUnitVectors(V(1, 0, 0), _a.normalize()); q.rotateX(i % 2 ? Math.PI / 2 : 0); q.scale.set(1.25, .85, 1); q.updateMatrix(); this.links.setMatrixAt(i, q.matrix); } this.links.instanceMatrix.needsUpdate = true; this.cape?.sync();
  }
}
