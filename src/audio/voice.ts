// Recorded voices: controllers, crew, other pilots, warnings, cabin announcements and the spoken guide.
import { phrases, spoken } from './words';
import type { Sound } from './sound';
/** Finds the recorded clips for a sentence, loads them and plays them one after another. */
export class Voice {
  missing: any;
  rooms: {};
  sound: Sound;
  packs: Map<any, any>;
  clips: Map<any, any>;
  queue: any[];
  busy: {};
  level: { radio: number; guide: number };
  ready: Promise<any>;
  index: any;
  hold: boolean;
  constructor(sound: Sound) {
    this.sound = sound;
    this.packs = new Map();
    this.clips = new Map();
    this.queue = [];
    this.busy = {};
    this.level = { radio: 1, guide: 1 };
    this.ready = fetch('voices/index.json')
      .then((r) => {
        if (!r.ok) throw Error(r.status as any);
        return r.json();
      })
      .then((j) => (this.index = j))
      .catch(() => (this.index = null));
  }
  /** Seconds a line takes, or null when a word was never recorded. */
  plan(set: string, keys: string[]) {
    const I = this.index?.[set];
    if (!I) return null;
    let t = 0;
    for (const k of keys) {
      if (k === ',') {
        t += 0.13;
        continue;
      }
      if (!I[k]) return null;
      t += I[k][2] / 1000 + 0.035;
    }
    return t;
  }
  split(set: string, text: string) {
    const I = this.index?.[set];
    if (!I) return null;
    const k = phrases(text, (w: number) => w in I);
    if (!k) (this.missing ??= new Set()).add(`${set}: ${spoken(text)}`);
    return k;
  }
  /** A phrase is stored as place, length and milliseconds, and the name of its file when that is not the one of the voice. */
  pack(set: string) {
    if (!this.packs.has(set))
      this.packs.set(
        set,
        fetch(`voices/${set}.mp3`)
          .then((r) => {
            if (!r.ok) throw Error(r.status as any);
            return r.arrayBuffer();
          })
          .catch((e) => {
            this.packs.delete(set);
            throw e;
          }),
      );
    return this.packs.get(set);
  }
  async clip(set: string, key: string) {
    const id = set + key;
    if (this.clips.has(id)) return this.clips.get(id);
    const job = (async () => {
      const [at, len, , file] = this.index[set][key],
        b = await this.sound.cx.decodeAudioData((await this.pack(file ?? set)).slice(at, at + len)),
        d = b.getChannelData(0);
      let i = 0,
        j = d.length - 1;
      while (i < j && Math.abs(d[i]) < 0.012) i++;
      while (j > i && Math.abs(d[j]) < 0.012) j--;
      b.from = Math.max(0, i / b.sampleRate - 0.012);
      b.to = Math.min(b.duration, j / b.sampleRate + 0.03);
      return b;
    })();
    this.clips.set(id, job);
    if (this.clips.size > 260) this.clips.delete(this.clips.keys().next().value);
    job.catch(() => this.clips.delete(id));
    return job;
  }
  /** Where a kind of voice is heard: headset, loudspeaker or cabin. */
  room(kind: string) {
    this.rooms ??= {};
    if (this.rooms[kind]) return this.rooms[kind];
    const cx = this.sound.cx,
      inn = cx.createGain(),
      out = cx.createGain(),
      f = (type: string, hz: number, q = 0.7) => {
        const k = cx.createBiquadFilter();
        k.type = type;
        k.frequency.value = hz;
        k.Q.value = q;
        return k;
      };
    let chain = [inn];
    if (kind === 'radio') {
      const w = cx.createWaveShaper(),
        n = 512,
        c = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * 2 - 1;
        c[i] = Math.tanh(x * 3.2) * 0.62;
      }
      w.curve = c;
      const z = cx.createDynamicsCompressor();
      z.threshold.value = -22;
      z.ratio.value = 6;
      chain.push(f('highpass', 380), f('peaking', 1700, 0.8), w, f('lowpass', 2900), f('lowpass', 3300), z);
      chain[2].gain.value = 5;
    } else if (kind === 'mic') chain.push(f('highpass', 220), f('lowpass', 4200));
    else if (kind === 'cabin') {
      chain.push(f('highpass', 320), f('peaking', 1200, 0.6), f('lowpass', 4600));
      chain[2].gain.value = 4;
      const r = cx.createConvolver(),
        L = Math.floor(cx.sampleRate * 0.45),
        b = cx.createBuffer(1, L, cx.sampleRate),
        d = b.getChannelData(0);
      for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / L) * 7);
      r.buffer = b;
      const wet = cx.createGain();
      wet.gain.value = 0.16;
      chain[3].connect(r);
      r.connect(wet);
      wet.connect(out);
    } else if (kind === 'box') chain.push(f('highpass', 260), f('lowpass', 5200));
    for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);
    chain[chain.length - 1].connect(out);
    out.connect(this.sound.end);
    return (this.rooms[kind] = { inn, out });
  }
  /** Speaks at once. Resolves when finished. */
  async speak(set: string, keys: string[], kind = 'mic', gain = 1, group = kind) {
    const S = this.sound,
      cx = S.cx;
    if (!cx || S.off || !this.index?.[set]) return false;
    const token = (this.busy[group] = {});
    S.duck(true);
    try {
      const list = await Promise.all(keys.map((k) => (k === ',' ? null : this.clip(set, k))));
      if (this.busy[group] !== token || S.off) return false;
      const R = this.room(kind);
      R.out.gain.value = gain * this.level[group === 'guide' || group === 'cabin' ? 'guide' : 'radio'];
      let t = cx.currentTime + 0.05;
      const t0 = t,
        src = ((token as any).src = []);
      if (kind === 'radio') {
        S.burst(t, 0.03, 0.05);
        t += 0.07;
      }
      for (const b of list) {
        if (!b) {
          t += 0.13;
          continue;
        }
        const s = cx.createBufferSource();
        s.buffer = b;
        s.connect(R.inn);
        s.start(t, b.from, b.to - b.from);
        src.push(s);
        t += b.to - b.from + (set === 'guide' || set === 'tutor' ? 0.12 : 0.02);
      }
      if (kind === 'radio') {
        S.hiss(t0, t + 0.12, 0.012 * gain * this.level.radio);
        S.burst(t + 0.1, 0.09, 0.07 * this.level.radio);
        t += 0.18;
      }
      await new Promise((r) => setTimeout(r, Math.max(0, (t - cx.currentTime) * 1000)));
      return true;
    } catch (e) {
      console.warn('voice', set, e.message);
      return false;
    } finally {
      if (this.busy[group] === token) this.busy[group] = null;
      if (!Object.values(this.busy).some(Boolean)) S.duck(false);
      this.next();
    }
  }
  stop(group?: string) {
    for (const g of group ? [group] : Object.keys(this.busy)) {
      const t = this.busy[g];
      if (t) {
        t.src?.forEach((s) => {
          try {
            s.stop();
          } catch {
            /* already over */
          }
        });
        this.busy[g] = null;
      }
    }
    if (!group || group === 'guide') this.queue = this.queue.filter((q) => group && q.group !== 'guide');
    if (!Object.values(this.busy).some(Boolean)) this.sound.duck(false);
  }
  /** Guide and cabin lines wait for the radio. now: drop what is being said. */
  later(set: string, keys: string[], group: string, { now = false, pri = 0 } = {}) {
    if (this.plan(set, keys) === null) return false;
    if (now) this.stop('guide');
    if (!pri) this.queue = this.queue.filter((q) => q.group !== group || q.pri);
    this.queue.push({ set, keys, group, pri });
    this.next();
    return true;
  }
  next() {
    if (
      (this.busy as any).guide ||
      (this.busy as any).cabin ||
      (this.busy as any).radio ||
      (this.busy as any).mic ||
      this.hold ||
      !this.queue.length ||
      !this.sound.cx ||
      this.sound.off
    )
      return;
    const q = this.queue.shift();
    if (q.group === 'cabin') {
      this.sound.chime();
      this.hold = true;
      setTimeout(() => {
        this.hold = false;
        this.speak(q.set, q.keys, 'cabin', 0.95, 'cabin');
      }, 900);
    } else this.speak(q.set, q.keys, 'plain', 0.95, 'guide');
  }
}
