import * as THREE from 'three';
import { Post } from './post.js';
import { initPhysics, DT } from './physics.js';
import { SHOTS } from './shots.js';
import { drawCaptions, drawTitle, drawPlate } from './captions.js';
import { envs } from './sets.js';
import { SPEED } from './util.js';

export const T0 = .535, REEL = 169.627, DURATION = REEL / SPEED;
const Q = new URLSearchParams(location.search), W = +(Q.get('w') || 720), H = Math.round(W * 16 / 9 / 2) * 2, FPS = +(Q.get('fps') || 30);
const quality = { low: { msaa: 2, ao: 8, dof: 20, shadow: 1024 }, high: { msaa: 4, ao: 20, dof: 56, shadow: 4096 } }[Q.get('q') || 'low'];
const out = document.getElementById('out'); out.width = W; out.height = H; const g2 = out.getContext('2d', { willReadFrequently: true });
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); renderer.setPixelRatio(1); renderer.setSize(W, H, false); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.autoClear = true;
const post = new Post(renderer, W, H, quality); let caps, mouth, cur = null;

const ctx = { W, H, quality, renderer, asp: W / H, get env() { return envs(renderer); },
  /** mouth opening 0..1 for a speaker at recording time r, from the voice track itself */
  mouth(sp, r) { const s = r - T0, c = caps.find(c => (c.sp === sp || (c.sp === 'S' && (sp === 'D' || sp === 'BS'))) && s > c.a - .06 && s < c.b + .06); if (!c && sp !== 'X') return 0; const i = s * mouth.fps, a = i | 0, f = i - a; return (mouth.open[a] ?? 0) * (1 - f) + (mouth.open[a + 1] ?? 0) * f; },
  wide(r) { return mouth.wide[((r - T0) * mouth.fps) | 0] ?? .4; } };

function build(i) { const shot = SHOTS[i], o = shot.make(ctx, shot); o.i = i; o.shot = shot; o.r = shot.a - (o.pre ?? .6) * SPEED; o.t = -(o.pre ?? .6); advance(o, shot.a); return o; }
/** step physics in final playback time up to recording time r */
function advance(o, r) { const n = Math.round((r - o.r) / SPEED / DT); for (let k = 0; k < n; k++) { o.r += DT * SPEED; o.t += DT; o.step?.(o.r, DT, o.t); } }
function drop(o) { o.free?.(); o.scene.traverse(m => { if (m.geometry) m.geometry.dispose(); if (m.isInstancedMesh || m.isLight) m.dispose?.(); for (const x of [m.material].flat()) for (const k of ['map', 'bumpMap', 'roughnessMap']) x?.[k]?.dispose?.(); }); }
const shotAt = r => { let i = SHOTS.findIndex(s => r < s.b - 1e-6); return i < 0 ? SHOTS.length - 1 : i; };
function frame(t) {
  const s = Math.min(t * SPEED, REEL - .001), r = s + T0, i = shotAt(r); if (!cur || cur.i !== i || r < cur.r - 1e-3) { const old = cur; cur = build(i); if (old) drop(old); }
  advance(cur, r); const p = cur.draw(r, cur.t) || {}; cur.scene.updateMatrixWorld(); post.render(cur.scene, cur.cam, { ...cur.post, ...p, seed: (t * FPS | 0) % 64 });
  g2.drawImage(renderer.domElement, 0, 0); cur.over?.(g2, W, H, r); drawTitle(g2, W, H, s); if (!Q.has('nocap')) drawCaptions(g2, W, H, caps, s); return i;
}
window.ready = (async () => {
  [caps, mouth] = await Promise.all(['captions', 'mouth'].map(f => fetch(`assets/${f}.json`).then(r => r.json()))); await initPhysics(); await Promise.all(['800 20px Rubik', 'italic 700 20px Rubik', '20px Anton', '20px Kalam'].map(f => document.fonts.load(f, 'AB♪'))); return { frames: Math.round(DURATION * FPS), cuts: SHOTS.map(s => Math.ceil((s.a - T0) / SPEED * FPS - 1e-6)), W, H };
})();
window.frameAt = n => frame(n / FPS); window.timeAt = r => frame((r - T0) / SPEED);
window.grab = async (q = .95) => { const b = await new Promise(r => out.toBlob(r, 'image/jpeg', q)), a = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); };

if (Q.has('play')) window.ready.then(() => {
  const bar = document.getElementById('bar'), au = new Audio('assets/audio.wav'), btn = document.getElementById('play'), sk = document.getElementById('seek'), tm = document.getElementById('time'); bar.hidden = false; frame(0);
  btn.onclick = () => { au.paused ? au.play() : au.pause(); }; au.onplay = () => btn.textContent = 'Pause'; au.onpause = () => btn.textContent = 'Play'; sk.oninput = () => { au.currentTime = sk.value * DURATION; frame(au.currentTime); };
  const loop = () => { if (!au.paused) { frame(au.currentTime); sk.value = au.currentTime / DURATION; } tm.textContent = `${au.currentTime.toFixed(1)} / ${DURATION.toFixed(1)} s`; requestAnimationFrame(loop); }; loop();
});
