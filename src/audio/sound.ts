// Engines, air, wheels, motors, switches, warnings and voices, all made in the browser. Starts from a click, as browsers require.
import { clamp } from '../core/core';
import { Voice } from './voice';
import { draw, levelOf } from './cues';
import type { CueName } from './cues';
import type { Sim } from '../main';
/** Fan blades, shaft speed at full power in Hz, and how much of each part is heard. */
const FAN = {
  CH47: [28, 175, 0.6, 0.6],
  AH64: [24, 250, 0.55, 0.38],
  R44: [10, 60, 0.1, 0.1],
  ATR72: [28, 210, 0.35, 0.5],
  UH60: [22, 230, 0.55, 0.35],
  F16: [38, 150, 0.55, 1.45],
  FCK1: [36, 172, 0.6, 1.2],
  M2000: [40, 138, 0.6, 1.4],
  A320: [36, 83, 1, 1],
  A321: [20, 54, 0.8, 1.05],
  B777: [22, 41, 0.9, 1.35],
  B737: [24, 87, 1.05, 1],
  G650: [24, 97, 0.75, 0.75],
  CJ4: [22, 190, 0.7, 0.5],
  B350: [24, 240, 0.4, 0.5],
  A350: [22, 45, 0.8, 1.15],
  B787: [18, 43, 0.75, 1.1],
  A380: [24, 48, 0.7, 1.2],
};
/** Every sound of the flight, mixed from noise and oscillators and updated from the state of the aircraft. */
export class Sound {
  scope: Float32Array<any>;
  v: any;
  voice: Voice;
  level: number;
  phone: boolean;
  carrier: HTMLAudioElement;
  tapped: boolean;
  peak: any;
  cx: any;
  end: any;
  meter: any;
  low: any;
  lift: number;
  out: any;
  fx: any;
  brown: any;
  white: any;
  pink: any;
  muffle: any;
  core: { k: any; g: any; s: any };
  roar: { k: any; g: any; s: any };
  tear: { k: any; g: any; s: any };
  back: { k: any; g: any; s: any };
  fan: { o: any; g: any; k: any }[];
  buzz: { o: any; g: any; k: any }[];
  spool: { o: any; g: any; k: any }[];
  burn: { k: any; g: any; s: any };
  crackle: { k: any; g: any; s: any };
  chop: { thump: { s: any; g: any }; slap: { s: any; g: any } };
  tail: { o: any; g: any; k: any };
  gears: { o: any; g: any; k: any }[];
  piston: { s: any; g: any };
  blade: { o: any; g: any; k: any };
  wind: { k: any; g: any; s: any };
  hush: { k: any; g: any; s: any };
  rain: { k: any; g: any; s: any };
  pack: { k: any; g: any; s: any };
  roll: { k: any; g: any; s: any };
  apu: { o: any; g: any; k: any };
  apuAir: { k: any; g: any; s: any };
  hum: { o: any; g: any; k: any }[];
  motor: { o: any; g: any; k: any }[];
  shaker: { o: any; g: any; k: any };
  error: any;
  off: boolean;
  at: any;
  fighter: boolean;
  far: number;
  slide: any;
  horn: any;
  lit: boolean;
  legs: boolean;
  joint: any;
  dog: any;
  barks: any;
  rang: number;
  inside = true;
  cues = new Map<CueName, AudioBuffer>();
  touched = 0;
  wipe = 0;
  constructor() {
    this.voice = new Voice(this);
    this.level = 1;
    this.phone = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
  }
  /** Phones only let a page make sound from inside a tap, and stop it again after a call, a lock or another app. So every tap tries again until it runs. */
  watch(target = document) {
    const tap = () => {
      if (this.off || (this.running && this.tapped && !this.carrier?.paused)) return;
      this.start();
      this.unlock();
    };
    for (const k of ['touchend', 'pointerup', 'click', 'keydown']) target.addEventListener(k, tap, { capture: true, passive: true });
    target.addEventListener('visibilitychange', () => {
      if (target.hidden) this.carrier?.pause();
      else if (this.cx && !this.off) {
        this.cx.resume?.()?.catch?.(() => {});
        this.carrier?.play()?.catch(() => {});
      }
    });
  }
  get running() {
    return this.cx?.state === 'running';
  }
  unlock() {
    const cx = this.cx;
    if (!cx) return;
    cx.resume?.()?.catch?.(() => {});
    const s = cx.createBufferSource();
    s.buffer = cx.createBuffer(1, 1, 22050);
    s.connect(cx.destination);
    s.start(0);
    // The iPhone's ring switch silences page audio unless a media element is playing, so a silent one loops along
    if (this.phone && !this.carrier) {
      const n = 4000,
        b = new Uint8Array(44 + n).fill(128),
        v = new DataView(b.buffer),
        w = (at: number, t: string) =>
          [...t].forEach((c, i) => {
            b[at + i] = c.charCodeAt(0);
          });
      w(0, 'RIFF');
      v.setUint32(4, 36 + n, true);
      w(8, 'WAVEfmt ');
      v.setUint32(16, 16, true);
      v.setUint16(20, 1, true);
      v.setUint16(22, 1, true);
      v.setUint32(24, 8000, true);
      v.setUint32(28, 8000, true);
      v.setUint16(32, 1, true);
      v.setUint16(34, 8, true);
      w(36, 'data');
      v.setUint32(40, n, true);
      let t = '';
      for (const c of b) t += String.fromCharCode(c);
      const a = (this.carrier = document.createElement('audio'));
      a.src = `data:audio/wav;base64,${btoa(t)}`;
      a.loop = true;
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      a.setAttribute('x-webkit-airplay', 'deny');
    }
    this.carrier?.play()?.then(
      () => {
        this.tapped = true;
      },
      () => {},
    );
    if (!this.phone) this.tapped = true;
  }
  /** What stops the sound, or how loud it is right now. */
  state() {
    if (this.off) return 'off';
    if (!this.cx) return this.error ? 'error' : 'wait';
    if (!this.running) return 'wait';
    const d = (this.scope ??= new Float32Array(this.meter.fftSize));
    this.meter.getFloatTimeDomainData(d);
    let p = 0;
    for (const v of d) p = Math.max(p, Math.abs(v));
    this.peak = Math.max(p, (this.peak ?? 0) * 0.8);
    return 'on';
  }
  start(cx?) {
    if (this.cx) return this.cx.resume?.()?.catch?.(() => {});
    try {
      try {
        if ((navigator as any).audioSession) (navigator as any).audioSession.type = 'playback';
      } catch {
        /* older Safari */
      }
      cx = this.cx = cx ?? new (window.AudioContext || (window as any).webkitAudioContext)();
      const gain = (v: number, to) => {
        const g = cx.createGain();
        g.gain.value = v;
        g.connect(to);
        return g;
      };
      this.end = cx.createDynamicsCompressor();
      this.end.threshold.value = -10;
      this.end.ratio.value = 6;
      this.meter = cx.createAnalyser();
      this.meter.fftSize = 1024;
      const master = gain(0.82, this.meter);
      this.meter.connect(cx.destination);
      if (this.phone) {
        const cut = cx.createBiquadFilter(),
          body = cx.createBiquadFilter();
        cut.type = 'highpass';
        cut.frequency.value = 130;
        body.type = 'peaking';
        body.frequency.value = 650;
        body.Q.value = 0.5;
        body.gain.value = 7;
        const cap = cx.createDynamicsCompressor();
        cap.threshold.value = -9;
        cap.knee.value = 4;
        cap.ratio.value = 20;
        cap.attack.value = 0.002;
        cap.release.value = 0.12;
        const trim = gain(0.62, cap);
        this.end.connect(cut).connect(body).connect(trim);
        cap.connect(master);
      } else this.end.connect(master);
      /* small speakers cannot play the lowest notes */ this.low = gain(1, this.end);
      this.lift = this.phone ? 1.9 : 1;
      this.out = gain(0, this.low);
      this.fx = gain(1, this.end);
      const noise = (sec: number, k: number) => {
        const b = cx.createBuffer(1, cx.sampleRate * sec, cx.sampleRate),
          d = b.getChannelData(0);
        let v = 0;
        for (let i = 0; i < d.length; i++) {
          const w = Math.random() * 2 - 1;
          v = k ? v * k + w * (1 - k) * 3.2 : w;
          d[i] = v;
        }
        const n = 2000;
        for (let i = 0; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n);
        return b;
      };
      this.brown = noise(4, 0.97);
      this.white = noise(3, 0);
      this.pink = noise(4, 0.7);
      const muffle = (this.muffle = cx.createBiquadFilter());
      muffle.type = 'lowpass';
      muffle.frequency.value = 1500;
      muffle.Q.value = 0.3;
      muffle.connect(this.out); // engines pass through the hull or the air
      const air = (buf, type: string, f: number, q: number, to = this.out) => {
        const s = cx.createBufferSource(),
          k = cx.createBiquadFilter(),
          g = gain(0, to);
        s.buffer = buf;
        s.loop = true;
        k.type = type;
        k.frequency.value = f;
        k.Q.value = q;
        s.connect(k).connect(g);
        s.start(0, Math.random() * 2);
        return { k, g, s };
      };
      const tone = (type: string, cut: number, to = muffle, detune = 0) => {
        const o = cx.createOscillator(),
          g = gain(0, to),
          k = cx.createBiquadFilter();
        o.type = type;
        o.detune.value = detune;
        k.type = 'lowpass';
        k.frequency.value = cut;
        o.connect(k).connect(g);
        o.start();
        return { o, g, k };
      };
      this.core = air(this.brown, 'lowpass', 180, 0.4, muffle);
      this.roar = air(this.pink, 'bandpass', 500, 0.45, muffle);
      this.tear = air(this.white, 'bandpass', 1500, 0.4, muffle);
      this.back = air(this.brown, 'lowpass', 420, 0.8, muffle);
      this.fan = [tone('triangle', 7000), tone('triangle', 7000, muffle, 11), tone('sine', 9000)];
      this.buzz = [tone('sawtooth', 1300), tone('sawtooth', 1300, muffle, -9)];
      this.spool = [tone('sine', 9000), tone('triangle', 9000, muffle, 6)];
      const crack = cx.createBuffer(1, cx.sampleRate * 3, cx.sampleRate),
        cd = crack.getChannelData(0);
      {
        let v = 0;
        for (let i = 0; i < cd.length; i++) {
          if (Math.random() < 0.004) v += (Math.random() * 0.9 + 0.3) * (Math.random() < 0.75 ? 1 : -0.7);
          v *= 0.968;
          cd[i] = v * 0.7 + (Math.random() * 2 - 1) * 0.03;
        }
      }
      this.burn = air(this.brown, 'lowpass', 150, 0.9, muffle);
      this.crackle = air(crack, 'lowpass', 2600, 0.5, muffle); // reheat: a deep roar, and the crackle of shocks in the jet
      this.chop = this.blades(muffle);
      this.tail = tone('sawtooth', 420);
      this.gears = [tone('sine', 6000), tone('triangle', 6000, muffle, 5)];
      this.piston = this.cylinders(muffle);
      this.blade = tone('triangle', 900);
      this.wind = air(this.pink, 'bandpass', 900, 0.5);
      this.hush = air(this.white, 'highpass', 3000, 0.3);
      this.rain = air(this.white, 'highpass', 2600, 0.3);
      this.pack = air(this.pink, 'bandpass', 420, 0.8);
      this.roll = air(this.brown, 'lowpass', 90, 1);
      this.apu = tone('triangle', 1400);
      this.apuAir = air(this.pink, 'bandpass', 700, 0.6, muffle);
      this.hum = [tone('sawtooth', 700, this.out), tone('triangle', 1600, this.out)];
      this.motor = [tone('sawtooth', 900, this.out), tone('sawtooth', 700, this.out)];
      this.shaker = tone('square', 500, this.out);
    } catch (e) {
      console.warn('sound', e.message);
      this.error = e.message;
      this.cx?.close?.()?.catch?.(() => {});
      this.cx = null;
    }
  }
  /** Four cylinders firing twice a turn, a little uneven, as one loop at 2,400 rpm. */
  cylinders(to) {
    const cx = this.cx,
      R = cx.sampleRate,
      one = Math.round(R / 80),
      n = 32,
      b = cx.createBuffer(1, one * n, R),
      d = b.getChannelData(0),
      force = [1, 0.82, 0.94, 0.76];
    for (let c = 0; c < n; c++) {
      const a = force[c % 4] * (0.9 + Math.random() * 0.2),
        at = c * one + Math.round((c % 2) * one * 0.05);
      let v = 0;
      for (let i = 0; i < one * 2.4; i++) {
        const t = i / R;
        v = v * 0.75 + (Math.random() * 2 - 1) * 0.25;
        d[(at + i) % d.length] +=
          a * Math.exp(-t * 95) * (Math.sin(t * 2 * Math.PI * 118) * 0.8 + Math.sin(t * 2 * Math.PI * 236 + 0.6) * 0.35 + v * 1.1);
      }
    }
    let m = 0;
    for (const v of d) m = Math.max(m, Math.abs(v));
    for (let i = 0; i < d.length; i++) d[i] /= m;
    const s = cx.createBufferSource(),
      g = cx.createGain();
    g.gain.value = 0;
    s.buffer = b;
    s.loop = true;
    s.connect(g).connect(to);
    s.start();
    return { s, g };
  }
  /** Four main rotor blades going by: a deep thump each, and a sharper slap when a blade cuts the wake of the one before it. One loop at full rotor speed. */
  blades(to) {
    const cx = this.cx,
      R = cx.sampleRate,
      one = Math.round((R * 60) / 258 / 4),
      n = 24,
      make = (fill) => {
        const b = cx.createBuffer(1, one * n, R),
          d = b.getChannelData(0);
        for (let c = 0; c < n; c++)
          fill(
            d,
            c * one + Math.round((c % 4 === 1 ? 0.012 : c % 4 === 3 ? -0.009 : 0) * one),
            [1, 0.9, 0.97, 0.86][c % 4] * (0.92 + Math.random() * 0.16),
          );
        let m = 0;
        for (const v of d) m = Math.max(m, Math.abs(v));
        for (let i = 0; i < d.length; i++) d[i] /= m;
        const s = cx.createBufferSource(),
          g = cx.createGain();
        g.gain.value = 0;
        s.buffer = b;
        s.loop = true;
        s.connect(g).connect(to);
        s.start();
        return { s, g };
      };
    const thump = make((d, at, a: number) => {
      let v = 0;
      for (let i = 0; i < one * 1.3; i++) {
        const t = i / R,
          up = Math.min(1, t * 90);
        v = v * 0.955 + (Math.random() * 2 - 1) * 0.045;
        d[(at + i + d.length) % d.length] +=
          a *
          up *
          (Math.exp(-t * 36) * (Math.sin(t * 6.283 * 46) * 0.8 + Math.sin(t * 6.283 * 92 + 0.5) * 0.45) + Math.exp(-t * 26) * v * 3.2);
      }
    });
    const slap = make((d, at, a: number) => {
      let v = 0,
        w = 0;
      for (let i = 0; i < one * 0.6; i++) {
        const t = i / R,
          x = Math.random() * 2 - 1;
        v = v * 0.8 + x * 0.2;
        w = w * 0.97 + x * 0.03;
        d[(at + i + d.length) % d.length] += a * Math.min(1, t * 700) * Math.exp(-t * 120) * (v - w + Math.sin(t * 6.283 * 210) * 0.5);
      }
    });
    return { thump, slap };
  }
  mute(on: boolean) {
    this.off = on;
    if (on) {
      this.voice.stop();
      globalThis.speechSynthesis?.cancel?.();
    }
  }
  duck(on: boolean) {
    if (this.cx && this.low) this.low.gain.setTargetAtTime(on ? 0.42 : 1, this.cx.currentTime, on ? 0.08 : 0.4);
  }
  update(sim: Sim, live: boolean, inside: boolean, seat = false) {
    const f = sim.f;
    if (!this.cx || !f) return;
    const t = this.cx.currentTime,
      to = (p, v: number, k = 0.12) => p.setTargetAtTime(v, t, k),
      T = f.type,
      P = T.prop,
      E = f.engines,
      V = Math.min(1.3, f.ias / 140),
      n = f.n1,
      dt = Math.max(1e-3, t - (this.at ?? t)),
      d = Math.max(20, sim.listen ?? 120);
    this.at = t;
    this.inside = inside;
    this.fighter = !!T.mil;
    // Doppler, distance and which end of the engine faces the listener
    const speed = clamp((d - (this.far ?? d)) / dt, -300, 300);
    this.far = d;
    this.slide = inside ? 0 : (this.slide ?? 0) + (speed - (this.slide ?? 0)) * Math.min(1, dt * 3);
    const dop = inside ? 1 : 340 / (340 + clamp(this.slide, -250, 250));
    let front = 0;
    if (!inside && sim.E?.eye && f.fwd) {
      const e = sim.E.eye;
      front = clamp(((e.x - f.p[0]) * f.fwd[0] + (e.y - f.p[1]) * f.fwd[1] + (e.z - f.p[2]) * f.fwd[2]) / d, -1, 1);
    }
    const near = inside ? (seat ? 0.85 : 0.5) : clamp(240 / d, 0.02, 1.25);
    to(this.out.gain, live && !this.off ? 0.42 * this.level * this.lift : 0);
    to(this.muffle.frequency, inside ? (P ? 1500 : seat ? 1100 : 750) + n * 500 : clamp(16000 * Math.exp(-d / 1400), 350, 16000));
    const run = E.filter((e) => e.n1 > 0.015 || e.run).length / E.length,
      jet = P ? 0 : T.turbo ? 0.42 : T.heli ? 0.5 : 1,
      F = FAN[T.id] ?? FAN.A320,
      rev = f.rev ?? 0,
      push = n ** 1.7,
      shaft = Math.max(1, F[1] * n) * dop,
      bpf = Math.min(6500, shaft * F[0]);
    to(this.core.g.gain, jet * near * run * (0.35 * Math.min(1, n * 5) + push * 1.7 * F[3]));
    to(this.core.k.frequency, 90 + n * 260);
    to(this.roar.g.gain, jet * near * push * (inside ? 0.9 : 1.1 - front * 0.6));
    to(this.roar.k.frequency, (240 + n * 620) * dop);
    to(this.tear.g.gain, jet * near * n ** 3 * (inside ? 0.05 : 0.16 * (1 - front * 0.8)));
    to(this.tear.k.frequency, 900 + n * 1100);
    to(this.back.g.gain, jet * near * rev * n * 3.2);
    to(this.back.k.frequency, 260 + n * 300);
    const ring = jet * near * (inside ? 1 : 0.9 + front * 0.6),
      whine = Math.min(1, n * 6) * run;
    to(this.fan[0].o.frequency, bpf || 1);
    to(this.fan[1].o.frequency, bpf * 0.997 || 1);
    to(this.fan[2].o.frequency, Math.min(9000, bpf * 2));
    to(this.fan[0].g.gain, ring * whine * F[2] * (0.018 + 0.03 * n));
    to(this.fan[1].g.gain, ring * whine * F[2] * (0.012 + 0.022 * n));
    to(this.fan[2].g.gain, ring * whine * 0.008);
    const saw = T.heli || T.turbo ? 0 : clamp((n - 0.72) / 0.2, 0, 1);
    for (const [i, b] of this.buzz.entries()) {
      to(b.o.frequency, shaft * (i ? 2 : 1));
      to(b.g.gain, ring * saw * (i ? 0.03 : 0.05));
    }
    const n2 = Math.max(0, ...E.map((e) => e.n2 ?? 0.55 * Math.min(1, e.n1 * 5) + e.n1 * 0.45));
    to(this.spool[0].o.frequency, (300 + n2 * 4300) * dop);
    to(this.spool[1].o.frequency, (180 + n2 * 1500) * dop);
    to(this.spool[0].g.gain, ring * Math.min(1, n2 * 3) * 0.01 * (inside ? 0.5 : 1));
    to(this.spool[1].g.gain, ring * Math.min(1, n2 * 3) * 0.016);
    const rpm = Math.max(0, n) * 2700,
      fire = P && n > 0.03;
    to(this.piston.s.playbackRate, clamp((rpm / 2400) * dop, 0.12, 1.4), 0.06);
    to(this.piston.g.gain, fire ? near * (E[0].run ? 0.55 + n * 0.75 : 0.25) : 0);
    to(this.blade.o.frequency, Math.max(1, (rpm / 60) * 2 * dop));
    if (!T.turbo) to(this.blade.g.gain, fire ? near * (0.03 + n * n * 0.24) : 0);
    {
      const nr = T.heli ? f.nr : 0,
        on = nr > 0.02,
        load = T.heli ? clamp(f.lift / (f.mass * 9.8), 0, 1.6) : 0,
        sink = T.heli ? clamp((-f.v[1] - 0.8) / 3.5, 0, 1) * clamp(1 - Math.abs(f.gs - 28) / 26, 0, 1) : 0,
        wake = clamp(sink * 0.9 + Math.max(0, load - 1.08) * 1.6 + (f.vrs ?? 0), 0, 1),
        C = this.chop,
        q = clamp(nr * dop, 0.05, 1.3),
        loud = near * Math.min(1, nr * 1.5) ** 1.6;
      to(C.thump.s.playbackRate, q, 0.05);
      to(C.slap.s.playbackRate, q, 0.05);
      to(C.thump.g.gain, on ? loud * (0.42 + 0.62 * load) * (inside ? 1.75 : 1.9) : 0);
      to(C.slap.g.gain, on ? loud * (0.1 + 0.16 * load + wake * 0.75) * (inside ? 1.0 : 1.35 + front * 0.3) : 0);
      if (T.turbo) {
        // six blades at 1,200 rpm: a 120 Hz drone from each side, beating slowly when the two do not quite match
        const p = E.map((e, i) => ({
            q: clamp((e.np ?? 0) * (1 + (i ? 0.004 : -0.004) * Math.sin(t * 0.13 + i)) * dop, 0.01, 1.3),
            a:
              ((e.np ?? 0) > 0.03 ? 1 : 0) *
              Math.min(1, (e.np ?? 0) * 1.6) ** 2 *
              (0.32 + 0.9 * Math.min(1.1, e.torque ?? 0) + (e.feather ? -0.15 : 0) + (f.rev ?? 0) * 0.7),
          })),
          I = inside ? (seat ? 1.35 : 0.8) : 1.15 + Math.max(0, 0.5 - Math.abs(front));
        to(this.blade.o.frequency, Math.max(1, 120 * p[0].q), 0.05);
        to(this.blade.g.gain, near * p[0].a * 0.4 * I);
        to(this.tail.o.frequency, Math.max(1, 120 * p[1].q), 0.05);
        to(this.tail.g.gain, near * p[1].a * 0.21 * I);
        for (const [i, k] of this.gears.entries()) {
          to(k.o.frequency, Math.max(1, (i ? 360 : 240) * p[i].q), 0.05);
          to(k.g.gain, near * p[i].a * (i ? 0.045 : 0.11) * I);
        }
      } else {
        to(this.tail.o.frequency, Math.max(1, 79 * q));
        to(this.tail.g.gain, on ? loud * (inside ? 0.035 : 0.085 * (1 - front * 0.4)) * (0.5 + 0.5 * Math.min(1, f.torque ?? 0)) : 0);
        for (const [i, k] of this.gears.entries()) {
          to(k.o.frequency, Math.max(1, (i ? 696 : 1392) * q));
          to(k.g.gain, on ? Math.min(1, nr) * (inside ? 0.03 : 0.006 * near) * (0.5 + 0.5 * Math.min(1, f.torque ?? 0)) : 0);
        }
      }
      if (T.heli && live && inside && !f.onGround && nr < 0.95 && (this.horn ?? 0) < t) {
        this.horn = t + 0.42;
        this.beep(760, 0.22, 0.06, 'square');
      }
    }
    const ab = E[0].ab ?? 0;
    to(this.burn.g.gain, near * ab * (inside ? 1.5 : 3.4 - front));
    to(this.burn.k.frequency, 130 + ab * 90);
    to(this.crackle.g.gain, T.mil && !inside ? near * (n ** 4 * 0.25 + ab * 0.9) * (0.75 - front * 0.5) : 0);
    if (T.mil && live && ab > 0.05 !== !!this.lit) {
      this.lit = ab > 0.05;
      if (this.lit) this.hit(inside ? 0.7 : 1.4 * near, 110, 0.7);
    }
    // Air, wheels, cabin
    const drag = (P ? 0.35 : f.gear * 0.35) + f.flap * 0.06 + (f.spoil ?? 0) * 0.35;
    to(this.wind.g.gain, V ** 1.8 * (0.2 + drag * 0.7) * (inside ? (seat ? 0.75 : 1) : 0.3));
    to(this.wind.k.frequency, 420 + V * 650);
    to(this.hush.g.gain, inside ? V * V * 0.05 : 0);
    to(this.rain.g.gain, sim.rain * (inside ? 0.05 + V * 0.05 : 0.03));
    to(
      this.pack.g.gain,
      inside && jet && (T.turbo ? E.some((e) => e.run) : sim.sys.air) && sim.sys.packs.some(Boolean) ? (seat ? 0.3 : 0.22) : 0,
    );
    to(this.roll.g.gain, f.onGround ? Math.min(1, f.gs / 45) * (inside ? 1.7 : 0.6) : 0);
    to(this.roll.k.frequency, 60 + f.gs * 1.2);
    to(this.apu.o.frequency, 260 + sim.sys.apu * 640);
    to(this.apu.g.gain, jet * sim.sys.apu * 0.012 * (inside ? 0.6 : near));
    to(this.apuAir.g.gain, jet * sim.sys.apu * (inside ? 0.05 : 0.3 * near));
    const live_ = sim.sys.dc ? 1 : 0;
    to(this.hum[0].o.frequency, 400);
    to(this.hum[0].g.gain, inside && jet ? live_ * 0.0016 : 0);
    to(this.hum[1].o.frequency, P ? 3100 : 800);
    to(this.hum[1].g.gain, inside ? live_ * 0.0009 : 0);
    {
      // the blade reaches the end of its stroke twice a turn
      const w = sim.sys.wipers,
        n = w && sim.sys.ac !== false && live && inside && !T.heli ? Math.floor((sim.time * (w === 2 ? 6.4 : 3.6)) / Math.PI) : 0;
      if (n && n !== this.wipe) this.cue('wiper', { level: seat ? 0.4 : 1, rate: w === 2 ? 1.5 : 1 });
      this.wipe = n;
    }
    const rate = (k: string, v: number) => {
        const w = this[k] ?? v;
        this[k] = v;
        return Math.abs(v - w) / dt;
      },
      legs = rate('wasGear', f.gear) > 0.004 && !T.fixedGear,
      flaps = rate('wasFlap', f.flap) > 0.004;
    to(this.motor[0].o.frequency, legs ? 118 : 90, 0.3);
    to(this.motor[0].g.gain, legs ? (inside ? 0.05 : 0.05 * near) : 0, 0.15);
    to(this.motor[1].o.frequency, flaps ? (P ? 170 : 236) : 180, 0.2);
    to(this.motor[1].g.gain, flaps ? (inside ? (seat ? 0.05 : 0.026) : 0.03 * near) : 0, 0.08);
    if (live) {
      if (this.legs && !legs) {
        this.hit(0.7, 160);
        setTimeout(() => this.hit(0.45, 220), 140);
      }
      this.legs = legs;
    }
    const near_ = !f.onGround && f.ias < f.stallSpeed() * 1.08 && live;
    to(this.shaker.o.frequency, P ? 1 : 21, 0.02);
    to(this.shaker.g.gain, near_ && T.maker === 'boeing' && inside ? 0.09 : 0, 0.02);
    if (near_ && P && (this.horn ?? 0) < t) {
      this.horn = t + 0.35;
      this.beep(430, 0.4, 0.05, 'sawtooth');
    }
    if (live && f.onGround && inside && f.gs > 3) {
      this.joint = (this.joint ?? 0) + f.gs * dt;
      if (this.joint > 7.5) {
        this.joint = 0;
        const k = Math.min(0.22, 0.04 + f.gs * 0.004);
        this.hit(k, 120, 0.16);
        setTimeout(() => this.hit(k * 0.8, 105, 0.16), clamp(12 / f.gs, 0.08, 1.2) * 1000);
      }
    }
    // The A320's transfer pump barks when one engine runs alone
    const lone = E.length === 2 && E.filter((e) => e.run && e.n1 > 0.1).length === 1;
    if ((T.base ?? T.id) === 'A320' && lone && f.onGround && live && (this.dog ?? 0) < t) {
      this.dog = t + 1.15;
      if ((this.barks = (this.barks ?? 0) + 1) < 9)
        for (let i = 0; i < 2; i++) setTimeout(() => this.bark(inside ? 0.05 : 0.08 * near), i * 330);
    }
    if (!lone) this.barks = 0;
  }
  shape(node, level: number, d: number, at = this.cx.currentTime) {
    const g = this.cx.createGain();
    g.gain.setValueAtTime(level, at);
    g.gain.exponentialRampToValueAtTime(0.0005, at + d);
    node.connect(g).connect(this.fx);
    return g;
  }
  hit(level: number, f: number, d = 0.9) {
    if (!this.cx || this.off) return;
    const s = this.cx.createBufferSource(),
      k = this.cx.createBiquadFilter();
    s.buffer = this.brown;
    k.type = 'lowpass';
    k.frequency.value = f;
    s.connect(k);
    this.shape(k, level * this.level, d);
    s.start(0, Math.random() * 2);
    s.stop(this.cx.currentTime + d + 0.1);
  }
  beep(f: number, d = 0.08, level = 0.05, type = 'sine') {
    if (!this.cx || this.off) return;
    const t = this.cx.currentTime,
      o = this.cx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    this.shape(o, level, d);
    o.start(t);
    o.stop(t + d);
  }
  bark(level: number) {
    if (!this.cx || this.off) return;
    const t = this.cx.currentTime,
      o = this.cx.createOscillator(),
      k = this.cx.createBiquadFilter();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(190, t);
    o.frequency.linearRampToValueAtTime(330, t + 0.1);
    o.frequency.linearRampToValueAtTime(150, t + 0.26);
    k.type = 'bandpass';
    k.frequency.value = 700;
    o.connect(k);
    this.shape(k, level, 0.3);
    o.start(t);
    o.stop(t + 0.3);
  }
  noiseAt(t: number, d: number, level: number, type: string, hz: number) {
    const s = this.cx.createBufferSource(),
      k = this.cx.createBiquadFilter(),
      g = this.cx.createGain();
    s.buffer = this.white;
    s.loop = true;
    k.type = type;
    k.frequency.value = hz;
    g.gain.setValueAtTime(level, t);
    g.gain.setValueAtTime(level, t + d * 0.7);
    g.gain.linearRampToValueAtTime(0, t + d);
    s.connect(k).connect(g).connect(this.end);
    s.start(t, Math.random());
    s.stop(t + d + 0.05);
  }
  /** Squelch, and the noise under a transmission. */
  burst(t: number, d: number, level: number) {
    this.noiseAt(t, d, level, 'bandpass', 1700);
  }
  hiss(a: number, b: number, level: number) {
    this.noiseAt(a, b - a, level, 'bandpass', 2200);
  }
  /** Plays one of the drawn sounds. after: seconds from now. Warnings are heard outside too, only fainter. */
  cue(name: CueName, { after = 0, level = 1, rate = 1 } = {}) {
    if (!this.cx || this.off) return;
    let b = this.cues.get(name);
    if (!b) {
      const d = draw(name, this.cx.sampleRate);
      b = this.cx.createBuffer(1, d.length, this.cx.sampleRate) as AudioBuffer;
      b.getChannelData(0).set(d);
      this.cues.set(name, b);
    }
    const s = this.cx.createBufferSource(),
      g = this.cx.createGain();
    s.buffer = b;
    s.playbackRate.value = rate;
    g.gain.value = levelOf(name) * level * (this.inside ? 1 : 0.5);
    s.connect(g).connect(this.fx);
    s.start(this.cx.currentTime + after);
  }
  /** A switch under the finger. One touch often runs through several commands; only the first is heard. */
  touch(name: CueName) {
    const now = performance.now();
    if (now - this.touched < 60 && name !== 'detent') return;
    this.touched = now;
    this.cue(name, { rate: 0.96 + Math.random() * 0.08, level: 0.9 + Math.random() * 0.2 });
  }
  click() {
    this.touch('button');
  }
  chime() {
    this.beep(587, 1.1, 0.09);
    setTimeout(() => this.beep(466, 1.4, 0.08), 320);
  }
  chimes(level: string | number | string[]) {
    if (level === 3) {
      for (let i = 0; i < 3; i++) setTimeout(() => this.beep(1000, 0.18, 0.09, 'triangle'), i * 260);
    } else this.beep(760, 0.5, 0.07);
  }
  thump(sink: number) {
    this.hit(Math.min(2.4, 0.5 + sink * 0.5), 240);
    setTimeout(() => this.hit(0.4, 500, 0.4), 60);
    this.chirp();
    setTimeout(() => this.chirp(), 70);
  }
  chirp() {
    if (!this.cx || this.off) return;
    const s = this.cx.createBufferSource(),
      k = this.cx.createBiquadFilter(),
      t = this.cx.currentTime;
    s.buffer = this.white;
    k.type = 'bandpass';
    k.Q.value = 7;
    k.frequency.setValueAtTime(1500, t);
    k.frequency.linearRampToValueAtTime(900, t + 0.22);
    s.connect(k);
    this.shape(k, 0.5, 0.24);
    s.start(0, Math.random());
    s.stop(t + 0.3);
  }
  crash() {
    this.hit(3, 700);
    setTimeout(() => this.hit(2, 2500, 1.6), 90);
  }
  thunder(far: number) {
    setTimeout(() => {
      this.hit(3.2 / (1.4 + far), 150, 2.6);
      setTimeout(() => this.hit(1.9 / (1.4 + far), 90, 3), 500);
    }, far * 2900);
  }
  // ---------- voices ----------
  voices() {
    return (this.v ??= globalThis.speechSynthesis?.getVoices?.().filter((v) => /^en/i.test(v.lang)) ?? []);
  }
  /** The device's own voice, for a line that was not recorded. */
  read(text: string, who = 0, fast = 1.12) {
    if (this.off || !this.cx) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = fast;
      const v = this.voices();
      if (v.length) u.voice = v[who % v.length];
      u.pitch = [1, 0.85, 1.1, 0.95][who % 4];
      speechSynthesis.speak(u);
    } catch {
      /* no voices here */
    }
  }
  /** Radio call. Returns how long it takes. */
  radio(text, set) {
    const guess = 1 + text.length * 0.055;
    if (this.off || !this.cx) return Math.min(6, guess);
    const V = this.voice;
    let k = V.split(set, text);
    if (!k && ['gnd', 'twr', 'app'].includes(set))
      for (const o of ['twr', 'gnd', 'app'])
        if (o !== set && (k = V.split(o, text))) {
          set = o;
          break;
        }
    if (!k) {
      this.read(text, ['twr', 'me', 'oth', 'gnd', 'app'].indexOf(set), 1.18);
      return Math.min(9, guess);
    }
    V.stop('guide');
    V.speak(set, k, set === 'me' ? 'mic' : 'radio', set === 'me' ? 1.15 : 1, 'radio');
    return V.plan(set, k) + 0.45;
  }
  /** The other pilot's callouts and the aircraft's own voice. */
  say(text: string, set = 'me') {
    const V = this.voice,
      k = V.split(set, set === 'box' ? text.replace(/,/g, '') : text);
    if (k) V.speak(set, k, set === 'me' ? 'mic' : 'box', 1, 'call');
    else this.read(text);
  }
  alarm(text: string, gap = 2200) {
    const now = performance.now();
    if (now - (this.rang ?? 0) < gap) return;
    this.rang = now;
    const V = this.voice;
    V.stop('guide');
    if (this.fighter)
      return this.betty(
        { 'whoop whoop, pull up': 'b.pull', 'terrain ahead': 'b.altitude', 'stall, stall': 'b.warning', 'too low, gear': 'b.warning' }[
          text
        ] ?? 'b.caution',
      );
    this.say(text, 'box');
  }
  /** The fighter's own recorded voice. */
  betty(k: string) {
    const V = this.voice;
    if (this.cx && !this.off && V.index?.tutor?.[k]) V.speak('tutor', [k], 'box', 1, 'call');
  }
}
