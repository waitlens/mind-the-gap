// Public-address announcements: a chime, then a (synthesised) voice, with a
// subtitle on the camcorder display so the game is playable without sound.
// A rising chime marks a genuine announcement; a falling one is… not staff.
import { RNG } from '../util/rng.js';
import { AMBIENT, AMBIENT_ODD, AMBIENT_STRANGE, SECURITY, SECURITY_ODD, WELCOME } from './scripts.js';
import { nextStation } from './route.js';

export class Announcer {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.rng = new RNG((this.game.state.seed || 1) ^ 0xa11ce);
    this.queue = [];
    this.cur = null;        // { text, tag, t, dur, phase }
    this.nextAmbient = 16;
    this.nextSecurity = 45;  // first security message, then every ~3 minutes
    this.securityN = 0;
    this.welcomeT = 0;      // countdown to the one welcome announcement
    this.quietT = 0;        // (see quiet())
    if (this.game.audio) this.game.audio.stopSpeech();
  }

  // a: { text, chime: 'rise' | 'fall' | 'none', odd: bool, urgent: bool }
  say(a) {
    if (a.urgent) { this.queue.length = 0; if (this.cur) this.finish(); }
    this.queue.push(a);
  }

  // The one thing the PA says without being asked: where the rules are.
  welcome(delay = 3) { this.welcomeT = delay; }

  // Keep the station's own announcements back for a few seconds.
  quiet(seconds) { this.quietT = Math.max(this.quietT || 0, seconds); }

  // Stop talking (tests, screenshots).
  hush() { this.welcomeT = 0; this.queue.length = 0; if (this.cur) this.finish(); }

  busy() { return !!this.cur || this.queue.length > 0; }

  finish() {
    this.cur = null;
    this.game.audio.stopSpeech();
  }

  start(a) {
    const g = this.game;
    const words = a.text.split(/\s+/).length;
    const chimeDur = a.chime === 'none' ? 0 : 1.7;
    if (a.chime !== 'none') g.audio.sfx(a.chime === 'fall' ? 'chimeFall' : 'chimeRise');
    this.cur = {
      // (a.dur: how long the line takes, for short ones that are timed by whatever says them — the lift)
      text: a.text, t: 0, chimeDur, dur: chimeDur + (a.dur || Math.max(3.2, words * 0.43) + 0.8), spoken: false, a,
      tag: a.tag !== undefined ? a.tag : a.chime === 'none' ? '' : a.chime === 'fall' ? '♪ chime, falling' : '♪ chime, rising',
    };
  }

  update(dt) {
    const g = this.game;
    if (this.welcomeT > 0) {
      this.welcomeT -= dt;
      if (this.welcomeT <= 0) this.say({ text: WELCOME, chime: 'rise' });
    }
    if (!this.cur && this.queue.length) this.start(this.queue.shift());
    if (this.cur) {
      const c = this.cur;
      c.t += dt;
      if (!c.spoken && c.t >= c.chimeDur) {
        c.spoken = true;
        g.audio.speak(c.text, { odd: !!c.a.odd, gain: c.a.gain });
      }
      if (c.t >= c.dur) this.cur = null;
      return;
    }
    // (no public address in a station that closed in 1924: the timers wait;
    // and nothing talks over the lift while it is saying its piece)
    if (this.quietT > 0) { this.quietT -= dt; return; }
    if (g.state.segment === 'ghost') return;
    // the security message, on a fixed timer like the real network
    this.nextSecurity -= dt;
    if (this.nextSecurity <= 0) {
      this.nextSecurity = 180;
      this.nextAmbient = Math.max(this.nextAmbient, 20);
      const odd = g.state.wrong >= 3 && this.securityN % 3 === 2;
      const text = odd ? SECURITY_ODD[0] : SECURITY[this.securityN % SECURITY.length];
      this.securityN++;
      this.say({ text, chime: odd ? 'fall' : 'rise', odd });
      return;
    }
    // ambient announcements, stranger as the station goes wrong
    this.nextAmbient -= dt;
    if (this.nextAmbient <= 0) {
      const wrong = g.state.wrong;
      this.nextAmbient = this.rng.range(38, 75);
      const roll = this.rng.next();
      let pool = AMBIENT, odd = false;
      if (roll < Math.min(0.8, wrong * 0.22)) { pool = wrong >= 3 && this.rng.chance(0.5) ? AMBIENT_STRANGE : AMBIENT_ODD; odd = true; }
      // (only the walk's own stations have recorded lines: anywhere a train has taken you is 'this station')
      const cur = g.world.current;
      const station = (cur && cur.env.arrival && cur.env.arrival.other ? '' : g.state.station) || 'this station';
      const text = this.rng.pick(pool).replaceAll('{station}', station).replaceAll('{next}', nextStation(station, 'north') || 'the next station');
      this.say({ text, chime: odd && this.rng.chance(0.6) ? 'fall' : 'rise', odd });
    }
  }

  // Subtitle for the overlay.
  caption() {
    const c = this.cur;
    if (!c) return null;
    if (c.t < c.chimeDur) return { text: '', tag: c.tag };
    return { text: `"${c.text}"`, tag: c.tag };
  }
}
