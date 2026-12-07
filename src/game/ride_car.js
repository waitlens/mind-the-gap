// The ride itself. Once you have stepped aboard (game/ride.js) you are stood
// in the car (world/ride_view.js), its doors shut, and it runs through this:
//   aboard   the doors close, a pause, the motors take up
//   moving   the tunnel goes by
//   stop     brakes on hard; the lights fail; near silence
//   announce the driver, over the car's PA
//   resume   the lights snap back, the motors take up again
//   arrive   (ride_arrive.js) it slows into a station
// Like the lift, you cannot leave while it runs: the car is a closed box of
// walls, held as a segment of its own that the walker stands in.
import { rideView, rideDoors, RIDE_POS } from '../world/ride_view.js';
import { HOLDS } from './ride_data.js';
import { RNG, hash32, clamp, damp, noise1 } from '../util/rng.js';

// how long each driver clip runs (seconds; tools/record_driver.py)
const CLIP = { obstruction: 11.0, red: 9.6, signal: 9.2, front: 7.9, ill: 12.8, ready: 10.7 };
const DOOR_Z = 6.11;          // the double doorway you come in by

export class RideCar {
  constructor(game, ride) { this.game = game; this.ride = ride; this.view = null; this.node = null; this.reset(); }

  reset() {
    this.t = 0; this.v = 0; this.vTarget = 0; this.lights = 1; this.dist = 0; this.tickT = 0; this.clackT = 0; this.said = false;
    if (this.view) { this.view.group.visible = false; this.view.flick.value = 1; }
    this.active = false;
  }

  // The car as a segment the walker can stand in (never part of the world's graph).
  _node(station) {
    const v = this.view, col = v.shutCol;
    this.node = {
      id: -1, def: { type: 'ride' }, p: {}, env: { station, pdir: 'north' }, pos: { ...RIDE_POS }, yaw: 0, parent: null, exits: [],
      flick: v.flick, phase: 0, dist: 0,
      built: { group: v.group, cells: col.cells, walls: col.walls, items: [], extra: null },
    };
    return this.node;
  }

  // Stand the player in the car, facing across it as they came in.
  enter(plan, from) {
    const g = this.game, p = g.player, st = g.state;
    if (!this.view) { this.view = rideView(); g.scene.add(this.view.group); }
    const v = this.view, rng = new RNG(hash32(st.seed >>> 0, 8100 + this.ride.rides * 7));
    this.plan = plan; this.from = from;
    // (an expected ride is held for a shorter time; either way you cannot tell which it is)
    const short = plan.outcome === 'right';
    this.T = { run: rng.range(8, 12), wait1: short ? rng.range(3, 4) : rng.range(4.5, 6.5), wait2: short ? rng.range(2.5, 3.5) : rng.range(4, 6), on: rng.range(6, 8) };
    rideDoors(false);
    v.group.position.set(RIDE_POS.x, RIDE_POS.y, RIDE_POS.z); v.group.rotation.set(0, 0, 0); v.group.updateMatrixWorld(true);
    v.group.visible = true; v.tunnel.mesh.visible = true;
    const node = this._node(st.station);
    p.pos.x = RIDE_POS.x + 0.55; p.pos.y = RIDE_POS.y; p.pos.z = RIDE_POS.z + DOOR_Z + 0.35; p.eyeY = p.pos.y + 1.62;
    p.yaw = Math.PI / 2; p.pitch = 0; p.vx = p.vz = 0; p.loc = null; p.windX = p.windZ = 0;
    g.world.current = node;
    this.active = true; this.v = 0; this.vTarget = 0; this.lights = 1; this.dist = 0; this.said = false; v.flick.value = 1;
    this.go('aboard');
    g.director.stopReading();
    g.director.events.glitch(0.45);
    g.director.announcer.hush(); g.director.announcer.quiet(90);
    g.audio.sfx('doorClose', { inside: true });
    g.director.setHint('The doors close behind you.', 3.5);
  }

  go(phase) { this.t = 0; this.ride.set(phase); }

  update(dt) {
    if (!this.active) return;
    const g = this.game, p = g.player, v = this.view, T = this.T, ph = this.ride.phase, an = g.director.announcer;
    const was = this.t;
    this.t += dt;
    const at = (s) => was < s && this.t >= s;             // true on the frame time passes s
    let lights = 1, dead = 1;
    if (ph === 'aboard') {
      if (at(2.4)) { g.audio.sfx('trainDepart'); this.vTarget = 1; }
      if (this.t > 4.6) this.go('moving');
    } else if (ph === 'moving') {
      if (this.t > T.run) {
        this.go('stop'); this.vTarget = 0; g.audio.sfx('rideBrake');
        p.pitch -= 0.05; g.director.events.glitch(0.3);
      }
    } else if (ph === 'stop') {
      // the lights shiver as the brakes bite, then most of them go
      const k = clamp((this.t - 1.4) / 1.2, 0, 1);
      lights = 1 - k * (0.86 + 0.1 * noise1(this.t * 17, 5));
      dead = this.t > 1.6 ? (noise1(this.t * 23, 9) > 0.55 && this.t < 3.4 ? 1 : 0) : 1;
      if (at(1.5) || at(2.4)) g.audio.sfx('rideFlicker');
      if (at(3.6)) g.director.setHint('The train has stopped in the tunnel.', 4);
      if (this.t > 3.2 + T.wait1) {
        this.go('announce');
        const text = HOLDS[plan(this).hold] || HOLDS.red;
        g.audio.sfx('click');
        an.quiet(60);
        an.say({ text, chime: 'none', tag: '(driver)', urgent: true, dur: (CLIP[this.plan.hold] || 10) + 0.4, gain: 1.5 });
        this.said = true; this.tEnd = (CLIP[this.plan.hold] || 10) + 0.4 + T.wait2;
      }
    } else if (ph === 'announce') {
      if (this.t > this.tEnd) { this.go('resume'); g.audio.sfx('rideLights'); g.director.events.glitch(0.25); }
    } else if (ph === 'resume') {
      if (at(1.3)) { g.audio.sfx('trainDepart'); this.vTarget = 1; }
      if (this.t > 1.3 + T.on) this.ride.arrive();
    }
    if (ph === 'stop' && this.t > 2.6 || ph === 'announce') {
      // held: a dim, uneven glow from the tubes that are left
      lights = 0.13 + 0.035 * noise1(this.t * 9, 6) + (noise1(this.t * 31, 7) > 0.72 ? 0.1 : 0);
      dead = noise1(this.t * 2.1, 8) > 0.82 ? 0.5 : 0;
      this.tickT -= dt;
      if (this.tickT <= 0) {
        this.tickT = 0.5 + Math.random() * 2.2;
        g.audio.sfx(Math.random() < 0.12 ? 'rideCompressor' : 'rideTick', { creak: Math.random() < 0.3 });
        if (lights > 0.2) g.audio.sfx('rideFlicker');
      }
    }
    // --- speed, and everything that follows from it
    const rate = this.vTarget > this.v ? 0.28 : (ph === 'stop' ? 1.5 : 0.5);
    this.v = damp(this.v, this.vTarget, rate, dt);
    if (ph === 'stop' && this.t > 2.9) this.v = 0;
    this.dist += this.v * 14 * dt;                          // about 50 km/h at full speed
    v.tunnel.off.value = (this.dist / 9) % 1;
    v.tunnel.glow.value = 0.35 + 0.65 * lights;
    this.lights = lights; v.flick.value = dead;
    g.trains.level = damp(g.trains.level, this.v * 0.85, 3, dt);
    p.shake = this.v * 0.55 + (ph === 'stop' && this.t < 2.9 ? 0.8 * (1 - this.t / 2.9) : 0);
    // the rail joints
    if (this.v > 0.15) {
      this.clackT -= dt * this.v;
      if (this.clackT <= 0) { this.clackT = 0.62; g.audio.sfx('rideClack', { v: this.v }); }
    }
  }

  // Put the ride straight into a phase (tests, screenshots).
  jump(phase) {
    if (!this.active) return;
    const T = this.T;
    this.v = this.vTarget = phase === 'moving' || phase === 'resume' ? 1 : 0;
    if (phase === 'moving') { this.go('moving'); this.t = 0.5; }
    else if (phase === 'stop') { this.go('moving'); this.v = this.vTarget = 1; this.t = T.run; }
    else if (phase === 'announce') { this.go('stop'); this.t = 3.2 + T.wait1; }
    else if (phase === 'resume') { this.go('announce'); this.said = true; this.tEnd = 0; this.t = 0; }
    else if (phase === 'arrive') { this.go('resume'); this.v = this.vTarget = 1; this.t = 1.3 + T.on; }
    else this.go('aboard');
  }

  // The ride is over: hide the car (the caller has put the player somewhere).
  leave() {
    this.active = false; this.v = this.vTarget = 0;
    if (this.view) { this.view.group.visible = false; this.view.flick.value = 1; }
    this.node = null;
  }
}

const plan = (car) => car.plan;
