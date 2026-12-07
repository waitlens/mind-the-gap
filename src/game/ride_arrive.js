// The end of the ride. While the car is still running in the dark the
// station it is going to is built — a new world whose first segment is the
// arrival platform — and the car (with you in it) is put on that platform's
// track, back in the tunnel, and really driven in: the station slides past
// the windows as it brakes. Doors open; you step off; they shut and it goes.
//   in    braking into the platform        open  doors open, you may get off
//   shut  you are off: the doors close     out   it pulls away into the tunnel
import { rideView, rideDoors, RIDE_POS, RIDE_EDGE } from '../world/ride_view.js';
import { CAR } from '../world/railcar.js';
import { carCollision } from '../world/railcar_fit.js';
import { PF } from '../world/platform_shell.js';
import { TRAINSTOP } from '../world/trainstop.js';
import { toLocal } from '../world/collide.js';
import { arrivalCall, rideStation } from './ride_data.js';
import { clamp, damp } from '../util/rng.js';

const D_IN = 44, T_IN = 6.4;        // metres and seconds from "in the tunnel" to standing

export class RideArrival {
  constructor(game, ride) { this.game = game; this.ride = ride; this.reset(); }
  reset() { this.sub = ''; this.t = 0; this.root = null; this.keep = null; }
  get active() { return this.sub !== ''; }

  begin() {
    const g = this.game, p = g.player, car = this.ride.car, plan = car.plan, v = rideView();
    const other = plan.outcome === 'wrong', info = other ? rideStation(plan.to) : null;
    g.story.rode(other);
    const root = g.story.arriveAt(g.world, { name: plan.to, other }, info && info.theme);
    this.root = root; this.other = other;
    const side = root.p.side, L = root.p.L;
    this.rot = side > 0;                                   // the car's platform side is its +x
    this.xc = side * (PF.track - TRAINSTOP.offset); this.fy = TRAINSTOP.floor; this.z0 = (L - CAR.len) / 2;
    this.zEnd = this.rot ? this.z0 + CAR.len : this.z0;    // where the car's own origin comes to rest
    // the rider keeps their place in the car
    const lx = p.pos.x - RIDE_POS.x, lz = p.pos.z - RIDE_POS.z, s = this.rot ? -1 : 1, z = this.zEnd - D_IN;
    v.group.position.set(this.xc, this.fy, z); v.group.rotation.set(0, this.rot ? Math.PI : 0, 0); v.group.updateMatrixWorld(true);
    const node = car.node;
    node.pos = { x: this.xc, y: this.fy, z }; node.yaw = this.rot ? Math.PI : 0; node.env = root.env;
    p.pos.x = this.xc + s * lx; p.pos.z = z + s * lz; p.eyeY += this.fy - p.pos.y; p.pos.y = this.fy;
    if (this.rot) p.yaw += Math.PI;
    p.loc = null;
    g.world.current = node;
    this.sub = 'in'; this.t = 0; this.braked = false; this.told = false;
    this.ride.set('arrive');
    g.director.events.glitch(0.3);
  }

  // Let the walker out of the car: its floor and walls join the platform's.
  _join() {
    const root = this.root, bt = root.built, side = root.p.side, L = root.p.L, xe = side * (PF.edge - 0.1);
    const col = carCollision({ type: 't', xc: this.xc, ps: -side, z0: this.z0, fy: this.fy, open: true, edge: RIDE_EDGE, endOpen: [false, false] });
    const edge = bt.walls.find((w) => Math.abs(w[0] - xe) < 1e-6 && Math.abs(w[2] - xe) < 1e-6 && w[1] === 0 && w[3] === L);
    const parts = [];
    let z = 0;
    for (const [zc, w] of col.doors) { parts.push([xe, z, xe, zc - w / 2]); z = zc + w / 2; }
    parts.push([xe, z, xe, L]);
    this.keep = { bt, cells: bt.cells, walls: bt.walls };
    bt.cells = bt.cells.concat(col.cells);
    bt.walls = bt.walls.filter((w) => w !== edge).concat(parts, col.walls);
  }

  _part() { if (this.keep) { this.keep.bt.cells = this.keep.cells; this.keep.bt.walls = this.keep.walls; this.keep = null; } }

  update(dt) {
    if (!this.sub) return;
    const g = this.game, p = g.player, car = this.ride.car, v = rideView(), root = this.root, an = g.director.announcer;
    this.t += dt;
    const lead = () => v.group.position.z + (this.rot ? 0 : CAR.len);
    if (this.sub === 'in') {
      const k = clamp(this.t / T_IN, 0, 1), z = this.zEnd - D_IN * (1 - k) * (1 - k), dz = z - v.group.position.z;
      v.group.position.z = z; v.group.updateMatrixWorld(true);
      car.node.pos.z = z; p.pos.z += dz;
      car.v = car.vTarget = 1 - k;
      if (lead() > -1.5) v.tunnel.mesh.visible = false;    // out of the tunnel: the station is outside now
      if (!this.braked && k > 0.4) { this.braked = true; g.audio.sfx('trainBrake'); }
      if (k >= 1) {
        this.sub = 'open'; this.t = 0;
        rideDoors(true); g.audio.sfx('doorOpen');
        this._join();
        g.world.current = root; p.loc = null;
        an.say({ text: arrivalCall(car.plan.to), chime: 'none', tag: '(inside the train)', urgent: true });
        g.director.setHint('The doors open.', 3);
      }
    } else if (this.sub === 'open') {
      if (!this.told && this.t > 2.6) {
        this.told = true;
        if (this.other) { g.audio.sfx('wrong'); g.director.events.glitch(1.1); g.director.setHint(`${car.plan.to}. This is not the Northern line.`, 6); }
        else { g.audio.sfx('right'); g.director.setHint(`${car.plan.to}. One station up the line.`, 5); }
        g.state.lastChoice = this.other ? 'wrong' : 'right';
      }
      const [lx] = toLocal(root, p.pos.x, p.pos.z);
      if (lx * root.p.side < PF.edge - 0.55) {             // you are off, and clear of the doors
        this.sub = 'shut'; this.t = 0;
        this._part(); rideDoors(false); g.audio.sfx('doorClose');
        this.ride.set('');
        an.quiet(8);
      }
    } else if (this.sub === 'shut') {
      if (this.t > 1.7) { this.sub = 'out'; this.t = 0; g.audio.sfx('trainDepart'); }
    } else if (this.sub === 'out') {
      v.group.position.z = this.zEnd + 0.5 * this.t * this.t; v.group.updateMatrixWorld(true);
      g.trains.level = damp(g.trains.level, clamp(0.3 + this.t * 0.1, 0, 0.9), 2, dt);
      p.shake = g.trains.level * 0.8;
      if (lead() - CAR.len > root.p.L + 24 || !root.built) {
        car.leave(); this.reset();
        g.trains.nextAt = Math.max(g.trains.nextAt, g.state.time + 45);
      }
    }
  }
}
