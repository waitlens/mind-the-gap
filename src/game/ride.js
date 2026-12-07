// The train you can board. game/trains.js brings it in and opens its doors
// (ride_doors.js); this decides which trains are in service, where each one
// would take you (ride_data.js), and notices the moment you step aboard.
// state.ride: '' | 'doors' | 'aboard' | 'moving' | 'stop' | 'announce' | 'resume' | 'arrive'
import { RNG, hash32 } from '../util/rng.js';
import { CFG } from '../config.js';
import { PF } from '../world/platform_shell.js';
import { toLocal } from '../world/collide.js';
import { pickRide } from './ride_data.js';
import { rideParams } from './ride_params.js';
import { RideCar } from './ride_car.js';

export const RIDE_HINT = { doors: 'The doors are open. Step aboard?', closing: 'The doors are closing.' };

export class Ride {
  constructor(game) { this.game = game; this.force = {}; this.car = new RideCar(game, this); this.reset(); }

  reset() {
    this.car.reset();
    this.phase = ''; this.rides = 0; this.lastTo = null; this.plan = null;
    this.forceService = rideParams().board;       // (?train=board: the next train is in service; tests set it too)
    Object.assign(this.game.state, { ride: '', rides: 0, rideTo: '', rideHold: '', rideOutcome: '', wrongTrains: 0 });
  }

  set(phase) { this.phase = phase; this.game.state.ride = phase; }
  // true while the player is shut in the train
  get riding() { return this.phase !== '' && this.phase !== 'doors'; }

  // Is the n-th platform train of this game one you can board? About two in
  // five after the first; never where you start, at the closed station, or
  // once the way out is all that is left.
  inService(node, n) {
    const st = this.game.state;
    if (node.def.type !== 'platform' || node.p.start || node.p.ghost || node.env.arrival) return false;
    if (st.progress >= CFG.goal || this.riding) return false;
    if (this.forceService) return true;
    return n > 1 && new RNG(hash32(st.seed >>> 0, 7700 + n * 31)).chance(0.4);
  }

  // Where this train goes (settled as it comes in, from the seed and the
  // number of rides taken so far).
  planFor() {
    const st = this.game.state, q = rideParams(), f = this.force;
    this.plan = pickRide(st.seed, this.rides, {
      progress: st.progress, wrong: st.wrong, last: this.lastTo,
      ride: f.ride || q.ride, to: f.to || q.to, hold: f.hold || q.hold,
    });
    st.rideTo = this.plan.to; st.rideHold = this.plan.hold; st.rideOutcome = this.plan.outcome;
    return this.plan;
  }

  // Called by the train controller while its doors stand open: has the
  // player crossed the platform edge at a doorway?
  watch(node, doorZs) {
    const p = this.game.player, [lx, lz] = toLocal(node, p.pos.x, p.pos.z);
    if (lx * node.p.side < PF.edge + 0.1) return false;
    return doorZs.some((z) => Math.abs(lz - z) < 0.62);
  }

  // The player is aboard: from here the ride takes over (ride_run.js).
  board() {
    const st = this.game.state;
    if (this.riding) return false;
    this.rides++; st.rides = this.rides;
    this.forceService = false;
    this.set('aboard');
    return true;
  }

  // The doors shut behind you and the train leaves with you in it.
  begin(trains, node) {
    const plan = this.plan || this.planFor();
    trains.leaveWith();
    this.car.enter(plan, node);
  }

  update(dt) { this.car.update(dt); }
  // how bright the car's lights are (game/events.js asks while you ride)
  get lights() { return this.car.lights; }
  jump(phase) { if (this.riding) this.car.jump(phase); }

  // (until the arrival is built: you are put back where you boarded)
  arrive() {
    const g = this.game, from = this.car.from, p = g.player;
    this.car.leave();
    this.set('');
    if (from && g.world.nodes.has(from.id) && from.built) {
      const lx = from.p.side * 0.2, lz = from.p.L / 2, c = Math.cos(from.yaw), s = Math.sin(from.yaw);
      g.world.current = from; g.world.refresh(true);
      p.spawn(from.pos.x + lx * c + lz * s, from.pos.y, from.pos.z - lx * s + lz * c, from.yaw); p.loc = null;
    }
  }
}
