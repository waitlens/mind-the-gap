// The doors of the train that is in service. The running train (world/
// train.js) is one painted mesh, so its doors cannot move; this lays a small
// second mesh over the double doors of the side that faces the platform: a
// view of the lit saloon in each doorway, and over it two leaves that slide
// apart along the outside of the body (the 1995 Stock's doors are hung
// outside it). One buffer, moved by rewriting leaf vertices while the doors
// are in motion — nothing per frame once they are open or shut.
import * as THREE from 'three';
import { TRAIN } from '../world/train.js';
import { trainRect, SIDE_Y } from '../tex/train.js';
import { PF } from '../world/platform_shell.js';

// double doors, in metres along the painted side strip (tex/train.js)
const BAYS = [[2.5, 3.8], [5.35, 6.65]];
// the body's side from the door sill to the door head: [x, y]
const PROF = [[1.2, -0.05], [1.2, 0.75], [1.1, 1.15], [0.925, 1.42]];
export const DOOR_T = 1.2;        // seconds to open or shut

// Door centres measured back from the front of the train, for the side sx
// of the train (-1 | +1) that faces the platform.
export function doorOffsets(sx) {
  const out = [];
  for (let i = 0; i < TRAIN.cars; i++) {
    const front = i * (TRAIN.carLen + TRAIN.gap);
    for (const [a, b] of BAYS) { const m = (a + b) / 2; out.push(front + (sx > 0 ? m : TRAIN.carLen - m)); }
  }
  return out.sort((p, q) => p - q);
}

function build(sx) {
  const side = trainRect('side'), ins = trainRect('inside');
  const vOf = (y) => side[1] + ((side[3] - side[1]) * (y - SIDE_Y[0])) / (SIDE_Y[1] - SIDE_Y[0]);
  const uOf = (m) => side[0] + ((side[2] - side[0]) * m) / TRAIN.carLen;
  const pos = [], uv = [], light = [], idx = [], travel = [];
  // one strip of a panel between z = za and zb (texture u ua → ub), `proud` of the body
  const strip = (k, za, zb, ua, ub, v0, v1, proud, emit, dz) => {
    const [xa, ya] = PROF[k], [xb, yb] = PROF[k + 1], n = pos.length / 3, e = Math.min(255, emit * 127.5);
    pos.push(sx * (xa + proud), ya, za, sx * (xa + proud), ya, zb, sx * (xb + proud), yb, zb, sx * (xb + proud), yb, za);
    uv.push(ua, v0, ub, v0, ub, v1, ua, v1);
    for (let i = 0; i < 4; i++) { light.push(e, e, e, 0); travel.push(dz); }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  };
  for (let c = 0; c < TRAIN.cars; c++) {
    const zFront = -c * (TRAIN.carLen + TRAIN.gap);
    const zOf = (m) => (sx > 0 ? zFront - m : zFront - TRAIN.carLen + m);
    for (const [a, b] of BAYS) {
      const m = (a + b) / 2, h = PROF[3][1] - PROF[0][1];
      for (let k = 0; k < 3; k++) {
        const f0 = (PROF[k][1] - PROF[0][1]) / h, f1 = (PROF[k + 1][1] - PROF[0][1]) / h;
        // the saloon behind the doors
        strip(k, zOf(a), zOf(b), ins[0], ins[2], ins[1] + (ins[3] - ins[1]) * f0, ins[1] + (ins[3] - ins[1]) * f1, 0.012, 0.95, 0);
        // the two leaves, each sliding away from the middle by its own width
        for (const [la, lb, dir] of [[a, m, -1], [m, b, 1]]) {
          const dz = (zOf(lb) - zOf(la)) * (dir > 0 ? 1 : -1) * 0.94;
          strip(k, zOf(la), zOf(lb), uOf(la), uOf(lb), vOf(PROF[k][1]), vOf(PROF[k + 1][1]), 0.03, 0.8, dz);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  geo.setAttribute('aLight', new THREE.BufferAttribute(new Uint8Array(light), 4, true));
  geo.setIndex(idx);
  return { geo, base: Float32Array.from(pos), travel: Float32Array.from(travel), at: 0 };
}

export class TrainDoors {
  // train: the running train's mesh (the doors ride on it and share its material)
  constructor(train) {
    this.sides = { '-1': build(-1), 1: build(1) };
    this.mesh = new THREE.Mesh(this.sides[1].geo, train.material);
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = 'trainDoors';
    train.add(this.mesh);
    this.sx = 1; this.open = 0;
  }

  // sx: which side of the train faces the platform; open: 0 shut … 1 open
  set(sx, open) {
    const s = this.sides[sx > 0 ? 1 : -1];
    if (this.mesh.geometry !== s.geo) this.mesh.geometry = s.geo;
    this.sx = sx; this.open = open;
    if (s.at === open) return;
    const a = s.geo.attributes.position, p = a.array;
    for (let i = 0, n = s.travel.length; i < n; i++) p[i * 3 + 2] = s.base[i * 3 + 2] + s.travel[i] * open;
    a.needsUpdate = true; s.at = open;
  }

  show(on) { this.mesh.visible = !!on; }
}

// --- the platform's side of it: while the doors stand open the platform
// edge has gaps at the doorways and a step across to the sill. `stopZ`: the
// local z of the train's front. Returns what to hand back to closeEdge().
export function openEdge(node, stopZ) {
  const bt = node.built, side = node.p.side, L = node.p.L, xe = side * (PF.edge - 0.1);
  const zs = doorOffsets(-side).map((d) => stopZ - d).filter((z) => z > 1.2 && z < L - 1.2).sort((a, b) => a - b);
  const isEdge = (w) => Math.abs(w[0] - xe) < 1e-6 && Math.abs(w[2] - xe) < 1e-6 && w[1] === 0 && w[3] === L;
  const edge = bt.walls.find(isEdge);
  if (!edge || !zs.length) return null;
  const parts = [], cells = [];
  let z0 = 0;
  for (const z of zs) {
    parts.push([xe, z0, xe, z - 0.5]); z0 = z + 0.5;
    cells.push({ ax: side * (PF.edge - 0.3), az: z, bx: side * (PF.edge + 0.42), bz: z, hw: 0.5, ya: 0, yb: 0, surface: 'metal' });
  }
  parts.push([xe, z0, xe, L]);
  const keep = { walls: bt.walls, cells: bt.cells, bt, zs };
  bt.walls = bt.walls.filter((w) => w !== edge).concat(parts);
  bt.cells = bt.cells.concat(cells);
  return keep;
}

export function closeEdge(keep) {
  if (!keep || !keep.bt) return;
  keep.bt.walls = keep.walls; keep.bt.cells = keep.cells;
}
