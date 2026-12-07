// What you see from inside the train you boarded: one trailer car of 1995
// Stock (the same shell and fittings as the standing train, world/railcar.js)
// and, outside its windows, the tunnel going by — two flat planes whose
// texture is scrolled in the shader. Built once, on the first ride, well away
// from the station (RIDE_POS), and kept for the rest of the session.
// Car frame: z = 0 … CAR.len along the car, x = 0 its centre line, floor y = 0;
// its platform side (the doors that will open) is +x.
import * as THREE from 'three';
import { GeoBuilder } from './builder.js';
import { CAR, buildCarShell } from './railcar.js';
import { fitCar, carCollision } from './railcar_fit.js';
import { PF } from './platform_shell.js';
import { TRAINSTOP } from './trainstop.js';
import { makeWorldMaterial } from '../render/materials.js';
import { carTexture } from '../tex/car.js';
import { trainTexture } from '../tex/train.js';
import { dynamicTexture } from '../tex/dynamic.js';
import { Sheet } from '../tex/sheet.js';
import { drawStrip } from '../tex/linestrip.js';
import { drawPoster } from '../tex/posters.js';
import { makeCanvas, canvasTexture } from '../tex/canvas.js';
import { RNG } from '../util/rng.js';

export const RIDE_POS = { x: 0, y: -300, z: 0 };
export const RIDE_EDGE = PF.track - TRAINSTOP.offset - PF.edge;      // car centre → platform edge, when it stands at one
// stretches of the ceiling lights (metres along the car) that go out when the train is held
const DEAD = [[0, 3.4], [5.2, 8.3], [11.6, 13.1], [15.4, 17.77]];

// The tunnel wall: cast-iron rings, cable runs, grime; one lamp per repeat.
function tunnelTexture() {
  const W = 512, H = 128, c = makeCanvas(W, H), g = c.getContext('2d'), r = new RNG(77);
  g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 32) {                     // segment rings
    g.fillStyle = '#17181a'; g.fillRect(x, 0, 3, H);
    g.fillStyle = '#050506'; g.fillRect(x + 3, 0, 2, H);
    for (let y = 8; y < H; y += 24) { g.fillStyle = '#1d1e21'; g.fillRect(x + 12, y, 4, 3); }      // bolts
  }
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r.int(20, 50)},${r.int(18, 40)},${r.int(14, 30)},0.35)`; g.fillRect(r.int(0, W), r.int(0, H), r.int(2, 14), 2); }
  for (const [y, h, col] of [[40, 3, '#2a2b2e'], [46, 2, '#3a2a20'], [51, 4, '#232427'], [58, 2, '#2c2d30'], [92, 5, '#1c1d1f']]) {   // cables
    g.fillStyle = col; g.fillRect(0, y, W, h);
  }
  for (let x = 16; x < W; x += 64) { g.fillStyle = '#34363a'; g.fillRect(x, 36, 3, 28); }          // cable brackets
  const lx = 300, grad = g.createRadialGradient(lx, 22, 1, lx, 22, 46);                            // a tunnel lamp
  grad.addColorStop(0, 'rgba(255,236,190,0.95)'); grad.addColorStop(0.2, 'rgba(200,170,110,0.35)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(lx - 46, 0, 92, 70);
  g.fillStyle = '#fff3cf'; g.fillRect(lx - 3, 19, 6, 6);
  return canvasTexture(c, { repeatU: true, mip: true });
}

const T_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const T_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D map; uniform float uOff; uniform float uGlow;
varying vec2 vUv;
void main() { gl_FragColor = vec4(texture2D(map, vec2(vUv.x + uOff, vUv.y)).rgb * uGlow, 1.0); }`;

let view = null;

// → { group, shut, open, flick, tunnel: { off, glow, mesh }, cells, walls, doors }
export function rideView() {
  if (view) return view;
  const opts = { type: 't', xc: 0, ps: 1, z0: 0, fy: 0, edge: RIDE_EDGE, endOpen: [false, false] };
  const flick = { value: 1 }, group = new THREE.Group();
  group.name = 'rideCar';
  const sheet = new Sheet(512), r = new RNG(1995);
  const art = {
    strip: sheet.add(500, 105, (c, w, h) => drawStrip(c, w, h, { current: '' })),
    ads: [0, 1, 2].map(() => sheet.add(150, 88, (c, w, h) => drawPoster(c, w, h, r, false, true))),
  };
  const sheetTex = sheet.finish();
  const texOf = (layer) => (layer === 'sheet' ? sheetTex : layer === 'dyn' ? dynamicTexture() : layer === 'train' ? trainTexture() : carTexture());
  const add = (b, name) => {
    const geos = b.bake([0.1, 0.1, 0.1]), out = [];
    for (const layer of Object.keys(geos)) {
      const m = new THREE.Mesh(geos[layer], makeWorldMaterial(texOf(layer), flick, layer === 'sheet'));
      m.name = `${name}:${layer}`; m.matrixAutoUpdate = false; m.frustumCulled = false;
      group.add(m); out.push(m);
    }
    return out;
  };
  // the shell twice — doors shut, and the platform-side doors open — and the fittings once
  const bs = new GeoBuilder(); buildCarShell(bs, { ...opts, open: false });
  const bo = new GeoBuilder(); buildCarShell(bo, { ...opts, open: true });
  const bf = new GeoBuilder(); fitCar(bf, opts, art);
  const shut = add(bs, 'shut'), open = add(bo, 'open');
  add(bf, 'fit');
  // some of the ceiling lights are wired to the flicker term: they can go right out
  for (const m of [...shut, ...open]) {
    const a = m.geometry.attributes.aLight, p = m.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) {
      if (a.getX(i) < 0.99 || a.getY(i) < 0.99 || a.getZ(i) < 0.99) continue;
      const z = p.getZ(i);
      if (DEAD.some(([z0, z1]) => z >= z0 - 0.01 && z <= z1 + 0.01)) a.setXYZW(i, 0.03, 0.03, 0.03, 1);
    }
    a.needsUpdate = true;
  }
  for (const m of open) m.visible = false;
  // --- the tunnel outside: a plane a little way off either side of the car
  const off = { value: 0 }, glow = { value: 1 };
  const tmat = new THREE.ShaderMaterial({ vertexShader: T_VERT, fragmentShader: T_FRAG, uniforms: { map: { value: tunnelTexture() }, uOff: off, uGlow: glow }, side: THREE.DoubleSide });
  const L = CAR.len, za = -6, zb = L + 6, reps = (zb - za) / 9;      // the texture repeats every nine metres
  const pos = [], uv = [], idx = [];
  for (const s of [-1, 1]) {
    const n = pos.length / 3, x = s * 1.62;
    pos.push(x, -0.9, za, x, -0.9, zb, x, 2.5, zb, x, 2.5, za);
    uv.push(0, 0, reps, 0, reps, 1, 0, 1);
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  tg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  tg.setIndex(idx);
  const tunnel = new THREE.Mesh(tg, tmat);
  tunnel.name = 'rideTunnel'; tunnel.frustumCulled = false;
  group.add(tunnel);
  group.visible = false;
  // --- what can be walked on and into: doors shut, or the platform side open
  const cs = carCollision({ ...opts, open: false }), co = carCollision({ ...opts, open: true });
  let tris = 0;
  for (const m of group.children) if (m.visible) tris += m.geometry.index.count / 3;
  view = { group, shut, open, flick, tunnel: { off, glow, mesh: tunnel }, shutCol: cs, openCol: co, tris, opts };
  return view;
}

// Show the car with its platform-side doors open or shut.
export function rideDoors(open) {
  const v = rideView();
  for (const m of v.shut) m.visible = !open;
  for (const m of v.open) m.visible = !!open;
}
