// Sounds of the train you can board, synthesised like the rest: the doors
// (a pair of beeps, the leaves running on their tracks, the thud as they
// meet), and — for the ride itself — the hard stop in the tunnel, the
// flicker of a failing tube, the ticking of a train standing in the dark.
import { tone, burst } from './sfx.js';

export const RIDE_SFX = {
  // doors opening: two rising beeps, a hiss of air, the leaves sliding
  doorOpen(e) {
    tone(e, { freq: 1480, dur: 0.12, gain: 0.05, type: 'triangle', attack: 0.004, rev: 0.6, dry: 0.7 });
    tone(e, { freq: 1960, dur: 0.14, gain: 0.05, at: 0.16, type: 'triangle', attack: 0.004, rev: 0.6, dry: 0.7 });
    burst(e, { dur: 0.35, gain: 0.06, type: 'highpass', freq: 3000, at: 0.3, attack: 0.02, rev: 0.5, dry: 0.8 });
    burst(e, { dur: 1.1, gain: 0.06, type: 'lowpass', freq: 300, q: 0.8, at: 0.4, attack: 0.2, rev: 0.4 });
    burst(e, { dur: 1.0, gain: 0.014, type: 'bandpass', freq: 1500, sweep: 1900, q: 7, at: 0.45, attack: 0.25, rev: 0.4 });
    tone(e, { freq: 90, to: 60, dur: 0.14, gain: 0.1, at: 1.5, rev: 0.4 });
  },
  // …and shutting: the slide, then the leaves meeting
  doorClose(e, o) {
    const k = o.inside ? 1.3 : 1;
    burst(e, { dur: 1.0, gain: 0.06 * k, type: 'lowpass', freq: 300, q: 0.8, attack: 0.2, rev: 0.4 });
    burst(e, { dur: 0.95, gain: 0.014 * k, type: 'bandpass', freq: 1900, sweep: 1400, q: 7, at: 0.05, attack: 0.25, rev: 0.4 });
    tone(e, { freq: 78, to: 44, dur: 0.24, gain: 0.2 * k, at: 1.05, rev: 0.4 });
    burst(e, { dur: 0.06, gain: 0.12 * k, type: 'bandpass', freq: 800, q: 2, at: 1.06, rev: 0.4 });
  },
  // the emergency-ish stop in the tunnel: a long squeal falling away, the
  // lurch, air let go
  rideBrake(e) {
    burst(e, { dur: 3.2, gain: 0.05, type: 'bandpass', freq: 3600, sweep: 1900, q: 30, attack: 0.25, rev: 0.6, dry: 0.8 });
    burst(e, { dur: 2.8, gain: 0.03, type: 'bandpass', freq: 5200, sweep: 2600, q: 36, attack: 0.4, at: 0.2, rev: 0.6, dry: 0.6 });
    burst(e, { dur: 3.0, gain: 0.2, type: 'lowpass', freq: 380, sweep: 90, attack: 0.1, rev: 0.4, dry: 0.9 });
    tone(e, { freq: 64, to: 38, dur: 0.6, gain: 0.22, at: 3.0, rev: 0.4 });
    burst(e, { dur: 1.1, gain: 0.08, type: 'highpass', freq: 2600, at: 3.25, attack: 0.03, rev: 0.5, dry: 0.8 });
  },
  // a tube that cannot make up its mind
  rideFlicker(e) {
    for (let i = 0; i < 5; i++) {
      const at = i * 0.07 + Math.random() * 0.04;
      tone(e, { freq: 100, dur: 0.05, gain: 0.03, at, type: 'square', attack: 0.003, rev: 0.2 });
      burst(e, { dur: 0.025, gain: 0.05, type: 'highpass', freq: 3200, at, rev: 0.3 });
    }
  },
  // standing in the tunnel: metal ticking as it cools, a creak
  rideTick(e, o) {
    const f = 1700 + Math.random() * 1400;
    burst(e, { dur: 0.03, gain: 0.035, type: 'bandpass', freq: f, q: 9, rev: 0.5, dry: 0.7 });
    if (o.creak) tone(e, { freq: 190, to: 150, dur: 0.5, gain: 0.012, type: 'sawtooth', attack: 0.15, rev: 0.6, dry: 0.5 });
  },
  // wheels over a rail joint, heard from inside: two dull knocks
  rideClack(e, o) {
    const k = 0.5 + 0.5 * (o.v || 1);
    burst(e, { dur: 0.05, gain: 0.11 * k, type: 'lowpass', freq: 260, rev: 0.25 });
    burst(e, { dur: 0.045, gain: 0.08 * k, type: 'lowpass', freq: 230, at: 0.09 / k, rev: 0.25 });
  },
  // the compressor under the floor cutting in
  rideCompressor(e) {
    for (let i = 0; i < 16; i++) tone(e, { freq: 58, dur: 0.1, gain: 0.05, at: i * 0.125, type: 'triangle', attack: 0.01, rev: 0.3 });
    burst(e, { dur: 2.0, gain: 0.02, type: 'lowpass', freq: 200, attack: 0.3, rev: 0.3 });
  },
  // the lights coming back: a relay, the ballasts
  rideLights(e) {
    burst(e, { dur: 0.04, gain: 0.14, type: 'bandpass', freq: 1200, q: 3, rev: 0.3 });
    tone(e, { freq: 100, dur: 0.5, gain: 0.04, type: 'sawtooth', attack: 0.01, rev: 0.3 });
  },
};
