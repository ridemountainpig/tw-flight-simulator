// The simulator: one flight in one world, its controls, its loop and its events. Panels and menus are in ui.js.
import { THREE, V, LITE, DEG, KT, FT, NM, clamp, mix, smooth, wrap, angle, hashText } from './core/core';
import { BREEZE, Engine, NEXT, PATCHY, WEATHER, sunFor } from './render/engine';
import { Terrain, mapped } from './world/terrain';
import { net } from './core/net';
import { Airport, GroundPaint, AIRPORTS, airportData, at } from './world/airport';
import { Aircraft, model } from './aircraft/aircraft';
import { TYPES } from './flight/types';
import { Flight, Autopilot, rotate } from './flight/physics';
import { Systems } from './flight/systems';
import { Plan, highest } from './flight/nav';
import { Cockpit } from './cockpit/cockpit';
import * as I from './cockpit/instruments';
import { Traffic, Ground, Guide, Puffs, Prop } from './world/traffic';
import { ATC } from './flight/atc';
import { Pilot } from './flight/pilot';
import { Quadrant } from './ui/quadrant';
import { Salon } from './passengers/salon';
import { ownCallsign } from './world/airlines';
import { Coach } from './ui/guide';
import { Sound } from './audio/sound';
import { Alerts } from './audio/alerts';
import { commandCue, switchCue } from './audio/cues';
import { Cameras, quick } from './render/cameras';
import { Keeper } from './play/hangar';
import { CHALLENGES, LESSONS, Replay, grade, settle, points, save, logbook, openMap } from './play/play';
import { REGION, overseas, type Overseas } from './core/region';
import { PLACES, TOWERS } from './core/places';
import { Mission } from './play/events';
import { UI } from './ui/ui';
import { Hud } from './ui/hud';
import { BigMap } from './ui/bigmap';
import { Planner } from './ui/planner';
import { fuelFor, named, readMarks, type Waypoint } from './flight/waypoints';
import { Names, locate } from './ui/names';
import { Advisor } from './ui/advice';
import { Tutor } from './play/tutor';
import { Drill } from './play/drills';
import type { AircraftType, AirportData, Crossing, FlightOptions, RunwayEnd, Settings, Stand, Vec, Weather, World } from './core/domain';
import type { Sunbeam } from './cockpit/cabin';
import { touch } from './cockpit/tablet';
import { COMMA, label, tr } from './core/lang';

const $ = (id: string): any => document.getElementById(id),
  coarse = matchMedia('(pointer:coarse)').matches,
  small = LITE,
  hyp = Math.hypot;

/** The whole simulator. advance() moves time forward, render() draws one frame. */
export class Sim {
  from: any;
  click: any;
  beam: Sunbeam;
  setRate1: any;
  stopping: any[];
  padWas: {};
  walk: {};
  lists: any;
  api: any;
  dt: number;
  small: boolean;
  coarse: boolean;
  hold: boolean;
  inCloud: number;
  set: Settings;
  mode: string;
  time: number;
  rate: number;
  paused: boolean;
  live: boolean;
  minuteOfDay: number;
  lap: { at: number; run: boolean } | null;
  day0: number;
  warn: string;
  weather: Weather;
  rain: number;
  sky: {
    i: number;
    was: number[];
    to: number[];
    run: number;
    left_: number;
    slow: boolean;
    ice: number;
    rain: number;
    patchy: number;
    wet: number;
    ran: number;
    v: THREE.Vector3;
    eye?: THREE.Vector3;
    left?: number;
  };
  held: Set<any>;
  stick: { x: number; y: number; on: boolean; cx?: any; cy?: any };
  acc: number;
  replay: Replay;
  said: Set<any>;
  squawk: string;
  qnh: number;
  flightMinutes: number;
  surprise: number;
  E: Engine;
  terrain: Terrain;
  ui: UI;
  paint: GroundPaint;
  guide: Guide;
  puffs: Puffs;
  cams: Cameras;
  sound: Sound;
  alerts = new Alerts(this);
  coach: Coach;
  fx: { touch: (q: any) => void };
  world: World;
  towers: (number | Prop)[][];
  f: Flight;
  ap: Autopilot;
  sys: Systems;
  traffic: Traffic;
  ground: Ground;
  atc: ATC;
  pilot: Pilot;
  hud: Hud;
  bigMap: BigMap;
  planner: Planner;
  names: Names;
  advice: Advisor;
  tutor: Tutor;
  drill: Drill;
  last: number;
  calm: number;
  near_: number;
  sunny: number;
  flash: number;
  bolt: number;
  hn: number;
  loadingAirport: string;
  airport: Airport;
  nextLook: number;
  plane: Aircraft;
  pit: Cockpit;
  salon: Salon;
  previewing: number;
  shifted: { at: number; throttle: number; thr: boolean };
  stand: Stand;
  trafficAt: any;
  shown: boolean;
  opt: FlightOptions;
  mission: Mission;
  dest: AirportData;
  dep: RunwayEnd;
  arr: RunwayEnd;
  callsign: string;
  goalStand: Stand;
  keeper: Keeper;
  route: any;
  taxi: any;
  tour: any[];
  reported: boolean;
  landings: number;
  score: { score: number; parts: (string | number)[][]; along: number; off: number; letter: string; on: boolean };
  challenge: any;
  job: any;
  lesson: { l: any; i: number; m: {}; at?: any; hand?: any };
  target: { id: any; brief: boolean; q?: any };
  time0: number;
  hovering: { alt: any };
  plan: Plan;
  scratch: any;
  spin: number;
  run: any;
  lit: any;
  litAt: number;
  rt: number;
  drag: Map<any, any>;
  quadrant: Quadrant;
  padT: number;
  lifting: boolean;
  settle: boolean;
  show: any;
  tick: number;
  heard: any;
  scoreEnd: any;
  bump: number;
  delta: number;
  listen: number;
  ms: number;
  tuneAt: number;
  constructor() {
    this.small = small;
    this.coarse = coarse;
    this.hold = location.hash === '#hold';
    this.inCloud = 0;
    this.set = {
      sound: true,
      labels: true,
      guide: true,
      radio: true,
      copilot: true,
      easy: true,
      speech: true,
      guideVoice: true,
      hud: true,
      headUp: true,
      names: false,
      planes: true,
      quality: 'auto',
      season: [3, 3, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3][new Date().getMonth()],
      ...save.get('settings', {}),
    };
    this.mode = 'load';
    this.time = 0;
    this.rate = 1;
    this.paused = false;
    this.live = false;
    this.minuteOfDay = 600;
    this.day0 = Date.now();
    this.warn = '';
    this.weather = { i: 1, wind: 8, from: 40, gust: 0 };
    this.rain = 0;
    this.sky = { i: -1, was: [], to: [], run: 0, left_: 0, slow: false, ice: 0, rain: 0, patchy: 1, wet: 0, ran: 0, v: V() };
    this.held = new Set();
    this.stick = { x: 0, y: 0, on: false };
    this.acc = 0;
    this.replay = new Replay();
    this.said = new Set();
    this.squawk = '2000';
    this.qnh = 1013;
    this.flightMinutes = 0;
  }
  async boot() {
    const E = (this.E = new Engine($('view'), small)),
      T = (this.terrain = new Terrain(E.r, small));
    E.attach(T);
    this.ui = new UI(this);
    this.guard();
    this.ui.progress(REGION.loading, 0.08);
    for (;;)
      try {
        await T.start();
        break;
      } catch (e) {
        console.warn(e);
        T.packs.clear();
        T.tiles.clear();
        await this.ui.failed(e);
        this.ui.progress(REGION.loading, 0.08);
      }
    this.ui.progress(tr('準備飛機與儀表'), 0.9);
    await new Promise((r) => setTimeout(r, 30));
    this.paint = new GroundPaint(E.r, T, small);
    this.guide = new Guide(T);
    this.puffs = new Puffs(T, small);
    this.cams = new Cameras(this);
    this.sound = new Sound();
    this.sound.mute(!this.set.sound);
    this.sound.watch();
    this.coach = new Coach(this);
    this.volumes();
    this.fx = { touch: (q) => this.smoke(q.p, q.type, q.heading, q.gs) };
    this.world = {
      ground: (x, z) => T.ground(x, z),
      wet: (x, z) => T.wet(x, z) && !T.keepOut(x, z),
      paved: (x, z) => this.airport?.paved(x, z) ?? false,
      wind: (p) => this.windAt(p),
      cloud: (p) => T.cloudAt(...(p as [any, any, any])),
      hits: (p, t) => this.hits(p, t),
      slick: 0,
      warm: 7,
    };
    this.towers = TOWERS.map(([shape, x, z]) => [new Prop(T, shape()), x, z]);
    this.f = new Flight(this.world, TYPES.A320);
    this.ap = new Autopilot(this.f);
    this.sys = new Systems(this);
    this.traffic = new Traffic(this);
    this.ground = new Ground(this);
    this.keeper = new Keeper(this);
    this.atc = new ATC(this);
    this.pilot = new Pilot(this);
    this.hud = new Hud(this);
    this.bigMap = new BigMap(this);
    this.planner = new Planner(this);
    this.names = new Names(this, $('names'));
    this.advice = new Advisor(this, $('advice'));
    this.tutor = new Tutor(this);
    this.drill = new Drill(this);
    this.inputs();
    this.applyWeather(1);
    const inbound = this.incoming();
    this.ui.ready();
    this.mode = 'menu';
    if (this.eased) this.note(tr('上次飛行中斷了，已改用省電畫質。可以在設定裡改回來。'), true, 8000);
    this.last = performance.now();
    if (!this.hold) requestAnimationFrame((t) => this.frame(t));
    if (inbound) {
      // the menu afterwards offers the flight back
      Object.assign(this.ui.o, { type: inbound.type, livery: inbound.livery, from: inbound.to, to: inbound.cross.from });
      Object.assign(this.ui.o, { runway: '', arrive: '', stand: '', via: [], home: false, kept: '' });
      this.ui.last = inbound;
      $('veil').hidden = true; // no menu comes first, so nothing else takes the cover away
      await this.begin(inbound);
      if ((this.mode as string) === 'fly') save.set('crossing', null);
    }
  }
  /** A phone that runs out of memory closes the page without a word. A mark kept while flying tells the next start, which then takes the light picture quality. */
  guard() {
    const E = this.E,
      mark = (this.mark = () => save.set('flying', small && this.mode !== 'menu' && !document.hidden));
    E.onLost = () => {
      save.set('flying', small);
      (window as any).loadFail(tr('手機的繪圖記憶體不足，畫面中斷了。請按一下重新載入。'), () => location.reload());
      $('load').hidden = false;
    };
    if (save.get('flying')) {
      save.set('flying', false);
      if (small && this.set.quality !== 'low') {
        this.set.quality = 'low';
        this.store();
        this.eased = true;
      }
    }
    this.light();
    document.addEventListener('visibilitychange', mark);
    addEventListener('pagehide', () => save.set('flying', false));
    setInterval(mark, 4000);
  }
  eased = false;
  mark = () => {};
  /** Sizes that go with the chosen picture quality. */
  light() {
    const low = this.set.quality === 'low';
    if (low) {
      this.terrain.tier = Math.max(1, this.terrain.tier);
      this.E.scale = Math.min(this.E.scale, 0.7);
    }
    this.E.dense = small && low ? 1.8 : 0;
    this.E.dirty = true;
  }
  note(t: string, alarm?: boolean, ms?: number) {
    this.ui.note(t, alarm, ms);
  }
  store() {
    save.set('settings', this.set);
  }

  // ---------- world ----------
  windAt(p: number[], steady?: boolean) {
    const w = this.weather,
      h = Math.max(0, p[1] - this.terrain.ground(p[0], p[2])),
      up = 0.7 + Math.min(1, h / 500) * 0.45 + Math.min(1, h / 6000) * 0.9;
    let k = w.wind * KT * up,
      a = w.from * DEG,
      y = 0;
    if (!steady) {
      const t = this.time;
      if (w.gust) {
        const g = Math.sin(t * 0.9) * 0.5 + Math.sin(t * 0.37 + 2) * 0.35 + Math.sin(t * 2.3) * 0.25;
        k += w.gust * KT * Math.max(-0.5, g);
        a += Math.sin(t * 0.6) * 0.012 * w.gust;
      }
      const rough =
        (w.i >= 4 && w.i < 6 ? 1.3 : 0.25) +
        (w.i === 7 ? Math.min(1, this.rain) * 0.9 : 0) +
        (h < 900 ? w.wind * 0.018 : 0) +
        this.inCloud * (w.i === 5 ? 4 : 1.6);
      y = rough * (Math.sin(t * 1.9 + p[0] * 0.004) * 0.35 + Math.sin(t * 3.7) * 0.2) * Math.min(1, h / 40);
      k += rough * Math.sin(t * 2.7 + 1) * 0.3;
    }
    return [-Math.sin(a) * k, y, Math.cos(a) * k];
  }
  windText() {
    const w = this.weather;
    return w.wind < 2
      ? tr('無風')
      : tr`風向 ${String(Math.round(wrap(w.from) / 10) * 10).padStart(3, '0')}，${Math.round(w.wind)} 節${w.gust ? tr`，陣風 ${Math.round(w.wind + w.gust)}` : ''}`;
  }
  skyWord() {
    return [
      'Sky clear',
      'Few clouds',
      'Scattered clouds',
      'Overcast',
      'Rain, overcast',
      'Thunderstorm, heavy rain',
      'Fog, visibility three hundred meters',
      'Scattered clouds',
    ][this.weather.i];
  }
  /** Moves the sky towards the chosen weather. It arrives as a front that comes over the horizon with the wind: clouds first, then their rain, and rain ends before the sky opens. k = 1 jumps there. */
  applyWeather(k: number) {
    const T = this.terrain,
      u = T.u,
      i = this.weather.i,
      f = this.E.fu,
      S = this.sky,
      jump = k >= 1,
      dt = k * 2,
      e = this.E.eye,
      X = e.x / 1000,
      Z = e.z / 1000,
      F = u.uFront.value;
    // a sky: share covered, base, top, haze, rain, fog, heaps, ice cloud, towers, how patchy the rain is
    const spec = (n: number) => [...(WEATHER[n].slice(1) as number[]), PATCHY[n]],
      here_ = () => {
        const b = T.behind(X, Z),
          v = S.was.map((q, n) => mix(q, S.to[n], b));
        v[4] = mix(S.was[4], S.to[4], S.to[4] > S.was[4] ? smooth(0.45, 1, b) : smooth(0, 0.55, b));
        return v;
      };
    if (jump || S.i < 0) {
      S.was = S.to = spec(i);
      S.i = i;
      F.w = 0;
    } else if (S.i !== i) {
      S.was = here_();
      S.to = spec(i);
      S.i = i;
      const w = this.windAt([0, 1500, 0], true),
        l = Math.hypot(w[0], w[2]);
      if (l > 0.5) F.set(w[0] / l, w[2] / l, 0, 14);
      else F.set(0.7, 0.7, 0, 14);
      F.z = X * F.x + Z * F.y - 34;
      S.run = 0;
      S.slow = S.left_ > 0;
      S.left_ = 0;
    }
    if (F.w > 0) {
      const v = dt * (S.slow ? 0.55 : 2.2);
      F.z += v;
      S.run += v;
      if (F.z - X * F.x - Z * F.y > 170 || S.run > 260) {
        S.was = S.to;
        F.w = 0;
      }
    }
    // The noise that makes the clouds is close to a bell curve, so the share of sky to cover gives the level to cut it at.
    const cut = (v: number[]) => {
        const c = clamp(v[0], 0.01, 0.99),
          h = v[6],
          sd = T.spread.sd * Math.hypot(0.5 - 0.2 * h, 0.36, 0.14 + 0.2 * h);
        return T.spread.mean + (sd * ((1 - c) ** 0.135 - c ** 0.135)) / 0.1975 - 0.035;
      },
      set = (q, v: number[]) => q.value.set(cut(v), v[1], v[2], v[6]),
      high = (v: number[]) => v[8] || v[2];
    set(u.uOld, S.was);
    set(u.uNew, S.to);
    const now = here_();
    u.uTower.value.set(high(S.was), high(S.to), S.was[4], S.to[4]);
    f.uVeil.value.set(S.was[7], S.to[7]);
    u.uCover.value = now[0];
    u.uBase.value = now[1];
    u.uTop.value = now[2];
    u.uHaze.value = now[3];
    S.rain = now[4];
    f.uFog.value = now[5];
    S.ice = now[7];
    S.patchy = now[9];
    this.E.storm = S.rain;
    u.uBoil.value = (this.time * 0.0017) % 10.4;
    const km = e.y / 1000,
      under = smooth(u.uBase.value + 0.5, u.uBase.value, km);
    u.uShower.value.set(
      F.w > 0 ? Math.max(S.was[4], S.to[4]) : S.rain,
      S.patchy,
      smooth(0.7, 0.95, u.uCover.value) * under * (0.55 + 0.45 * Math.min(1, S.rain)) * (1 - 0.5 * f.uFog.value),
    );
    const here = this.rainAt(e.x, e.z) * under;
    this.rain = jump ? here : mix(this.rain, here, Math.min(1, dt * 0.8));
    S.wet = jump
      ? here > 0.03 || S.to[4] > 0.5
        ? 1
        : 0
      : clamp(S.wet + (this.rain > 0.04 ? dt * (0.02 + this.rain * 0.1) : -dt / 150), 0, 1);
    u.uWet.value = S.wet;
    u.uWaves.value = mix(u.uWaves.value, 0.6 + this.weather.wind / 16, jump ? 1 : Math.min(1, dt / 8));
    f.uRain.value = this.rain;
    if (this.weather.auto && this.mode === 'fly' && !jump && (S.left = (S.left ?? 240) - dt) < 0) {
      S.left = 240 + Math.random() * 240;
      const n = NEXT[i];
      this.weather.i = n[(Math.random() * n.length) | 0];
      S.left_ = 1;
      {
        const w = this.weather,
          b = BREEZE[w.i];
        w.calm ??= w.wind;
        w.aim = [clamp(w.calm + b[0], 0, 40), b[1]];
      }
      this.note(tr`天氣正在轉為${WEATHER[this.weather.i][0]}`, false, 4000);
    }
    {
      const w = this.weather;
      if (w.auto && w.aim && !jump) {
        const q = Math.min(1, dt / 45) * T.behind(X, Z);
        w.wind = mix(w.wind, w.aim[0], q);
        w.gust = mix(w.gust ?? 0, w.aim[1], q);
        if (w.gust < 0.5 && !w.aim[1]) w.gust = 0;
      }
    } // the wind follows the front
    this.world.slick = u.uWet.value * (0.5 + Math.min(1, this.rain) * 0.5);
    const d = this.minuteOfDay / 60;
    this.world.warm = [7, 13, 9, 2][this.set.season] + 3.5 * Math.cos(((d - 14) / 12) * Math.PI) - Math.min(1, this.rain) * 2;
    const date = Date.UTC(new Date(this.day0).getFullYear(), [3, 6, 9, 0][this.set.season], 15) + (d - REGION.zone) * 36e5;
    u.uSnow.value.set(...REGION.snow[this.set.season]);
    u.uSun.value.set(...sunFor(date, ...REGION.sun));
    u.uNight.value = smooth(0.04, -0.12, u.uSun.value.y);
  }
  /** Rain falling at a place. Mirrors the shader. */
  rainAt(x: number, z: number) {
    const T = this.terrain,
      u = T.u,
      q = u.uTower.value,
      k = T.behind(x / 1000, z / 1000),
      a = mix(q.z, q.w, q.w > q.z ? smooth(0.45, 1, k) : smooth(0, 0.55, k));
    if (a < 0.004) return 0;
    return a * mix(1, 1.7 * smooth(0.42, 0.62, T.cells(x / 1000 - u.uDrift.value.x, z / 1000 - u.uDrift.value.y)), this.sky.patchy);
  }
  /** How the drops pass the camera: they fall at 8 m/s, carried by the wind, and the camera flies through them. */
  fall(eye: THREE.Vector3, dt: number, inside: boolean) {
    const F = this.E.fu,
      S = this.sky,
      A = F.uFallAt.value;
    if (dt > 0 && S.eye) {
      const v = eye.clone().sub(S.eye).divideScalar(dt);
      if (v.length() < 400) S.v.lerp(v, Math.min(1, dt * 8));
    }
    S.eye = eye.clone();
    if (F.uRain.value <= 0.004) return;
    const w = this.windAt([eye.x, eye.y, eye.z], true),
      rel = V(S.v.x - w[0], S.v.y + 8, S.v.z - w[2]),
      speed = rel.length();
    F.uFall.value.set(rel.x / speed, rel.y / speed, rel.z / speed, speed);
    S.ran = (S.ran + speed * dt) % 4096;
    A.set(
      S.ran,
      2 ** Math.ceil(Math.log2(Math.max(0.9, speed * 0.075))),
      inside ? 3.4 : 1.7,
      Math.min(1, 0.25 + F.uRain.value * 0.75) * Math.min(1, F.uRain.value * 6),
    );
    const u = this.terrain.u,
      l = u.uLampPos.value;
    F.uBeam.value.set(l.x, l.y, l.z, u.uLamp.value * u.uNight.value);
    F.uBeamDir.value.copy(u.uLampDir.value);
  }
  /** Lightning: one soft glow inside a storm cell that fades, never a strobe; some strokes reach the ground. Thunder follows at the speed of sound. */
  storm(dt: number) {
    const T = this.terrain,
      u = T.u,
      B = this.E.fu.uBolt.value,
      glow = u.uFlashSky;
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt);
      const t = 0.7 - this.flash,
        v = Math.min(1, t / 0.06) * Math.exp(-Math.max(0, t - 0.06) * 6) * Math.min(1, this.flash / 0.1);
      B.w = this.bolt * v;
      glow.value = B.w * this.near_ * 0.5;
      if (!this.flash) B.w = glow.value = 0;
      return;
    }
    B.w = glow.value = 0;
    if (
      u.uTower.value.w < 0.5 ||
      this.time < (this.calm ?? 0) ||
      !this.E.F ||
      Math.random() > dt * (this.weather.i === 5 ? 0.16 : this.weather.i === 7 ? 0.03 : 0)
    )
      return;
    const e = this.E.eye,
      F = this.E.F;
    let best = 0,
      at = null;
    for (let n = 0; n < 14; n++) {
      const a = Math.atan2(F.x, -F.z) + (Math.random() - 0.5) * (n < 9 ? 1.6 : 6.28),
        d = 2500 + Math.random() ** 1.3 * 26000,
        x = e.x + Math.sin(a) * d,
        z = e.z - Math.cos(a) * d,
        r = this.rainAt(x, z);
      if (r > best) {
        best = r;
        at = [x, z, d];
      }
      if (r > 0.8) break;
    }
    if (!at || best < 0.35) return;
    this.flash = 0.7;
    this.calm = this.time + 4;
    const [x, z, d] = at,
      [, base, top] = T.column(x / 1000, z / 1000),
      day = clamp(u.uSun.value.y * 6 + 0.3, 0, 1),
      ground = Math.random() < 0.55;
    this.bolt = (0.5 + Math.random() * 0.5) * mix(0.3, 1.6, day);
    this.near_ = Math.exp(-d / 6000) * mix(0.15, 0.45, day);
    B.set(x / 1000, z / 1000, 2.2, 0);
    this.E.fu.uBoltAlt.value = ground ? base + 0.5 : base + (top - base) * (0.3 + Math.random() * 0.4);
    this.E.fu.uBoltSeed.value = ground ? 1 + Math.random() * 50 : -1;
    if (d < 16000) this.sound.thunder(d / 1000);
  }
  hits(p, T) {
    // terminals, parked aircraft and the two towers
    if ((this.hn = (this.hn ?? 0) + 1) % 10) return false;
    const f = this.f;
    if (f.gs < 1 || !this.live) return false;
    const tips = [
      [0, 0, T.noseTip],
      [T.tip[0], 0, T.tip[2]],
      [-T.tip[0], 0, T.tip[2]],
    ].map((b) => {
      const r = rotate(f.q, b);
      return [p[0] + r[0], p[2] + r[2], p[1] + r[1]];
    });
    if (this.pilot.full) tips.length = 1;
    for (const [, x, z] of this.towers)
      if (hyp(p[0] - (x as any), p[2] - (z as any)) < 32 + T.span * 0.4 && p[1] < ((x as any) > 0 ? 505 : 375)) return true;
    if (!f.onGround || !this.airport) return false;
    for (const [x, z] of tips) {
      for (const t of this.airport.d.solid ?? this.airport.d.terminals) {
        let in_ = false;
        for (let i = 0, j = t.length - 1; i < t.length; j = i++)
          if (t[i][1] > z !== t[j][1] > z && x < ((t[j][0] - t[i][0]) * (z - t[i][1])) / (t[j][1] - t[i][1]) + t[i][0]) in_ = !in_;
        if (in_) return true;
      }
      for (const q of this.traffic.list) if (q.onGround && hyp(q.p[0] - x, q.p[2] - z) < q.type.span * 0.12 + 2) return true;
    }
    return false;
  }
  async near(icao: string): Promise<AirportData> {
    if (this.airport?.d.icao === icao) {
      this.atc.active = this.inUse(this.airport.d);
      return this.airport.d;
    }
    this.loadingAirport = icao;
    const d = await airportData(icao);
    if (this.loadingAirport !== icao) return d;
    this.airport?.dispose();
    this.airport = new Airport(d, this.terrain, small);
    this.terrain.keepOut = (x, z) => this.airport?.mine(x, z);
    this.terrain.headroom = (x, z, y) => this.airport?.headroom(x, z, y) ?? Infinity;
    this.terrain.clearTrees();
    this.terrain.resettle(...(d.c as [any, any, any]));
    this.paint.set(this.airport);
    this.atc.active = this.inUse(d);
    this.loadingAirport = null;
    return d;
  }
  watchAirport() {
    if (this.loadingAirport || this.time < (this.nextLook ?? 0)) return;
    this.nextLook = this.time + 3;
    const p = this.f.p,
      near = AIRPORTS.map((a) => [hyp(a.x - p[0], a.z - p[2]), a] as [number, typeof a]).sort((a, b) => a[0] - b[0])[0],
      to =
        this.arr && !this.f.onGround && ['approach', 'cleared'].includes(this.atc.state)
          ? AIRPORTS.find((a) => a.icao === this.arr.airport)
          : null;
    if (to && hyp(to.x - p[0], to.z - p[2]) < 32000) {
      near[0] = 0;
      near[1] = to;
    }
    /* on the way in to Songshan, Taoyuan is closer for a while */ if (near[0] < 32000 && near[1].icao !== this.airport?.d.icao)
      this.near(near[1].icao)
        .then(() => {
          this.traffic.open(this.airport, this.goalStand, false);
        })
        .catch(() => {});
  }
  /** The runway in use at this airport: the one the person leaves from or lands on, or else the one into wind. */
  inUse(d: AirportData) {
    return (this.f.onGround ? [this.dep, this.arr] : [this.arr, this.dep]).find((e) => e?.airport === d.icao) ?? this.active(d);
  }
  /** Runway end most into wind. */
  active(d: AirportData) {
    const w = this.weather.from * DEG;
    return [...d.ends].sort(
      (a, b) => Math.cos(b.h - w) * (this.weather.wind + 1) + b.len / 4000 - Math.cos(a.h - w) * (this.weather.wind + 1) - a.len / 4000,
    )[0];
  }

  // ---------- starting ----------
  async aircraft(id: string, livery: number, k = this.previewing) {
    if (this.plane?.type.id === id) {
      this.plane.paint(livery);
      return;
    }
    const T = TYPES[id],
      m = await model(T);
    if (k !== this.previewing) return;
    this.plane?.dispose();
    this.plane = new Aircraft(this.terrain, T, m, livery);
    this.pit?.dispose();
    this.pit = null;
    this.salon?.dispose();
    this.salon = null;
    this.f.load(T);
    this.f.easy = this.set.easy;
  }
  /** Shows the chosen aircraft on its stand behind the menu. */
  async preview(o) {
    const k = (this.previewing = (this.previewing ?? 0) + 1);
    try {
      const a = AIRPORTS.find((q) => q.icao === o.from);
      this.ui.busy(true);
      airportData(o.from).catch(() => {});
      model(TYPES[o.type]).catch(() => {});
      if (this.shown) await this.terrain.settle(a.x, 60, a.z);
      else {
        const from = net.bytes,
          step = setInterval(() => k === this.previewing && this.ui.arrive(0.04 + 0.72 * (1 - Math.exp((from - net.bytes) / 4e6))), 150);
        await this.terrain
          .nearby(o.from)
          .catch(() => this.terrain.settle(a.x, 60, a.z))
          .finally(() => clearInterval(step));
      }
      if (k !== this.previewing) return;
      this.ui.arrive(0.78);
      const d = await this.near(o.from);
      if (k !== this.previewing) return;
      this.ui.arrive(0.9);
      await this.aircraft(o.type, o.livery);
      if (k !== this.previewing) return;
      this.ground.bridge(false, true);
      this.stand = this.pickStand(d, o.stand);
      this.onStand(this.stand, false);
      this.live = false;
      if (this.trafficAt !== o.from) {
        this.traffic.open(this.airport, this.stand);
        this.trafficAt = o.from;
      }
      this.traffic.vacate(this.stand);
      if (!this.f.type.small && !this.f.type.remote) this.ground.bridge(true, true);
      this.cams.view = 'show';
      this.cams.reset();
      this.cams.base = null;
      this.cams.trail = this.frontView();
      this.shown = true;
    } catch (e) {
      console.warn(e);
      const t = tr('這個機場的資料沒有載入，請再選一次');
      this.ui.note(t, true);
      if (k === this.previewing) this.ui.busy(false, t);
      return;
    }
    if (k === this.previewing) this.ui.busy(false);
  }
  /** Leaves its stand under its own power: no tug needed. A turboprop does so from an open stand, not from a gate. */
  get rollsOut() {
    const T = this.f.type;
    return !!(T.small || (T.remote && !this.stand?.jet));
  }
  pickStand(d: AirportData, ref: string) {
    const T = this.f.type,
      s = d.stands.find((q) => q.ref === ref);
    if (s) return s;
    const need = T.span / 2,
      fit = d.stands.filter((q) => q.room >= Math.min(need, 31));
    const jets = fit.filter((q) => (T.small || T.remote ? !q.jet : q.jet));
    if (T.heli && !jets.length) {
      const open = d.stands.filter((q) => !q.jet);
      if (open.length) return open[Math.floor(open.length / 3)];
    }
    return (jets.length ? jets : fit.length ? fit : d.stands)[Math.floor((jets.length || fit.length) / 3)] ?? d.stands[0];
  }
  /** The direction the start screen looks from: ahead of the wing, with no building in the way, for the whole slow swing of the camera. */
  frontView() {
    const f = this.f,
      d = this.airport.d,
      R = this.cams.showing(),
      [x, z] = [f.p[0], f.p[2]],
      inside = (px: number, pz: number) =>
        (d.solid ?? []).some((r) => {
          let c = false;
          for (let i = 0, j = r.length - 1; i < r.length; j = i++)
            if (r[i][1] > pz !== r[j][1] > pz && px < ((r[j][0] - r[i][0]) * (pz - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
          return c;
        });
    // floodlight masts and jet bridges are allowed in the picture, but not in front of the aircraft
    const A = this.airport,
      things: [number, number, number, number][] = (A.floods ?? []).map((q) => [q[0] + d.c[0], q[2] + d.c[1], 1, 2]);
    for (const b of A.bridges ?? []) {
      if (Math.hypot(b.pivot[0] - x, b.pivot[1] - z) > R + 60) continue;
      const e = [b.s.p[0] - b.s.f.dx * 6, b.s.p[1] - b.s.f.dz * 6];
      for (let k = 0; k < 0.85; k += 0.14) things.push([b.pivot[0] + (e[0] - b.pivot[0]) * k, b.pivot[1] + (e[1] - b.pivot[1]) * k, 4, 1]);
    }
    const half = Math.abs(f.type.noseTip) * 1.15,
      cost = (a: number) => {
        let c = 0;
        for (const q of [-0.35, -0.17, 0, 0.17, 0.35]) {
          const b = f.heading + a + q,
            sx = Math.sin(b),
            sz = -Math.cos(b);
          for (let k = 0.3; k <= 1.12; k += 0.04)
            if (inside(x + sx * R * k, z + sz * R * k) || A.roof(x + sx * R * k, z + sz * R * k, x, z) > f.p[1] + 3) {
              c += 100;
              break;
            }
          for (const [px, pz, r, w] of things) {
            const k = ((px - x) * sx + (pz - z) * sz) / R,
              u = Math.abs((px - x) * sz - (pz - z) * sx);
            if (k > 0.1 && k < 1.12 && u < half * Math.max(0, 1 - k) + r + (k > 0.7 ? 3 : 0)) c += w * (k > 0.6 ? 2 : 1);
          }
        }
        return c;
      };
    let best = 1.8,
      low = Infinity;
    [0.75, -0.75, 1.05, -1.05, 1.4, -1.4, 1.8, -1.8, 2.05, -2.05, 2.3, -2.3, 2.55, -2.55, 2.8, -2.8, Math.PI].forEach((a, i) => {
      const c = cost(a) + i * 0.6;
      if (c < low) {
        low = c;
        best = a;
      }
    });
    return f.heading + best + Math.PI;
  }
  onStand(s: Stand, running: boolean) {
    const f = this.f,
      T = f.type,
      d = this.airport.d;
    if (s.jet && !T.small && !T.remote) this.airport.fit(s, T);
    if (T.small || (T.remote && !s.jet)) {
      const j = d.nodes[s.join ?? s.node].p,
        h = Math.atan2(j[0] - s.p[0], -(j[1] - s.p[1]));
      const b = T.heli && s.jet ? 46 : T.remote ? 12 : 6;
      f.park(s.p[0] - s.f.dx * b, s.p[1] - s.f.dz * b, h, running);
    } else {
      const b = T.noseTip + 0.9;
      f.park(s.p[0] - s.f.dx * b, s.p[1] - s.f.dz * b, s.f.h, running);
    }
  }
  /** o: type, livery, from, runway, stand, start, to, arrive, weather, wind, from_, gust, hour, fuel, payload, state */
  async begin(o: FlightOptions) {
    this.sound.start();
    this.opt = o;
    this.ui.loading(tr('準備飛行'));
    this.mode = 'load';
    this.surprise = 0;
    this.mark();
    this.mission?.dispose();
    this.mission = null;
    this.previewing = (this.previewing ?? 0) + 1;
    this.weather = { i: o.weather ?? 1, wind: o.wind ?? 6, from: o.from_ ?? 40, gust: o.gust ?? 0 };
    this.minuteOfDay = (o.hour ?? 10) * 60;
    try {
      const a = AIRPORTS.find((q) => q.icao === o.from);
      await this.terrain.settle(a.x, 60, a.z, (r: number, k: number) => this.ui.loading(tr('載入地形'), (r + k) / 4));
      const d = await this.near(o.from);
      await this.aircraft(o.type, o.livery ?? 0);
      const T = this.f.type,
        f = this.f;
      this.sys.reset(o.state !== 'cold');
      this.ap.reset();
      this.pilot = new Pilot(this);
      this.ground.clear();
      this.replay.clear();
      this.ground.push = null;
      this.dest = o.to ? await airportData(o.to) : null;
      if (o.challenge) this.weather.from = wrap(d.ends[o.challenge.end].h / DEG + (o.challenge.from ?? 0));
      this.dep = d.ends.find((e) => e.name === o.runway) ?? this.active(d);
      this.arr = this.dest ? (this.dest.ends.find((e) => e.name === o.arrive) ?? this.active(this.dest)) : null;
      const air = ['final', 'air', 'cruise', 'ils', 'cross'].includes(o.start);
      this.crossing = this.seaAt = 0;
      this.dry = false;
      this.origin = null;
      if (air && !this.arr) {
        this.dest = d;
        this.arr = this.dep;
      }
      f.fuel = clamp(o.fuel ?? T.fuelMax * (T.small ? 0.7 : T.wide ? 0.22 : 0.28), 0, T.fuelMax);
      this.keeper.begin(o.type, o.livery ?? 0, !o.challenge && !o.event && !o.lesson && !o.fail);
      if (o.cross) {
        this.keeper.begin(o.type, o.livery ?? 0, o.cross.keep);
        this.keeper.base = o.cross.base;
        f.worn = o.cross.worn;
        this.keeper.look();
      }
      f.payload = Math.min(o.payload ?? T.load ?? (T.maxLand - T.empty) * 0.5, T.maxTake - T.empty - f.fuel);
      this.callsign = o.callsign ?? ownCallsign(T);
      this.stand = this.goalStand = null;
      this.route = this.taxi = null;
      this.guide.set(null);
      this.atc.reset(air ? 'enroute' : o.start === 'runway' ? 'lineup' : 'parked');
      this.atc.active = this.dep;
      this.atc.log = [];
      this.squawk = '2000';
      if (o.start === 'runway') {
        const [x, z] = at(this.dep.f, T.small ? 25 : 60);
        f.park(x, z, this.dep.h);
        f.controls.flaps = T.flapTake;
        f.flap = T.flapTake;
        Object.assign(this.sys.lights, { strobe: true, landing: true, taxi: true, beacon: true });
        f.controls.armed = !T.small && !T.turbo;
        this.ap.armedThr = !T.small;
        this.ap.sel.hdg = this.dep.h;
      } else if (o.cross) await this.comeIn(o);
      else if (o.start === 'air' && o.event) {
        this.mission = new Mission(this, o.event);
        await this.mission.prepare((r: number, k: number) => this.ui.loading(tr('載入地形'), (r + k) / 4));
        this.ap.sel = { spd: f.ias, hdg: f.heading, alt: f.altitude, vs: 0 };
        this.atc.state = 'enroute';
      } else if (o.start === 'air') {
        f.place([this.dep.x + 3000, 3000 * FT + f.floor, this.dep.z - 4000], 20 * DEG, 54, 0, { throttle: 0.62 });
        if (T.heli) f.controls.throttle = 0.5;
        else if (!T.prop) {
          f.place([this.dep.x + 3000, 6000 * FT + f.floor, this.dep.z - 4000], 20 * DEG, T.mil ? 180 : T.turbo ? 108 : 125, 0, {
            throttle: T.mil ? 0.5 : 0.55,
          });
          f.controls.gear = false;
          f.gear = 0;
        }
      } else if (air) {
        const e = this.arr,
          dist = o.dist ?? (T.small && !T.mil ? 5 : 14),
          D = dist * 1000,
          off = o.start === 'ils' ? 900 : 0,
          [x, z] = at(e.f, -D, off),
          v = T.heli
            ? 41
            : o.start === 'ils'
              ? T.prop
                ? 48
                : (T.turbo ? 165 : 200) * KT
              : f.stallSpeed(T.flapMax.length - 1) * 1.28 + (T.prop ? 3 : 4),
          fl = T.flapName.length < 2 ? 0 : o.start === 'ils' ? (T.prop ? 0 : 1) : T.flapMax.length - 2;
        await this.terrain.settle(x, 600, z, (r: number, k: number) => this.ui.loading(tr('載入地形'), (r + k) / 4));
        const y = e.elevation + f.floor + (D + 330) * Math.tan(3 * DEG) * (o.start === 'ils' ? 0.86 : 1);
        f.flap = fl;
        f.place(
          [x, Math.max(y, this.terrain.ground(x, z) + 250), z],
          e.h,
          Math.max(v, f.stallSpeed(fl) * 1.18),
          o.start === 'ils' ? 0 : -3 * DEG,
          { flaps: fl, gear: o.start !== 'ils', throttle: T.heli ? 0.37 : T.prop ? 0.3 : 0.38 },
        );
        if (T.turbo) this.sys.pwr = 'TO';
        this.ap.ils = e;
        Object.assign(this.sys.lights, { strobe: true, landing: true, beacon: true });
        f.controls.armed = !T.small && !T.turbo;
        f.controls.auto = T.small || T.turbo || T.light ? 0 : 2;
        this.ap.sel = { spd: f.ias, hdg: e.h, alt: Math.round(f.altitude / 30.48) * 30.48, vs: 0 };
        this.atc.state = 'approach';
      } else {
        this.stand = this.pickStand(d, o.stand);
        this.onStand(this.stand, o.state !== 'cold');
        if (o.state === 'cold') {
          for (const e of f.engines) Object.assign(e, { run: false, n1: 0, n2: 0, egt: 30 });
          if (!T.small && !T.remote) this.ground.bridge(true, true);
          this.sys.extAvail = true;
        } else this.ground.bridge(false, true);
      }
      this.sys.extAvail = true;
      f.easy = this.set.easy;
      this.tour = o.job?.tour ? this.tourFrom(d) : null;
      if (this.tour) {
        this.dest = d;
        this.arr = this.dep;
      }
      const via = air || o.lesson || o.job || o.challenge ? [] : named(readMarks(o.via));
      if (via.length && !this.dest) {
        this.dest = d;
        this.arr = this.dep;
      }
      this.planDefault(o.cross ? 'divert' : o.start, via);
      const room = T.maxTake - T.empty;
      if (this.plan && this.abroad) {
        /* the long way comes first: what the fuel for it weighs is taken off the load */ f.fuel = clamp(
          fuelFor(T, this.plan.length) * 1.4,
          f.fuel,
          Math.min(T.fuelMax, room),
        );
        f.payload = Math.min(f.payload, room - f.fuel);
      } else if (this.plan && via.length)
        /* a long way round needs more than the usual fuel */ f.fuel = clamp(
          Math.max(f.fuel, fuelFor(T, this.plan.length) * 1.5),
          0,
          Math.max(f.fuel, Math.min(T.fuelMax, room - f.payload)),
        );
      if (this.plan && !air) {
        this.ap.plan = this.plan;
        this.ap.sel.alt = this.plan.cruise;
        this.ap.lat = 'NAV';
        this.ap.managed = true;
        this.ap.vert = 'CLB';
      }
      if (!this.plan && !air) {
        this.ap.sel.alt = 1524;
        this.ap.sel.hdg = this.dep.h;
      }
      if (o.fail) for (const k of o.fail) this.sys.fail[k] = true;
      this.pit ??= new Cockpit(this.terrain, T, this, this.terrain.aniso);
      this.traffic.level = o.traffic === false ? 0 : 1;
      this.traffic.due = [];
      this.traffic.open(this.airport, this.stand);
      this.traffic.sky.fill({ x: f.p[0], z: f.p[2] });
      this.trafficAt = null;
      this.said.clear();
      this.topped = -1;
      this.warn = '';
      this.reported = false;
      this.landings = 0;
      this.flightMinutes = o.cross?.min ?? 0;
      this.score = null;
      this.challenge = o.challenge ?? null;
      this.job = o.job ?? null;
      this.lesson = o.lesson ? { l: o.lesson, i: 0, m: {} } : null;
      if (o.lesson) this.set.headUp = true; // the lessons point at it
      this.target = null;
      this.advice.reset();
      this.drill.reset();
      this.hovering = null;
      o.lesson?.begin?.(this);
      this.rate = 1;
      this.paused = false;
      this.live = true;
      this.held.delete('lever-reverse');
      this.mode = 'fly';
      this.time0 = this.time;
      this.cams.set('cockpit');
      f.measure();
      this.sys.update(0.1);
      this.ap.update(0.03);
      this.pit.refresh(true);
      this.applyWeather(1);
      this.ui.fly();
      if (!o.auto) this.startHint(o);
      this.coach.reset(o);
      if (o.auto) this.pilot.begin();
    } catch (e) {
      console.error(e);
      this.mode = 'menu';
      this.ui.menu();
      this.note(e.file ? tr`下載沒有完成（${e.message}），請檢查網路後再試一次` : tr('沒有載入成功，請再試一次'), true, 8000);
    }
  }
  crossed(c: Crossing) {
    this.note(
      tr`已飛過 ${Math.round(c.skip / 1000)} 公里海面，用掉 ${Math.round(c.burn)} 公斤油。自動駕駛開著，正飛往${this.dest.short}`,
      false,
      8000,
    );
  }
  startHint(o: FlightOptions) {
    const T = this.f.type;
    if (this.mission || this.lesson || this.challenge) return;
    if (o.cross) return this.crossed(o.cross);
    this.note(
      o.start === 'runway'
        ? T.heli
          ? this.coarse
            ? tr('按住「集體 +」離地，放開就停在空中。搖桿往上推加速，放開保持速度')
            : tr('按住 Shift 離地，放開就停在空中。按住 W 加速，放開保持速度，按 S 減速')
          : tr`推滿油門（Shift），${Math.round(this.f.speeds().vr / KT)} 節時按住 S 拉起機頭`
        : o.start === 'stand' && o.state === 'cold'
          ? tr('打開「檢查表」一步步啟動，或用「自動操作」代勞')
          : o.start === 'stand'
            ? this.rollsOut
              ? tr('打開「塔台」要求滑行')
              : tr('打開「塔台」要求後推')
            : tr('保持對準跑道'),
      false,
      6000,
    );
  }
  planDefault(start?: string, via: Waypoint[] = []) {
    if (this.plan?.active && start === undefined) return;
    this.plan = null;
    if (!this.dest || !this.arr) return;
    if (this.dest === this.airport?.d && !this.tour && !via.length && !['ils', 'final', 'divert', 'circuit'].includes(start)) return;
    this.plan = this.planFor(start, via);
    this.ap.plan = this.plan;
  }
  /** Works out a route without flying it yet. */
  planFor(start: string, via: Waypoint[] = [], dest = this.dest, arr = this.arr) {
    const P = new Plan(
      this.terrain,
      this.f.type,
      this.origin ?? this.airport?.d ?? dest,
      ['ils', 'final', 'cruise', 'air', 'divert'].includes(start) ? null : this.dep,
      dest,
      arr,
      this.tour?.filter((p) => !p.seen) ?? via,
      start === 'divert' ? [this.f.p[0], this.f.p[2], this.f.altitude] : null,
    );
    if (['ils', 'final'].includes(start)) {
      P.points = P.points.slice(-2);
      P.origin = [this.f.p[0], this.f.p[2]];
      P.i = 0;
      P.from2 = 0;
      P.phase = 'approach';
    }
    return P;
  }
  /** Why the waypoints cannot be changed now, or nothing when they can. */
  get fixedRoute(): string {
    if (this.lesson || this.challenge || this.mission || this.job || this.drill.on) return tr('這個活動的航路是固定的');
    if (this.abroad) return tr('飛往另一張地圖時不能改航點');
    if (['landed', 'taxiin'].includes(this.atc.state)) return tr('已經降落，不能再改航點');
    if (!this.f.onGround && (this.plan?.phase === 'approach' || this.ap.appr)) return tr('已經開始進場，不能再改航點');
    return '';
  }
  /** The route with these waypoints, from the stand or from where the aircraft is now. It is not flown until reroute(). */
  async draft(via: Waypoint[]) {
    const f = this.f;
    let dest = this.dest,
      arr = this.arr;
    if (!dest || !arr) {
      if (!via.length) return null;
      dest = await airportData(this.opt.from); /* a local flight ends where it began */
      arr = this.dep?.airport === dest.icao ? this.dep : this.active(dest);
    }
    if (f.onGround && !via.length && dest === this.airport?.d) return null;
    const P = this.planFor(f.onGround ? 'stand' : 'divert', via, dest, arr),
      was = this.plan;
    /* in the air the present level is kept, unless the new way needs a higher one */ if (was && !f.onGround)
      P.cruise = Math.max(was.cruise, Math.min(P.cruise, Math.ceil((P.peak + 450) / 304.8) * 304.8));
    return P;
  }
  /** Flies a route that draft() worked out. */
  reroute(P: Plan | null) {
    const ap = this.ap,
      had = !!this.plan;
    this.plan = ap.plan = P;
    if (P) {
      this.dest = P.to;
      this.arr = P.arr;
    }
    if (this.f.onGround) {
      ap.sel.alt = P ? P.cruise : 1524;
      if (!P) {
        ap.lat = 'HDG';
        ap.sel.hdg = this.dep.h;
        this.dest = this.arr = null;
      } else if (!had) {
        ap.lat = 'NAV';
        ap.managed = true;
        ap.vert = 'CLB';
      }
    } else if (P && ap.on && !ap.appr) ap.lat = 'NAV';
    this.ui.sync();
  }
  /** Whether the automatic crew can take over: a flight without a destination is flown once round the airport. */
  get flyable() {
    return !!(this.plan || this.arr || (this.airport && this.dep && !this.lesson && !this.mission && !this.challenge && !this.drill.on));
  }
  /** A local flight has no plan of its own: once round, back to the runway it left from, or from the air to the one in use. */
  circuit() {
    const d = this.airport?.d,
      f = this.f;
    if (this.plan || !d || (['landed', 'taxiin'].includes(this.atc.state) && f.onGround)) return;
    const up = !f.onGround;
    if (this.arr?.airport !== d.icao) this.arr = !up && this.dep?.airport === d.icao ? this.dep : this.active(d);
    this.dest = d;
    this.planDefault(up ? 'divert' : 'circuit');
    if (this.plan) this.ap.sel.alt = (this.plan as Plan).cruise;
  }
  /** The approach did not work out: go around, lose or gain height, and line up again. */
  around() {
    const f = this.f,
      ap = this.ap,
      c = f.controls;
    c.throttle = Math.max(c.throttle, 0.6);
    ap.loc = ap.gs = false;
    ap.lat = 'NAV';
    ap.vert = 'ALT';
    ap.sel.alt = Math.max(f.altitude, f.altitude - f.agl + 600);
    if (!f.type.fixedGear) c.gear = false;
    c.flaps = Math.min(c.flaps, 1);
    this.planDefault('divert');
    this.hint(tr('這次進場沒有對好，重飛一圈再降落'), false, 4000);
  }
  tourFrom(d: AirportData) {
    return PLACES.map((p) => [hyp((p.x as any) - d.c[0], (p.z as any) - d.c[1]), p] as [number, typeof p])
      .filter(
        (q) => q[0] > 4000 && q[0] < 55000 && this.terrain.ground(q[1].x as any, q[1].z as any) < 300,
      ) /* towns and coast, not peaks that a small aircraft cannot clear */
      .sort((a, b) => a[0] - b[0])
      .slice(0, 2)
      .map((q) => ({ ...q[1], seen: false }));
  }
  /** Skips ahead to a part of the flight. */
  /** Seconds until the flight is taken to the other map, or 0. */
  crossing = 0;
  seaAt = 0;
  /** Too little fuel to get there. */
  dry = false;
  /** The airport this flight came from, when that is on another map. */
  origin: AirportData = null;
  /** The destination, when it is on another map. */
  get abroad() {
    return this.dest ? overseas(this.dest.icao) : undefined;
  }
  /** On the way to another map: level over the sea, or near the edge of this one, the part without ground is left out. */
  outbound(dt: number) {
    const f = this.f,
      to = this.abroad;
    if (!to || f.onGround || f.crashed) return (this.crossing = 0);
    if (this.crossing > 0) {
      this.crossing -= dt;
      if (this.crossing <= 0) this.cross();
      return;
    }
    if (this.time < this.seaAt) return;
    this.seaAt = this.time + 1;
    const [x, , z] = f.p,
      a = AIRPORTS.find((q) => q.icao === this.opt.from),
      left = hyp(to.x - x, to.z - z),
      level = this.plan && f.altitude > this.plan.cruise - 200 && hyp(a.x - x, a.z - z) > 60000 && this.terrain.wet(x, z);
    // flying off the map on the other side is no way to get there
    if (left > hyp(to.x - a.x, to.z - a.z) - 20000 || !(level || !mapped(x, z, 14000)) || !this.fuelled(to)) return;
    this.crossing = 4;
    this.hint(tr`已經在海上，跳到${to.short}近海，略過中間 ${Math.round(this.gap(to) / 1000)} 公里`, false, 5000);
  }
  /** Metres left out on the way there. */
  gap(to: Overseas) {
    return Math.max(0, hyp(to.x - this.f.p[0], to.z - this.f.p[2]) - 200000);
  }
  /** Whether there is fuel for the part left out and the way in after it. */
  fuelled(to: Overseas) {
    const was = this.dry;
    this.dry = this.f.fuel < fuelFor(this.f.type, this.gap(to) + 200000);
    if (this.dry && !was) this.note(tr`油量不夠飛到${to.short}，請返航`, true, 6000);
    return !this.dry;
  }
  /** Writes down the flight and opens the other map, where boot() goes on with it. */
  cross() {
    const f = this.f,
      T = f.type,
      to = this.abroad;
    this.crossing = 0;
    if (!to || !this.fuelled(to)) return;
    const skip = this.gap(to),
      burn = fuelFor(T, skip),
      min = skip / (T.turbo ? 130 : 230) / 60,
      w = this.weather,
      hour = (((this.minuteOfDay + min) / 60 + to.region.zone - REGION.zone) % 24) + 24,
      o: FlightOptions = {
        type: this.opt.type,
        livery: this.opt.livery,
        from: to.icao,
        to: to.icao,
        arrive: this.arr?.name,
        start: 'cross',
        state: 'ready',
        weather: w.i,
        wind: w.wind,
        from_: w.from,
        gust: w.gust,
        hour: hour % 24,
        fuel: f.fuel - burn,
        payload: f.payload,
        traffic: this.opt.traffic,
        auto: this.pilot.full,
        callsign: this.callsign,
        fail: Object.keys(this.sys.fail).filter((k) => this.sys.fail[k]),
        cross: {
          from: this.opt.from,
          level: this.plan?.cruise ?? f.altitude,
          min: this.flightMinutes + min,
          skip,
          burn,
          squawk: this.squawk,
          keep: this.keeper.on,
          base: this.keeper.base,
          worn: f.worn,
        },
      };
    save.set('crossing', { at: Date.now(), region: to.region.id, tries: 0, o });
    if (!save.get('crossing')) return this.note(tr('瀏覽器不允許儲存資料，所以不能換到另一張地圖'), true, 6000);
    this.mode = 'load';
    this.sound.mute(true);
    this.ui.loading(tr`飛往${to.short}`);
    openMap(to.region.id);
  }
  /** A flight on its way here from another map, when there is one. It is tried twice, in case the page is closed while it loads. */
  incoming(): FlightOptions | null {
    const c = save.get('crossing');
    if (!c) return null;
    const ok =
      c.region === REGION.id && Date.now() - c.at < 600000 && c.tries < 2 && AIRPORTS.some((a) => a.icao === c.o?.from) && TYPES[c.o.type];
    save.set('crossing', ok ? { ...c, tries: c.tries + 1 } : null);
    return ok ? c.o : null;
  }
  /** Puts the aircraft where it comes in from another map: on the line to where it left, as far out as the map goes, and as high as the way down allows. */
  async comeIn(o: FlightOptions) {
    const f = this.f,
      T = f.type,
      a = AIRPORTS.find((q) => q.icao === o.to),
      b = overseas(o.cross.from),
      h = Math.atan2(b.x - a.x, -(b.z - a.z)),
      on = (s: number) => [a.x + Math.sin(h) * s, a.z - Math.cos(h) * s];
    let s = 40000;
    while (s < 200000 && mapped(...(on(s + 5000) as [number, number]), 12000)) s += 5000;
    const [x, z] = on(s),
      y = Math.max(Math.min(o.cross.level, 600 + s * 0.05), this.terrain.ground(x, z) + 1500) + f.floor;
    await this.terrain.settle(x, y, z, (r: number, k: number) => this.ui.loading(tr('載入地形'), (r + k) / 4));
    const rho = Math.pow(1 - 2.2558e-5 * y, 5.2559) * 1.04;
    f.flap = 0;
    f.place(
      [x, y, z],
      h + Math.PI,
      /* not faster than it cruises */ Math.min(T.cruise * 295, ((T.turbo ? 200 : y > 3048 ? 285 : 245) * KT) / Math.sqrt(rho)),
      0,
      { gear: false, throttle: 0.6 },
    );
    f.gear = 0;
    Object.assign(this.sys.lights, { strobe: true, beacon: true });
    Object.assign(this.ap, { on: true, lat: 'NAV', vert: 'ALT', managed: true, thr: true });
    this.ap.sel = { spd: f.ias, hdg: f.heading, alt: f.altitude, vs: 0 };
    this.squawk = o.cross.squawk;
    this.origin = await airportData(o.cross.from);
  }
  async travel(where, out?: number) {
    if (where === 'sea') return this.cross();
    try {
      await this.jump(where, out);
    } catch (e) {
      console.error(e);
      this.mode = 'menu';
      this.ui.menu();
      this.note(e.file ? tr`下載沒有完成（${e.message}），請檢查網路後再試一次` : tr('沒有載入成功，請再試一次'), true, 8000);
    }
  }
  async jump(where, out: number) {
    const f = this.f,
      T = f.type;
    this.ui.loading(tr('前往'));
    this.mode = 'load';
    this.mark();
    this.pilot.stop();
    this.guide.set(null);
    this.taxi = this.route = this.stand = null;
    this.ground.clear();
    this.replay.clear();
    if (!f.engines.some((e) => e.run)) this.sys.reset(true);
    const fuel = f.fuel;
    this.sys.lights.strobe = true;
    if (where === 'runway') {
      const [x, z] = at(this.dep.f, 60);
      if (this.airport?.d.icao !== this.dep.airport) {
        await this.terrain.settle(x, 60, z);
        await this.near(this.dep.airport);
      }
      f.park(x, z, this.dep.h);
      f.controls.flaps = f.flap = T.flapTake;
      if (T.heli) f.controls.throttle = 0;
      this.atc.reset('lineup');
      this.ap.off();
      this.ap.vert = 'CLB';
    } else if (where === 'approach' || where === 'final') {
      const e = (this.arr ??= this.dep),
        D = where === 'final' ? (T.prop || T.heli ? 4000 : 9000) : T.prop || T.heli ? 9500 : (out ?? 21000),
        [x, z] = at(e.f, -D);
      await this.terrain.settle(x, 800, z);
      await this.near(e.airport);
      const fl = T.flapName.length < 2 ? 0 : where === 'final' ? T.flapMax.length - 1 : T.prop ? 0 : 1;
      f.flap = fl;
      f.place(
        [
          x,
          Math.max(e.elevation + f.floor + (D + 330) * Math.tan(3 * DEG) * (where === 'final' ? 1 : 0.9), this.terrain.ground(x, z) + 300),
          z,
        ],
        e.h,
        Math.max(
          T.heli ? 41 : where === 'final' ? f.stallSpeed(fl) * 1.28 : T.prop ? 50 : (T.turbo ? 165 : 200) * KT,
          f.stallSpeed(fl) * 1.2,
        ),
        where === 'final' ? -3 * DEG : 0,
        { flaps: fl, gear: where === 'final', throttle: T.heli ? (where === 'final' ? 0.37 : 0.5) : 0.4 },
      );
      this.ap.ils = e;
      this.ap.off();
      this.ap.vert = 'ALT';
      this.ap.lat = 'HDG';
      this.ap.loc = this.ap.gs = false;
      this.ap.sel = { spd: f.ias, hdg: e.h, alt: f.altitude, vs: 0 };
      f.controls.armed = !T.prop && !T.turbo;
      if (!T.prop && !T.turbo && !T.light) f.controls.auto = 2;
      if (this.plan) {
        this.plan.i = this.plan.points.length - (where === 'final' ? 1 : 2);
        this.plan.from2 = this.plan.i;
        this.plan.origin = [x, z];
        this.plan.phase = 'approach';
      }
      this.atc.reset('approach');
      this.traffic.open(this.airport, null);
    } else if (where === 'cruise' && this.plan?.points.length > 2) {
      const P = this.plan,
        i = Math.min(P.points.length - 3, Math.max(0, P.i)),
        n = P.points[Math.max(0, i)],
        a = i ? [P.points[i - 1].x, P.points[i - 1].z] : P.origin,
        h = Math.atan2(n.x - a[0], -(n.z - a[1])),
        x = i ? (a[0] + n.x) / 2 : n.x,
        z = i ? (a[1] + n.z) / 2 : n.z,
        y = P.cruise + f.floor;
      await this.terrain.settle(x, y, z);
      f.flap = 0;
      const rho = Math.pow(1 - 2.2558e-5 * y, 5.2559) * 1.04;
      f.place(
        [x, y, z],
        h,
        Math.min(
          (T.prop || T.heli ? 55 : T.turbo ? 200 * KT : (y > 3048 ? 285 : 245) * KT) / Math.sqrt(rho),
          /* not faster than it cruises */ T.cruise * 295,
        ),
        0,
        {
          gear: false,
          throttle: 0.6,
        },
      );
      P.i = Math.max(0, i);
      P.from2 = P.i;
      P.origin = [x, z];
      this.ap.plan = P;
      this.ap.lat = 'NAV';
      this.ap.vert = 'ALT';
      this.ap.sel.alt = P.cruise;
      this.ap.sel.hdg = h;
      this.ap.managed = this.ap.thr = true;
      this.ap.on = true;
      this.atc.reset('enroute');
    } else if (Array.isArray(where)) {
      const [x, z] = where,
        g = this.terrain.ground(x, z),
        top = highest(this.terrain, [x - 4000, z], [x + 4000, z]);
      await this.terrain.settle(x, g + 900, z);
      f.flap = 0;
      f.place([x, Math.max(g + 700, top + 250), z], f.heading, T.prop || T.heli ? 54 : (T.turbo ? 190 : 240) * KT, 0, {
        gear: false,
        throttle: T.heli ? 0.5 : 0.6,
      });
      this.ap.off();
      this.ap.vert = 'ALT';
      this.ap.lat = 'HDG';
      this.ap.sel = { spd: f.ias, hdg: f.heading, alt: f.altitude, vs: 0 };
      this.atc.reset('enroute');
      if (this.plan) this.plan.direct(this.plan.i, f);
    }
    f.fuel = fuel;
    f.easy = this.set.easy;
    f.measure();
    this.hovering = null;
    this.landings = 0;
    this.reported = false;
    this.said.clear();
    this.topped = -1;
    this.nextLook = 0;
    this.mode = 'fly';
    this.cams.trail = null;
    this.pit.refresh(true);
    this.ui.fly(true);
  }

  // ---------- commands, from switches, keys and panels alike ----------
  do(k: string, v?: number) {
    this.pilot.rest = false;
    const f = this.f,
      c = f.controls,
      ap = this.ap,
      s = this.sys,
      T = f.type,
      last = T.flapName.length - 1,
      say = (t: string) => this.note(t, false, 1300);
    if (!['thrust', 'scratch'].includes(k)) this.sound.touch(commandCue(k));
    if (k === 'cl') {
      const e = f.engines[v];
      if (this.drill?.on && !f.onGround && s.master[v] && s.starting[v] && !e.run && !e.fire)
        return this.note(tr('正在啟動，等轉速上來'), false, 1800);
      if (!s.master[v]) {
        s.toggleMaster(v);
        say(tr`${v + 1} 號條件桿 FTR`);
      } else if (!s.fly[v]) {
        if (!e.run) {
          s.master[v] = s.starting[v] = false;
          if (this.stopping) this.stopping[v] = false;
          say(tr`${v + 1} 號條件桿 FUEL SO`);
        } else if (v === 1 && s.propBrake) return this.note(tr('螺旋槳煞車還夾著，先把 PROP BRK 關掉，槳才能轉'), false, 3200);
        else if (this.stopping?.[v]) {
          s.master[v] = false;
          this.stopping[v] = false;
          say(tr`${v + 1} 號條件桿 FUEL SO`);
        } else {
          s.fly[v] = true;
          say(tr`${v + 1} 號條件桿 AUTO`);
        }
      } else {
        s.fly[v] = false;
        (this.stopping ??= [])[v] =
          f.onGround || e.fire || e.fail || !!(this.drill?.on && this.drill.step && this.drill.id(this.drill.step) === 'master' + v);
        say(tr`${v + 1} 號條件桿 FTR，順槳`);
      }
    } else if (k === 'propBrake') {
      if (!f.onGround) return this.note(tr('螺旋槳煞車只能在地面使用'), false, 2600);
      if (!s.propBrake && s.fly[1]) return this.note(tr('先把 2 號條件桿拉到 FTR，讓槳慢下來再煞住'), false, 3200);
      s.propBrake = !s.propBrake;
      if (!s.propBrake) (this.stopping ??= [])[1] = false;
      say(s.propBrake ? tr('螺旋槳煞車夾住') : tr('螺旋槳煞車放開'));
    } else if (k === 'pwr') {
      const L = ['TO', 'MCT', 'CLB', 'CRZ'];
      s.pwr = typeof v === 'string' ? v : L[clamp(L.indexOf(s.pwr) + (v < 0 ? -1 : v > 0 ? 1 : s.pwr === 'CRZ' ? -3 : 1), 0, 3)];
      if (T.light) {
        if (s.pwr === 'MCT') s.pwr = v > 0 ? 'CLB' : 'TO';
        return say(tr`螺旋槳 ${{ TO: 1700, CLB: 1600, CRZ: 1500 }[s.pwr as string]} RPM`);
      }
      say(tr`功率管理 ${s.pwr}，螺旋槳 ${s.pwr === 'TO' || s.pwr === 'MCT' ? 100 : 82}%`);
    } else if (T.turbo && ['spoilers', 'arm', 'spoiler', 'autobrake'].includes(k))
      return this.note(
        (T.light ? 'King Air' : 'ATR') + tr(' 沒有減速板和自動煞車。收油門時螺旋槳會變成一面大煞車，落地後可以反槳'),
        false,
        3200,
      );
    else if (k === 'pcl') {
      if (!s.master[v]) s.toggleMaster(v);
      else if (!s.fly[v] && f.engines[v].run) s.fly[v] = true;
      else if (!s.fly[v]) s.master[v] = s.starting[v] = false;
      else s.toggleMaster(v);
      say(tr`${v + 1} 號動力桿 ${s.fly[v] ? 'FLY' : s.master[v] ? 'IDLE' : 'OFF'}`);
    } else if (k === 'hover') {
      if (!T.heli) return;
      if (this.hovering) {
        this.hovering = null;
        f.guide = null;
        say(tr('改由你操控'));
      } else {
        if (f.onGround) return this.note(tr('先提起集體桿離地，再按懸停'), false, 2600);
        if (ap.on) ap.off();
        this.pilot.stop();
        c.throttle = 0.5;
        this.hovering = { alt: null };
        say(tr('自動懸停：減速並停在空中'));
      }
    } else if (k === 'ap') {
      if (ap.on) return this.do('apOff');
      if (f.onGround || f.agl < 60)
        return this.note(
          f.onGround ? tr('還在地面上，離地 200 呎以上才能開啟自動駕駛') : tr('離地面太近，爬到 200 呎以上再開啟自動駕駛'),
          false,
          3200,
        );
      ap.engage();
      ap.thr = true;
      if (!ap.managed) ap.sel.spd = Math.round(f.ias / KT / 5) * 5 * KT;
      say(tr('自動駕駛開啟'));
    } else if (k === 'apOff') {
      if (ap.on) {
        ap.off();
        c.roll = c.pitch = 0;
        this.alerts.disconnect();
        say(tr('自動駕駛解除'));
      }
      this.pilot.stop();
    } else if (k === 'athr') {
      ap.thr = !ap.thr;
      ap.armedThr = ap.thr;
      if (ap.thr && !ap.managed) ap.sel.spd = Math.max(f.ias, f.speeds().v2);
      say(T.heli ? (ap.thr ? tr('速度保持開啟') : tr('速度保持關閉')) : ap.thr ? tr('自動推力開啟') : tr('自動推力關閉'));
    } else if (k === 'selSpd') {
      ap.managed = false;
      ap.sel.spd =
        clamp(Math.round(ap.sel.spd / KT) + Math.sign(v) * this.fast(v, 1, 10), T.heli ? 0 : T.prop ? 40 : T.turbo ? 95 : 110, T.vmo) * KT;
    } else if (k === 'selHdg') {
      ap.sel.hdg = wrap(Math.round(ap.sel.hdg / DEG) + Math.sign(v) * this.fast(v, 1, 10)) * DEG;
      if (ap.lat !== 'LOC') ap.lat = 'HDG';
      ap.kept = true;
    } else if (k === 'selAlt') {
      ap.sel.alt = clamp(Math.round(ap.sel.alt / FT / 100) + Math.sign(v) * this.fast(v, 1, 10), 1, T.ceiling / 100) * 100 * FT;
    } else if (k === 'selVs') {
      if (!v) {
        ap.sel.vs = (Math.round(((f.v[1] / FT) * 60) / 100) * 100 * FT) / 60;
      } else
        ap.sel.vs =
          (clamp(Math.round((((ap.vert === 'VS' ? ap.sel.vs : f.v[1]) / FT) * 60) / 100) + Math.sign(v), -60, 60) * 100 * FT) / 60;
      if (!ap.appr) ap.vert = 'VS';
    } else if (k === 'managed') {
      ap.managed = !ap.managed;
      if (!ap.managed) ap.sel.spd = f.ias;
      say(ap.managed ? tr('速度由系統管理') : tr('選擇速度'));
    } else if (k === 'navMode') {
      if (!this.plan) return this.note(tr('這趟沒有目的地，所以沒有航路可以跟'), false, 3000);
      ap.plan = this.plan;
      ap.lat = 'NAV';
      ap.loc = false;
      say(tr('沿航路飛行'));
    } else if (k === 'hdgMode') {
      ap.lat = 'HDG';
      ap.loc = false;
      ap.kept = true;
      say(tr`航向 ${String(Math.round(wrap(ap.sel.hdg / DEG))).padStart(3, '0')}`);
    } else if (k === 'altMode') {
      ap.vert = ap.sel.alt > f.altitude ? 'CLB' : 'DES';
      say(tr`${ap.vert === 'CLB' ? tr('爬升到') : tr('下降到')} ${Math.round(ap.sel.alt / FT)} 呎`);
    } else if (k === 'vsMode') this.do('selVs', 0);
    else if (k === 'level') {
      ap.sel.alt = Math.round(f.altitude / FT / 100) * 100 * FT;
      ap.vert = 'ALT';
      say(tr('保持高度'));
    } else if (k === 'loc') {
      this.pickIls();
      ap.loc = !ap.loc;
    } else if (k === 'ls') {
      ap.ils ? (ap.ils = null) : this.pickIls();
    } else if (k === 'appr') {
      if (ap.appr) return this.do('level');
      if (ap.gs || ap.loc) {
        ap.gs = ap.loc = false;
        return say(tr('取消進場'));
      }
      if (f.onGround) return this.note(tr('進場功能是用來對準跑道降落的，起飛以後才能使用'), false, 3200);
      this.pickIls();
      const b = ap.ils && Autopilot.beam(f, ap.ils);
      if (!b?.valid || b.dist > 40000) {
        return this.note(tr`先飛到跑道延長線附近，目前調諧 ${ap.ils?.airport ?? ''} ${ap.ils?.name ?? ''}`, false, 4500);
      }
      if (!ap.on) {
        ap.engage();
        ap.thr = true;
      }
      ap.loc = ap.lat !== 'LOC';
      ap.gs = true;
      if (ap.vert === 'CLB') ap.vert = 'ALT';
      ap.managed = true;
      ap.sel.hdg = Math.abs(b.loc) > 2 ? ap.ils.h - Math.sign(b.loc) * 30 * DEG : ap.ils.h;
      if (ap.lat === 'HDG') ap.kept = true;
      if (ap.lat !== 'LOC') ap.lat = 'HDG';
      this.note(tr`進場：${ap.ils.airport} ${ap.ils.name} 跑道，等待攔截`);
    } else if (k === 'gear') {
      if (T.fixedGear) return this.note(tr('這架飛機的起落架是固定的，不用收放'), false, 2600);
      if (f.onGround) return this.note(tr('輪子撐著飛機的時候不能收起落架，離地以後再收'), false, 3000);
      c.gear = !c.gear;
      say(c.gear ? tr('放起落架') : tr('收起落架'));
    } else if (k === 'gearAlt') {
      if (T.fixedGear || f.onGround) return this.note(tr('重力放輪是起落架在空中放不下來時用的'), false, 3000);
      if (f.gravity || f.gear > 0.95) return this.note(tr('起落架已經放下'), false, 2200);
      c.gear = f.gravity = true;
      this.sound.cue('gear');
      say(tr('重力放輪：上鎖鬆開，輪子靠自己的重量放下'));
    } else if (k === 'flapsDown' || k === 'flapsUp') {
      if (T.heli) return this.note(tr('直升機沒有襟翼，升力由集體桿控制'), false, 2600);
      if (T.mil) return this.note(tr('襟翼跟著起落架自動收放，不用手動'), false, 2600);
      const n = clamp(c.flaps + (k === 'flapsDown' ? 1 : -1), 0, last);
      if (n > c.flaps && f.ias / KT > (T.flapSpeed[n] ?? 999) + 5)
        this.note(tr`速度太快，襟翼 ${T.flapName[n]} 的上限是 ${T.flapSpeed[n]} 節`, true);
      c.flaps = n;
      say(tr`襟翼 ${T.flapName[n]}`);
    } else if (T.heli && ['spoilers', 'arm', 'spoiler', 'autobrake'].includes(k))
      return this.note(tr('直升機沒有減速板，抬高機頭就會慢下來'), false, 2600);
    else if (k === 'spoilers') {
      c.spoilers = c.spoilers ? 0 : 1;
      say(c.spoilers ? tr('減速板放出') : tr('減速板收起'));
    } else if (k === 'spoiler') {
      c.spoilers = clamp(c.spoilers + v, 0, 1);
    } else if (k === 'arm') {
      if (c.spoilers) c.spoilers = 0;
      else c.armed = !c.armed;
      say(c.armed ? tr('擾流板預位') : tr('擾流板解除預位'));
    } else if (k === 'autobrake') {
      c.auto = c.auto === v ? 0 : v;
      say(c.auto ? tr`自動煞車 ${['', tr('低'), tr('中'), tr('最大')][v]}` : tr('自動煞車關閉'));
    } else if (k === 'park') {
      c.park = !c.park;
      const n = T.skids ? tr('旋翼煞車') : tr('停機煞車');
      say(c.park ? tr`${n}拉上` : tr`${n}放開`);
    } else if (k === 'thrust') {
      if (ap.thr) {
        ap.thr = false;
      }
      this.pilot.full && this.pilot.stop();
      c.throttle = clamp(c.throttle + v, 0, 1);
    } else if (k === 'trim') {
      c.trim = clamp(c.trim + v, -1, 1);
    } else if (k === 'master') {
      s.toggleMaster(v);
    } else if (k === 'mode') {
      s.mode = s.mode ? 0 : 1;
      if (s.mode)
        f.engines.forEach((e, i) => {
          if (s.master[i] && !e.run && T.maker === 'airbus') s.starting[i] = true;
        });
    } else if (k === 'starter') {
      if (T.turbo && !T.light) {
        const i = v ?? 1;
        if (!s.dc) return this.note(tr('起動機是電動的，先把 BAT 電瓶打開'), false, 3200);
        if (!s.mode) return this.note(tr('先把 ENG START 旋鈕轉到 START A&B，起動鈕才有作用'), false, 3200);
        if (f.engines[i].run) return this.note(tr`${i + 1} 號發動機已經在轉`, false, 1800);
        s.startEngine(i);
        return this.note(tr`${i + 1} 號起動機在轉，轉速過 10% 後把條件桿推到 FTR`, false, 3000);
      }
      if (T.piston) {
        if (!s.bat) return this.note(tr('起動機沒有電，先打開 MASTER BATTERY'), false, 3000);
        if (f.engines[0].run) return this.note(tr('發動機已經在轉'), false, 1800);
        s.startEngine(0);
        return s.master[0] && s.pumps[0]
          ? undefined
          : this.note(s.pumps[0] ? tr('起動機在轉，把 MIXTURE 推到底才會點著') : tr('燃油閥關著，先打開 FUEL VALVE'), false, 3000);
      }
      if (T.heli) {
        if (!s.air && s.apu < 0.95) return this.note(tr('起動機要靠 APU 的壓縮空氣，先把 APU 打開'), false, 3200);
        s.apuBleed = true;
        s.startEngine(v ?? 0);
        return this.note(tr`${(v ?? 0) + 1} 號起動機在轉，把動力桿推到 IDLE`, false, 2600);
      }
      if (!s.bat) return this.note(tr('起動機沒有電，先打開紅色的 MASTER BAT 主電源'), false, 3200);
      s.startEngine(0);
    } else if (k === 'baro') {
      s.std = false;
      s.baro = clamp(s.baro + Math.sign(v), 950, 1050);
    } else if (k === 'std') s.std = !s.std;
    else if (k === 'ndMode') s.ndMode = s.ndMode === 'ROSE' ? 'ARC' : 'ROSE';
    else if (k === 'fdT') ap.fd = !ap.fd;
    else if (k === 'chime') this.sound.chime();
    else if (k === 'chrono') {
      const l = this.lap;
      this.lap = !l ? { at: this.time, run: true } : l.run ? { at: this.time - l.at, run: false } : null;
      say(!l ? tr('計時開始，再按一次停止') : l.run ? tr`計時停止 ${this.elapsed()}，再按一次歸零` : tr('計時歸零'));
    } else if (k === 'ident') say('IDENT');
    else if (k === 'swapFreq') [this.atc.freq, this.atc.standby] = [this.atc.standby, this.atc.freq];
    else if (k === 'tune') {
      this.atc.dial = (this.atc.dial ?? 0) + v;
      this.atc.standby = (Math.round(clamp(+this.atc.standby + Math.sign(v) * 0.025, 118, 136.975) * 1000) / 1000).toFixed(3);
    } else if (k === 'scratch') this.scratch = v === null ? '' : ((this.scratch ?? '') + v).slice(0, 14);
    else if (k === 'lsk') {
      const P = this.plan;
      if ((s.mcdu ?? 'F-PLN') !== 'F-PLN') return;
      if (P && P.points[P.i + v] && !f.onGround) {
        P.direct(P.i + v, f);
        say(tr`直飛 ${P.points[P.i].name}`);
      }
    } else if (k === 'toConfig') {
      const bad = [
        c.flaps !== T.flapTake && tr('襟翼'),
        !T.turbo && !c.armed && tr('擾流板'),
        !T.turbo && !T.light && c.auto !== 3 && tr('自動煞車 MAX'),
        T.turbo && s.pwr !== 'TO' && (T.light ? tr('螺旋槳桿推到底') : 'PWR MGT'),
        T.turbo && !s.fly.every(Boolean) && (T.light ? tr('條件桿 LOW IDLE') : tr('條件桿 AUTO')),
        c.park && tr('停機煞車'),
      ].filter(Boolean);
      this.note(bad.length ? tr`起飛構型未完成：${bad.join(COMMA)}` : tr('起飛構型正常'), bad.length > 0);
    }
  }
  /** The cockpit stopwatch. */
  elapsed() {
    const l = this.lap,
      t = l ? Math.floor(l.run ? this.time - l.at : l.at) : 0,
      p = (n: number) => String(n).padStart(2, '0');
    return `${p(Math.floor(t / 60) % 100)}:${p(t % 60)}`;
  }
  /** Everything a press can change, to notice a press that changed nothing. */
  trace() {
    const s = this.sys,
      skip = new Set(['sim', 'f', 'type', 'plan', 'world', 'ils', 'airport']);
    return JSON.stringify(
      [
        s,
        this.ap,
        this.f.controls,
        this.set,
        this.atc?.freq,
        this.atc?.standby,
        this.lap,
        this.ui.open,
        this.ui.sheetOpen,
        this.bigMap?.open,
        this.planner?.open,
        this.cams.view,
        document.getElementById('note')?.textContent,
        document.getElementById('note')?.classList.contains('on'),
      ],
      (k, v) => (skip.has(k) ? undefined : v),
    );
  }
  /** Why a press did nothing, in the words on the control. */
  idle(h) {
    const f = this.f,
      t = this.describe(h);
    return /客艙|ATTEND|COMM/.test(t)
      ? tr('已響鈴呼叫客艙')
      : /GRD|地勤|MECH/.test(t)
        ? tr('已響鈴呼叫地勤')
        : /EMER/.test(t)
          ? tr('已響起緊急呼叫鈴')
          : /主警告|主注意|警告重置/.test(t)
            ? tr('目前沒有需要取消的警告')
            : /解除自動駕駛/.test(t)
              ? tr('自動駕駛目前沒有開啟')
              : /起動|START/.test(t)
                ? tr('發動機已經在運轉，不用再起動')
                : /滅火手柄/.test(t)
                  ? tr('目前沒有起火，手柄已在原位')
                  : tr`${label(t.split('：')[0])}：現在已經是這個狀態`;
  }
  /** Faster steps when a knob keeps turning. */
  fast(v: number, a: number, b: number) {
    const now = performance.now(),
      k = now - (this.spin ?? 0) < 90;
    this.spin = now;
    this.run = k ? (this.run ?? 0) + 1 : 0;
    return this.run > 6 ? b : a;
  }
  pickIls() {
    const f = this.f,
      ap = this.ap;
    if (this.arr && hyp(this.arr.x - f.p[0], this.arr.z - f.p[2]) < 60000) return (ap.ils = this.arr);
    const d = this.airport?.d;
    if (!d) return;
    ap.ils = [...d.ends].sort((a, b) => {
      const k = (e) => {
        const q = Autopilot.beam(f, e);
        return Math.abs(q.loc) + Math.abs(angle(f.heading - e.h)) / DEG + (q.valid ? 0 : 200);
      };
      return k(a) - k(b);
    })[0];
    this.arr ??= ap.ils;
  }
  say(who: string, en: string, zh: string) {
    this.atc.push(who, en, zh);
  }
  onPushed() {
    this.atc.state = 'pushed';
    this.atc.taxiOut();
  }
  closeDoors() {
    this.sys.doors = 0;
  }
  radio(q) {
    this.ui.radio(q);
    if (this.set.speech && this.rate <= 2)
      return this.sound.radio(
        q.en,
        {
          atc: this.atc.desk,
          other: this.atc.desk,
          me: 'me',
          pilot: ['oth', 'ot2', 'ot3'][hashText(/[A-Z]{1,3}\d+/.exec(q.en)?.[0] ?? '') % 3],
          ground: 'oth',
        }[q.who] ?? 'twr',
      );
    return 0;
  }
  volumes() {
    const v = this.set.vol ?? {};
    this.sound.level = v.engine ?? 1;
    this.sound.voice.level = { radio: v.radio ?? 1, guide: v.guide ?? 1 };
  }
  /** The runway ahead, for the instructor: distance to go and the slope the aircraft is on. */
  landEndAhead() {
    const f = this.f;
    let best = null;
    for (const e of this.airport?.d.ends ?? []) {
      const b = Autopilot.beam(f, e);
      if (b.along > 0 || b.dist > 30000 || Math.abs(b.side) > 500 - b.along * 0.12 || Math.cos(e.h - f.heading) < 0.8) continue;
      if (!best || b.dist < best.dist) best = { dist: b.dist, slope: Math.atan2(f.altitude - e.elevation, b.dist + 300) / DEG, end: e };
    }
    return best;
  }
  goAround() {
    const f = this.f,
      c = f.controls,
      ap = this.ap;
    c.reverse = false;
    ap.vert = 'CLB';
    ap.lat = 'HDG';
    ap.sel.hdg = f.heading;
    ap.sel.alt = Math.max(1219, f.altitude + 600);
    ap.loc = ap.gs = false;
    ap.managed = false;
    ap.sel.spd = f.speeds().v2 + 10;
    ap.thr = true;
    c.throttle = 1;
    c.flaps = Math.min(c.flaps, 3);
    setTimeout(() => (c.gear = false), 4000);
    if (this.plan) {
      this.plan.i = Math.max(0, this.plan.points.length - 3);
      this.plan.direct(this.plan.i, f);
      this.plan.phase = 'climb';
    }
  }
  /** The crew flies the whole trip by itself: no frames, tips or advice, only the line it taxis along. A lesson or a fault still explains itself. */
  get quiet() {
    return this.pilot.alone && !this.lesson && !this.drill.on;
  }
  /** A line that tells the person flying what to do. */
  hint(t: string, alarm = false, ms?: number) {
    if (!this.quiet) this.note(t, alarm, ms);
  }
  /** Clears what was on the screen when the crew takes over. */
  settled() {
    if (!this.quiet) return;
    this.coach.hush();
    this.advice.clear();
    this.target = null;
    this.quadrant?.mark(null);
    this.pit?.mark(null);
    this.lit = null;
    this.ui.note('', false, 0);
    this.ui.objective();
  }
  spot(id: string) {
    if (this.quiet) return;
    this.quadrant?.mark(id);
    if (id && !this.lesson) this.ring(id, 1800);
    if (this.cams.view !== 'cockpit' || !id || !this.pit) return;
    this.lit = id;
    this.litAt = this.time;
    this.pit.mark(id);
  }
  /** Turns the head to a control and rings it for a few seconds. */
  gazeAt(id: string) {
    const q = locate(this.pit, id);
    if (!q) return false;
    if (this.cams.view !== 'cockpit') this.view('cockpit');
    this.cams.gaze(q.at, q.glass ? 62 : 46);
    if (!this.lesson) this.quadrant?.mark(id);
    if (this.target?.id !== id) this.ring(id);
    return true;
  }
  ring(id: string, ms = 5000) {
    const t = (this.target = { id, brief: true });
    clearTimeout(this.rt);
    this.rt = setTimeout(() => {
      if (this.target === t) {
        this.target = null;
        this.teacher?.point();
      }
    }, ms);
  }
  view(v: string) {
    if (!this.cams.set(v)) return;
    if (v === 'cockpit') this.pit?.refresh(true);
    this.ui.view(v);
  }
  act() {
    this.ui.sync();
  }
  key(k: string | number) {
    const c = this.f.controls;
    if (k === 'camera') {
      const l = ['cockpit', 'chase', 'wing', 'tail', 'gear', 'tower', 'flyby'];
      this.view(l[(l.indexOf(this.cams.view) + 1) % l.length]);
    } else if (k === 'swap') this.view(this.cams.view === 'cockpit' ? 'chase' : 'cockpit');
    else if (k === 'pause') this.pause();
    else if (k === 'sound') {
      this.set.sound = !this.set.sound;
      this.sound.mute(!this.set.sound);
      this.store();
      this.note(this.set.sound ? tr('聲音開啟') : tr('靜音'), false, 900);
    } else if (k === 'faster' || k === 'slower') this.setRate(this.rate * (k === 'faster' ? 2 : 0.5));
    else if (k === 'hud' || k === 'names') {
      this.set[k] = !(this.set[k] !== false && this.set[k]);
      this.store();
      this.note(
        k === 'hud'
          ? this.set.hud
            ? tr('顯示飛行資訊')
            : tr('隱藏飛行資訊')
          : this.set.names
            ? tr('標出所有按鈕的名稱。滾輪拉近可以看到更多')
            : tr('隱藏按鈕名稱'),
        false,
        this.set.names && k === 'names' ? 3200 : 1100,
      );
      if (k === 'names' && this.set.names && this.cams.view !== 'cockpit') this.view('cockpit');
    } else if (k === 'headUp') {
      this.set.headUp = this.set.headUp === false;
      this.store();
      this.note(this.set.headUp ? tr('抬頭顯示器開啟') : tr('抬頭顯示器關閉'), false, 1100);
    } else if (k === 'bigmap') this.bigMap.toggle();
    else if (k === 'hide') this.ui.hide();
    else if (k === 'photo') this.ui.photo();
    else if (k === 'reset') {
      this.cams.reset();
      this.cams.look(1);
    } else if (k === 'reverse') {
      if (this.f.onGround) c.reverse = true;
    } else this.do(k as any);
    this.ui.sync();
  }
  pause(on = !this.paused) {
    this.paused = on;
    this.ui.sync();
    this.note(on ? tr('已暫停，仍可轉動視角與操作駕駛艙') : tr('繼續飛行'), false, on ? 2600 : 900);
  }
  setRate(r: number) {
    if (r > 1 && (this.f.onGround ? false : this.f.agl < 150))
      return this.note(tr('離地 500 呎以下不能加速時間，避免來不及反應'), false, 3000);
    this.rate = clamp(r, 0.25, 16);
    this.note(tr`時間 ${this.rate} 倍`, false, 1100);
    this.ui.sync();
  }

  // ---------- input ----------
  inputs() {
    const KEYS = {
        KeyC: 'camera',
        F2: 'swap',
        Backquote: 'swap',
        KeyT: 'ap',
        KeyL: 'appr',
        KeyP: 'pause',
        KeyG: 'gear',
        KeyX: 'flapsDown',
        KeyZ: 'flapsUp',
        KeyB: 'spoilers',
        Digit0: 'bigmap',
        KeyM: 'sound',
        KeyK: 'park',
        KeyN: 'navMode',
        KeyU: 'hide',
        KeyO: 'photo',
        Equal: 'faster',
        Minus: 'slower',
        Digit9: 'reset',
        KeyY: 'athr',
        KeyI: 'arm',
        KeyH: 'hud',
        KeyJ: 'names',
      },
      ours = /^(Key[WASDQERF]|Arrow|Space|Shift|Control|KeyV|Bracket)/,
      typing = (e: KeyboardEvent) => (e.target as any).matches?.('input,textarea,.choice') && (e.target as any).type !== 'range',
      cv = $('view'),
      H = this.held;
    addEventListener('keydown', (e) => {
      if (this.mode === 'menu') return this.ui.menuKey(e);
      if (this.mode !== 'fly' || e.metaKey || e.altKey || typing(e)) return;
      if (e.code === 'Escape') {
        if (this.planner.open) return this.planner.close();
        if (this.bigMap.open) return this.bigMap.toggle(false);
        this.ui.escape();
        return;
      }
      if (e.key === '?' || e.key === '？' || e.code === 'Slash') {
        if (e.repeat) return;
        e.preventDefault();
        const c = this.f.controls,
          w = this.shifted;
        if (w && e.shiftKey && performance.now() - w.at < 1500) {
          c.throttle = w.throttle;
          this.ap.thr = w.thr;
        }
        H.delete('ShiftLeft');
        H.delete('ShiftRight');
        this.ui.keys();
        return;
      }
      if (e.key === 'Shift' && !e.repeat) this.shifted = { at: performance.now(), throttle: this.f.controls.throttle, thr: this.ap.thr };
      /* a ? is typed with Shift, which must not move the throttle */ if (this.ui.sheetOpen) return;
      if (e.code === 'Enter' && this.teacher?.step?.ok && !(e.target as any).closest?.('button')) {
        this.teacher.ok();
        return;
      }
      if ((e.target as any).closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return;
      if (e.code === 'KeyV' && this.f.type.heli) {
        if (!e.repeat) this.do('hover');
        this.ui.sync();
      } else if (ours.test(e.code)) {
        H.add(e.code);
        e.preventDefault();
      } else if (e.repeat || e.ctrlKey) return;
      else if (/^Digit[1-8]$/.test(e.code)) {
        if (this.cams.view !== 'cockpit') this.view('cockpit');
        this.cams.look(+e.code[5]);
      } else if (KEYS[e.code]) {
        this.key(KEYS[e.code]);
        e.preventDefault();
      }
    });
    addEventListener('keyup', (e) => H.delete(e.code));
    addEventListener('blur', () => H.clear());
    addEventListener('resize', () => {
      this.E.dirty = true;
    });
    document.addEventListener('visibilitychange', () => {
      this.last = performance.now();
      H.clear();
    });
    const D = (this.drag = new Map());
    cv.addEventListener('pointerdown', (e) => {
      $('views').hidden = true;
      document.body.classList.remove('nav');
      cv.focus({ preventScroll: true });
      this.sound.cx?.resume?.();
      const h = this.point(e.clientX, e.clientY);
      D.set(e.pointerId, { x: e.clientX, y: e.clientY, moved: 0, h, t: performance.now() });
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      const d = D.get(e.pointerId);
      if (!d) {
        if (!this.coarse) this.hover(e);
        return;
      }
      const dx = e.clientX - d.x,
        dy = e.clientY - d.y;
      if (D.size === 2) {
        const o = [...D.entries()].find(([k]) => k !== e.pointerId)[1],
          was = hyp(d.x - o.x, d.y - o.y),
          now = hyp(e.clientX - o.x, e.clientY - o.y);
        this.cams.zoom((was - now) * 4);
        d.moved += 9;
      } else if (d.h?.item?.drag) {
        d.h.item.drag((-dy / innerHeight) * 2.6);
        d.moved += 9;
      } else {
        d.moved += Math.abs(dx) + Math.abs(dy);
        if (d.moved > 5) this.cams.drag(dx, dy);
      }
      d.x = e.clientX;
      d.y = e.clientY;
    });
    const up = (e) => {
      const d = D.get(e.pointerId);
      D.delete(e.pointerId);
      if (d && e.type === 'pointerup' && d.moved < 6) this.press(d.h, e);
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', () => this.ui.tip(null));
    cv.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const h = this.point(e.clientX, e.clientY);
        if (h?.item?.turn) {
          h.item.turn(Math.sign(e.deltaY));
          this.sound.touch('detent');
          this.hover(e);
        } else this.cams.zoom(e.deltaY);
      },
      { passive: false },
    );
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    const pad = $('stick'),
      S = this.stick,
      move = (e: PointerEvent) => {
        const w = pad.clientWidth * 0.46;
        let x = (e.clientX - S.cx) / w,
          y = (e.clientY - S.cy) / w;
        const l = hyp(x, y);
        if (l > 1) {
          S.cx += (x - x / l) * w;
          S.cy += (y - y / l) * w;
          x /= l;
          y /= l;
        }
        S.x = x;
        S.y = y;
      };
    // the stick starts from wherever the thumb lands, so taking hold of it never jerks the aircraft
    pad.addEventListener('pointerdown', (e) => {
      const r = pad.getBoundingClientRect(),
        m = r.width * 0.2,
        dx = e.clientX - r.left - r.width / 2,
        dy = e.clientY - r.top - r.height / 2,
        l = hyp(dx, dy) || 1,
        far = Math.max(0, l - m) / l;
      S.cx = r.left + r.width / 2 + dx - dx * far * 0.5;
      S.cy = r.top + r.height / 2 + dy - dy * far * 0.5;
      S.on = true;
      pad.setPointerCapture(e.pointerId);
      move(e);
    });
    pad.addEventListener('pointermove', (e) => S.on && move(e));
    for (const n of ['pointerup', 'pointercancel'])
      pad.addEventListener(n, () => {
        S.on = false;
        S.x = S.y = 0;
      });
    if (this.coarse) this.quadrant = new Quadrant(this);
  }
  /** What is under the pointer in the cockpit. */
  point(x: number, y: number) {
    const wing = this.cams.view === 'wing',
      R = wing && !this.f.type.small ? this.salon : this.pit;
    if (this.mode !== 'fly' || !(wing || this.cams.view === 'cockpit') || !R || this.ui.replaying) return null;
    const v = this.ray(x, y);
    return R.pick(R.eye.clone().add(this.cams.off), v);
  }
  hover(e: PointerEvent | WheelEvent) {
    const h = this.point(e.clientX, e.clientY),
      i = h?.item;
    const o = !i && this.cams.near && this.glass(e);
    $('view').style.cursor = i
      ? i.drag
        ? 'ns-resize'
        : 'pointer'
      : o && o.s === this.cams.near.o && touch(o.s.cv, o.u, o.v)
        ? 'pointer'
        : '';
    this.ui.tip(i ? this.describe(h) : null, e.clientX, e.clientY);
  }
  describe(h) {
    const i = h.item,
      t = String(i.tip ?? i.label ?? h.panel?.name ?? '').replace(/\n/g, ' ');
    return i.get ? `${t}：${i.get() ? '開' : '關'}` : t;
  }
  /** The display under the finger, for leaning in to read it. */
  glass(e) {
    const P = this.pit;
    if (this.cams.view !== 'cockpit' || !P || this.mode !== 'fly' || this.ui.replaying) return null;
    const v = this.ray(e.clientX, e.clientY),
      o = P.eye.clone().add(this.cams.off);
    let best = null;
    for (const s of P.screens) {
      if (!s.inv || !s.w) continue;
      const a = o.clone().applyMatrix4(s.inv),
        d = v.clone().transformDirection(s.inv);
      if (Math.abs(d.z) < 1e-4) continue;
      const t = -a.z / d.z;
      if (t < 0.05) continue;
      const x = a.x + d.x * t,
        y = a.y + d.y * t;
      if (Math.abs(x) < s.w / 2 && Math.abs(y) < s.h / 2 && (!best || t < best.t)) best = { t, s, u: x / s.w + 0.5, v: 0.5 - y / s.h };
    }
    return best;
  }
  /** Direction through a point of the picture, in the aircraft's axes. */
  ray(x: number, y: number) {
    return V((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5)
      .applyMatrix4(this.E.near.projectionMatrixInverse)
      .applyMatrix4(this.E.near.matrixWorld)
      .normalize()
      .applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(...this.f.q)).transpose());
  }
  press(h, e) {
    const i = h?.item;
    if (!i) {
      const o = !h?.lever && this.glass(e);
      if (!o) return;
      const key = this.cams.near?.o === o.s && this.sys.displays && touch(o.s.cv, o.u, o.v);
      if (!key) return this.cams.lean(o.s);
      key.run(key.k);
      this.sound.click();
      this.pit.paint(o.s);
      return;
    }
    if (
      this.coarse &&
      i.turn &&
      !(i.act && ['mode', 'apuMaster', 'autobrake', 'belts', 'wiper', 'mixture', 'spoilers', 'flaps'].includes(i.id))
    )
      return this.ui.knob(i, this.describe(h));
    if (i.act) {
      this.pilot.rest = false;
      const was = this.trace();
      // a panel switch has a sound of its own; a lever sounds like the command it gives
      if (i.k) this.sound.touch(switchCue(i));
      i.act();
      if (!i.k) this.sound.click();
      this.ui.sync();
      const none = was === this.trace();
      if (none && !/^操縱|^側桿/.test(this.describe(h))) this.note(this.idle(h), false, 2200);
      if (!this.coarse) this.hover(e);
      else if (!none) this.note(this.describe(h), false, 1100);
    }
  }
  pressed = 0;
  steer(dt: number) {
    const H = this.held,
      c = this.f.controls,
      f = this.f,
      ap = this.ap,
      dn = (...k) => k.some((q) => H.has(q)),
      ease = (v: number, to: number, k: number) => v + (to - v) * Math.min(1, dt * k),
      view = this.cams.view;
    let x = (dn('KeyD', 'ArrowRight') ? 1 : 0) - (dn('KeyA', 'ArrowLeft') ? 1 : 0),
      y = (dn('KeyS', 'ArrowDown') ? 1 : 0) - (dn('KeyW', 'ArrowUp') ? 1 : 0),
      r = (dn('KeyE', 'hold-rudR') ? 1 : 0) - (dn('KeyQ', 'hold-rudL') ? 1 : 0),
      analog = false,
      brake = dn('Space', 'hold-brake') ? 1 : 0;
    if (view === 'walk' || view === 'drone') {
      let mx = (dn('KeyD') ? 1 : 0) - (dn('KeyA') ? 1 : 0),
        mz = (dn('KeyW') ? 1 : 0) - (dn('KeyS') ? 1 : 0);
      if (this.stick.on) {
        mx = this.stick.x;
        mz = -this.stick.y;
      }
      this.cams.move(mx, r, mz, dt, dn('ShiftLeft', 'ShiftRight'));
      x = (dn('ArrowRight') ? 1 : 0) - (dn('ArrowLeft') ? 1 : 0);
      y = (dn('ArrowDown') ? 1 : 0) - (dn('ArrowUp') ? 1 : 0);
      r = 0;
      if (view === 'walk') return;
    } else if (this.stick.on) {
      const q = f.type.heli ? 0.35 : f.type.mil ? 0.2 : f.type.prop ? 0.3 : 0.5,
        soft = (v: number) => v * (q + (1 - q) * Math.abs(v));
      /* gentle round the middle, all of it at the rim */ x = soft(this.stick.x);
      y = soft(this.stick.y);
      analog = true;
      if (f.onGround) r ||= this.stick.x;
    }
    const g = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.axes.length >= 2);
    if (g) {
      const dz = (v: number) => (Math.abs(v) < 0.09 ? 0 : (v - Math.sign(v) * 0.09) / 0.91),
        gx = dz(g.axes[0]),
        gy = dz(g.axes[1]),
        b = (i: number | string | number) => !!g.buttons[i]?.pressed;
      if (gx || gy) {
        x = gx * Math.abs(gx);
        y = gy * Math.abs(gy);
        analog = true;
      }
      if (g.mapping === 'standard') {
        const gz = dz(g.axes[2] ?? 0);
        if (gz) r = gz;
        const th = (g.buttons[7]?.value ?? 0) - (g.buttons[6]?.value ?? 0);
        if (Math.abs(th) > 0.05) {
          ap.thr = false;
          c.throttle = clamp(c.throttle + th * dt * 0.5, 0, 1);
        }
        if (b(1)) brake = 1;
        this.padWas ??= {};
        for (const [i, a] of [
          [3, 'camera'],
          [2, 'gear'],
          [4, 'flapsUp'],
          [5, 'flapsDown'],
          [0, 'ap'],
          [9, 'pause'],
        ]) {
          if (b(i) && !this.padWas[i]) this.key(a);
          this.padWas[i] = b(i);
        }
      } else if (g.axes.length > 3) {
        const t = (1 - g.axes[3]) / 2;
        if (Math.abs(t - (this.padT ?? t)) > 0.01) {
          ap.thr = false;
          c.throttle = t;
        }
        this.padT = t;
        if (g.axes[2] !== undefined) r = dz(g.axes[2]) || r;
      }
    }
    if (view !== 'drone') {
      if (dn('ShiftLeft', 'ShiftRight', 'KeyR', 'hold-thrUp')) {
        if (ap.thr) {
          ap.thr = false;
          this.ui.sync();
        }
        c.throttle = Math.min(1, c.throttle + dt * 0.45);
      }
      if (dn('ControlLeft', 'ControlRight', 'KeyF', 'hold-thrDown')) {
        if (ap.thr) {
          ap.thr = false;
          this.ui.sync();
        }
        c.throttle = Math.max(0, c.throttle - dt * 0.45);
      }
    }
    if (dn('BracketRight', 'hold-trimUp')) c.trim = clamp(c.trim + dt * 0.18, -1, 1);
    if (dn('BracketLeft', 'hold-trimDown')) c.trim = clamp(c.trim - dt * 0.18, -1, 1);
    if (f.type.heli && view !== 'drone') {
      const mv = dn('ShiftLeft', 'ShiftRight', 'KeyR', 'hold-thrUp', 'ControlLeft', 'ControlRight', 'KeyF', 'hold-thrDown');
      if (mv) this.settle = false;
      else if (this.lifting && f.easy) this.settle = true;
      this.lifting = mv;
      if (this.settle && !ap.on) {
        const to = !f.onGround ? 0.5 : c.throttle < 0.5 && f.touch ? 0 : c.throttle;
        c.throttle += clamp(to - c.throttle, -dt * 0.9, dt * 0.9);
        if (c.throttle === to) this.settle = false;
      }
    } // let go of the collective and it holds the height
    if (this.hovering) {
      if (f.crashed || f.onGround || ap.on || this.pilot.full || Math.abs(x) > 0.3 || Math.abs(y) > 0.3) {
        this.hovering = null;
        f.guide = null;
        this.ui.sync();
      } else {
        const h = this.hovering,
          v = c.throttle - 0.5;
        if (Math.abs(v) > 0.03) h.alt = null;
        else if (Math.abs(f.v[1]) < 1) h.alt ??= f.p[1];
        f.guide = {
          climb:
            Math.abs(v) > 0.03 ? Math.max(v * 14, -Math.max(0.7, f.agl * 0.3)) : h.alt === null ? 0 : clamp((h.alt - f.p[1]) * 0.5, -2, 2),
          spd: 0,
          side: 0,
          bank: 0,
          own: true,
        };
      }
    }
    const taking = Math.abs(x) > 0.3 || Math.abs(y) > 0.3 || (f.onGround && (Math.abs(r) > 0.3 || brake));
    if (taking) this.pilot.rest = false;
    if (taking && this.pilot.full) {
      this.pilot.stop();
      if (ap.on) {
        ap.off();
        this.alerts.disconnect(true);
      }
      this.note(tr('改由你操控'));
      this.ui.sync();
    } else if (ap.on && (Math.abs(x) > 0.3 || Math.abs(y) > 0.3)) {
      ap.off();
      this.alerts.disconnect(true);
      this.ui.sync();
      this.note(tr('手動操作，自動駕駛解除'));
    }
    if (this.show) {
      if (x || y || view === 'walk') this.show = null;
      else {
        [x, y] = this.show(this);
        analog = true;
      }
    }
    if (!ap.on && !this.pilot.full) {
      const k = analog ? 14 : 5,
        quick = f.type.mil || f.type.prop;
      /* a tap on a key banks a nimble aircraft a little, holding it banks it fully */ this.pressed = x && !analog ? this.pressed + dt : 0;
      if (quick && !analog && !f.onGround) x *= clamp(0.35 + this.pressed * 0.9, 0, 1);
      c.roll = ease(c.roll, x, x ? k : quick ? 22 : 13);
      c.pitch = ease(c.pitch, y * (analog ? 1 : 0.8), y ? k * 0.7 : 9);
      const rud = f.onGround && !r && !analog ? x : r;
      c.yaw = ease(c.yaw, rud, 5);
      c.steer = 0;
      c.brake = this.drill.brake ? 1 : brake;
      if (dn('KeyV', 'lever-reverse')) {
        if (c.throttle < 0.06 && f.onGround) c.reverse = true;
      } else c.reverse = false;
    }
  }

  // ---------- running ----------
  step(dt: number) {
    const f = this.f;
    this.time += dt;
    this.minuteOfDay = (this.minuteOfDay + dt / 60) % 1440;
    if (!f.onGround || f.engines.some((e) => e.run)) this.flightMinutes += dt / 60;
    this.tick = (this.tick ?? 0) + 1;
    if (this.tick % 4 === 0) {
      this.ap.update(dt * 4);
      this.sys.update(dt * 4);
      this.pilot.update(dt * 4);
      this.inCloud = this.terrain.cloudAt(...(f.p as [any, any, any]));
    }
    f.step(dt);
    if (f.touch && f.touch !== this.heard) {
      this.heard = f.touch;
      this.landings++;
      this.sound.thump(f.touch.sink);
      this.smoke(f.p, f.type, f.heading, f.gs);
      const e = this.landEnd(),
        ok = e && (!this.challenge || !this.arr || (e.name === this.arr.name && e.airport === this.arr.airport));
      this.score = ok ? grade(f, e) : null;
      this.scoreEnd = ok ? e : null;
      /* a challenge names its runway */ this.hint(tr`著陸 ${f.touch.fpm} 呎／分`, false, 3500);
      this.bump = 0.02;
    }
  }
  landEnd() {
    const t = this.f.touch,
      d = this.airport?.d;
    if (!t || !d) return null;
    const on = d.onRunway(t.x, t.z, 40);
    return on
      ? d.ends
          .filter((e) => e.runway === on.r)
          .sort((a, b) => Math.abs(angle(a.h - this.f.heading)) - Math.abs(angle(b.h - this.f.heading)))[0]
      : null;
  }
  smoke(p: Vec, T: AircraftType, h: number, gs: number) {
    for (const [x, z] of T.mains) {
      const s = Math.sin(h),
        c = Math.cos(h),
        X = p[0] + s * z - c * x,
        Z = p[2] - c * z - s * x;
      for (let i = 0; i < 9; i++)
        this.puffs.add(
          [X + s * i * 2.4, this.terrain.ground(X, Z) + 0.4, Z - c * i * 2.4],
          [s * gs * 0.25, 0.6 + Math.random(), -c * gs * 0.25],
          T.prop ? 0.8 : 1.6,
          T.prop ? 1.5 : 3.4,
          1.4 + Math.random(),
          T.prop ? 0.18 : 0.4,
        );
    }
  }
  /** Spray, contrails, vortices and reverse-thrust dust. */
  effects(dt: number) {
    const f = this.f,
      T = f.type,
      P = this.puffs,
      r = Math.random,
      far = this.terrain.u.uWet.value;
    if (T.heli && f.agl < 24 && f.nr > 0.6 && f.torque > 0.12) {
      const lift = Math.min(1, f.lift / (f.mass * 9.8)),
        k = lift * (1 - f.agl / 24),
        water = this.terrain.wet(f.p[0], f.p[2]) && !this.airport?.paved(f.p[0], f.p[2]),
        hard = this.airport?.paved(f.p[0], f.p[2]),
        rate = water ? 90 : hard ? 12 : 46;
      if (r() < dt * rate * k)
        for (let i = 0; i < 2; i++) {
          const a = r() * 6.283,
            R = 4 + r() * 7,
            X = f.p[0] + Math.sin(a) * R,
            Z = f.p[2] + Math.cos(a) * R,
            v = 9 + r() * 7;
          P.add(
            [X, this.terrain.ground(X, Z) + 0.3, Z],
            [Math.sin(a) * v, 0.4 + r() * 1.2, Math.cos(a) * v],
            water ? 0.7 : 1.1,
            water ? 3.6 : 5,
            1.1 + r() * 0.9,
            (water ? 0.34 : hard ? 0.07 : 0.2) * (0.4 + k),
            water ? 1.15 : hard ? 0.95 : 0.78,
          );
        }
    }
    if (f.onGround && f.gs > 18 && far > 0.4 && r() < dt * 40)
      for (const [x, z] of T.mains) {
        const q = rotate(f.q, [x, T.groundY + 0.3, z - 1]);
        P.add(
          [f.p[0] + q[0], f.p[1] + q[1], f.p[2] + q[2]],
          [f.v[0] * 0.5 + r() * 3, 2 + r() * 3, f.v[2] * 0.5 + r() * 3],
          1.2,
          6,
          0.9,
          0.22,
        );
      }
    if (T.prop) return;
    const cold = f.temp < 236;
    if (cold && !f.onGround && r() < dt * 30)
      for (const p of T.pods) {
        const q = rotate(f.q, [p[0], p[1], p[2] - 14]);
        P.add([f.p[0] + q[0], f.p[1] + q[1], f.p[2] + q[2]], [0, 0, 0], 2.5, 1.1, 14, 0.5, 1.15);
      }
    if (!f.onGround && (f.nz > 1.7 || (f.flap > 2 && (this.inCloud > 0 || this.rain > 0.2))) && r() < dt * 40)
      for (const k of [1, -1]) {
        const q = rotate(f.q, [T.tip[0] * k * 0.98, T.tip[1], T.tip[2] - 1]);
        P.add([f.p[0] + q[0], f.p[1] + q[1], f.p[2] + q[2]], [0, 0, 0], 0.5, 0.6, 1.4, 0.32);
      }
    if (f.rev > 0.5 && far > 0.4 && r() < dt * 40)
      for (const p of T.pods) {
        const q = rotate(f.q, [p[0], T.groundY + 0.6, p[2] + 1]);
        P.add(
          [f.p[0] + q[0], f.p[1] + q[1], f.p[2] + q[2]],
          [f.v[0] * 1.1 + (r() - 0.5) * 12, 2 + r() * 4, f.v[2] * 1.1 + (r() - 0.5) * 12],
          2,
          9,
          0.8,
          0.2,
        );
      }
    for (const e of f.engines)
      if (e.fire && r() < dt * 40) {
        const p = T.pods[f.engines.indexOf(e)],
          q = rotate(f.q, [p[0], p[1], p[2] - 4]);
        P.add([f.p[0] + q[0], f.p[1] + q[1], f.p[2] + q[2]], [f.v[0] * 0.6, 1, f.v[2] * 0.6], 2, 5, 2, 0.7, 0.12);
      }
  }
  frame(t: number) {
    if (this.E.lost) return;
    requestAnimationFrame((q) => this.frame(q));
    const raw = (t - this.last) / 1000;
    this.last = t;
    if (document.hidden) return;
    const dt = clamp(raw, 0, 0.1);
    this.advance(dt);
    this.render(dt);
    this.measure(raw);
  }
  /** All that changes with time, before the picture. */
  advance(dt: number) {
    const run = this.mode === 'fly' && !this.paused && !this.ui.replaying && !this.ui.photoOpen;
    if (this.mode === 'fly') {
      this.steer(run ? dt : 0.016);
      if (run) {
        const total = dt * this.rate;
        /* whole steps of about 1/120 s that end exactly at this frame: a remainder carried over would make the ground jump back and forth */ const n =
            Math.min(220, Math.max(1, Math.ceil(total * 120 - 0.2))),
          h = Math.min(total / n, 0.01);
        if (h > 0)
          for (let i = 0; i < n; i++) {
            this.step(h);
            if (this.f.crashed) break;
          }
        this.replay.record(this, total);
        this.effects(dt);
        this.events(total);
        this.keeper.update(total);
        this.atc.update(dt);
        this.watchAirport();
        this.outbound(dt);
        if (this.rate > 1 && !this.f.onGround && this.f.agl < 150 && this.f.v[1] < 0) this.setRate(1);
      } else if (this.paused) this.sys.update(0);
    } else this.time += dt;
    this.bump = Math.max(0, (this.bump ?? 0) - dt * 0.05);
    this.terrain.u.uTime.value = this.time % 3600;
    const w = this.windAt([0, 1500, 0], true),
      D = this.terrain.u.uDrift.value;
    if (run) {
      D.x += (w[0] * dt * this.rate) / 1000;
      D.y += (w[2] * dt * this.rate) / 1000;
    }
    this.applyWeather(this.mode === 'load' ? 1 : Math.min(0.99, dt * 0.5 * (this.mode === 'fly' ? (run ? Math.min(this.rate, 4) : 0) : 8)));
    if (run) this.storm(dt);
    this.delta = run ? dt * this.rate : this.mode === 'menu' ? dt : 0;
  }
  render(dt: number) {
    const f = this.ui.replaying ? this.replay.at(this.ui.replayAt, this.f) : this.f,
      E = this.E,
      T = this.terrain;
    if (!this.plane || (this.mode !== 'fly' && !this.shown)) return;
    const cam = this.cams.get(f, dt),
      eye = cam.eye,
      F = cam.F.clone().normalize();
    E.aim(eye, F, cam.U, cam.fov, cam.near);
    {
      const q = T.treeU.uSight.value,
        to = (cam as any).sight;
      if (to) {
        const d = to.clone().sub(eye),
          l = d.length();
        q.set(d.x / l, d.y / l, d.z / l, l);
        T.treeU.uSightWide.value = f.type.span * 0.6;
      } else q.w = 0;
    }
    T.select(eye, new THREE.Matrix4().multiplyMatrices(E.camera.projectionMatrix, E.camera.matrixWorldInverse));
    T.plant(eye, small ? 60 : 160);
    T.near(eye);
    T.thin(new THREE.Matrix4().multiplyMatrices(E.camera.projectionMatrix, E.camera.matrixWorldInverse));
    if (this.airport) {
      this.airport.clear = this.mode === 'menu';
      this.airport.update(eye, this.delta);
      this.paint.update(eye, E.F, eye.y - T.ground(eye.x, eye.z));
    }
    for (const [p, x, z] of this.towers) {
      const on = hyp((x as any) - eye.x, (z as any) - eye.z) < 45000;
      (p as any).show(on);
      if (on) (p as any).put(eye, x, T.ground(x, z), z, 0.4);
    }
    this.traffic.update(eye, this.delta);
    if (this.mode === 'fly') this.ground.update(eye, this.delta);
    this.mission?.draw(eye);
    this.guide.update(eye, this.set.guide && !this.pilot.rest && f.onGround && !this.ui.replaying);
    this.puffs.update(eye, this.delta, this.windAt([eye.x, eye.y, eye.z], true), E.day);
    const L = this.mode === 'menu' ? { nav: 1, beacon: 0, strobe: 0, landing: 0 } : this.sys.dc ? this.sys.lights : {},
      inside = cam.cabin && !this.ui.replaying,
      seated = cam.window && !this.ui.replaying && this.mode === 'fly';
    if (seated) this.salon ??= new Salon(T, f.type, this, T.aniso);
    this.plane.show(!inside, true);
    this.plane.cabin.value = this.sys.dc && !f.type?.small ? T.u.uNight.value : 0;
    this.plane.pose(eye, f.p, f, L);
    const u = T.u;
    u.uLamp.value = (L.landing ? 1 : L.taxi ? 0.4 : 0) * clamp(u.uNight.value * 1.5 + (this.rain > 0 ? 0.2 : 0), 0, 1);
    const l = rotate(f.q, [0, this.f.type.groundY + 2, this.f.type.noseZ]),
      d = rotate(f.q, [0, -0.06, 1]);
    u.uLampPos.value.set(f.p[0] + l[0] - eye.x, f.p[1] + l[1] - eye.y, f.p[2] + l[2] - eye.z);
    u.uLampDir.value.set(...d).normalize();
    this.floodlight(eye);
    this.exhaust(f as Flight, eye, !cam.cabin && !cam.window);
    this.fall(eye, this.ui.replaying ? dt : this.delta / Math.max(1, this.rate), !!(cam.cabin || cam.window));
    this.listen = Math.hypot(eye.x - f.p[0], eye.y - f.p[1], eye.z - f.p[2]);
    if (seated) {
      this.salon.pose(f.q, this.cams.shake);
      this.salon.refresh();
    }
    if (inside) {
      const at_ = this.pit.eye.clone().add(this.cams.off).add(this.cams.shake);
      this.pit.pose(f.q, at_);
      this.pit.refresh();
      if (this.lit && this.time - this.litAt > 2.5 && !this.paused) {
        this.pit.mark(null);
        this.lit = null;
      }
    }
    const shade =
      0.15 + 0.85 * (this.sunny = mix(this.sunny ?? 1, T.sunThrough([eye.x, eye.y, eye.z]), dt > 0.5 ? 1 : 1 - Math.exp(-dt * 3)));
    E.reach = Math.max(24, f.type.span * 1.05);
    E.own = (this.plane as any)?.full ?? this.plane;
    E.draw({
      shadow: V(...f.p),
      over:
        inside || seated
          ? (near, ex, day) => {
              const R = inside ? this.pit : this.salon;
              R.light(near, ex, day, shade, E.r);
              E.r.render(R.scene, near);
            }
          : null,
    });
    this.ui.update(dt, f, cam);
    this.quadrant?.update();
    this.hud.update();
    this.bigMap.update(dt);
    this.names.update();
    this.advice.update(dt);
    this.listen = hyp(cam.eye.x - f.p[0], cam.eye.y - f.p[1], cam.eye.z - f.p[2]);
    this.sound.update(this, this.mode === 'fly' && !this.paused && !this.ui.replaying, !!(cam.cabin || cam.window), !!cam.window);
  }
  /** The floodlight masts nearest to the camera, for the light they throw on the apron and on what stands there. */
  floodlight(eye: THREE.Vector3) {
    const u = this.terrain.u,
      A = this.airport,
      F: THREE.Vector4[] = u.uFlood.value;
    F.forEach((q) => (q.w = 0));
    if (!A?.floods?.length || u.uNight.value < 0.01) return;
    const x = eye.x - A.d.c[0],
      z = eye.z - A.d.c[1],
      near = A.floods.map((q) => [hyp(q[0] - x, q[2] - z), q]).sort((a, b) => a[0] - b[0]),
      last = Math.min(2200, near[F.length]?.[0] ?? 1e9);
    F.forEach((v, i) => {
      const [far, q] = near[i] ?? [];
      // the farthest fade out before another takes their place
      if (q && far < last) {
        v.set(q[0] - x, q[1] - eye.y, q[2] - z, smooth(last, last * 0.75, far));
        u.uFloodAim.value[i].set(Math.sin(q[3]), -Math.cos(q[3]));
      }
    });
  }
  /** Light of the afterburner on what is near it, and the shimmer of hot air behind a jet. */
  exhaust(f: Flight, eye: THREE.Vector3, outside: boolean) {
    const T = f.type,
      E = this.E,
      u = this.terrain.u,
      S = E.fu.uShim.value,
      at = (z: number, x = T.pods[0][0]) => {
        const q = rotate(f.q, [x, T.pods[0][1], T.pods[0][2] + z]);
        return V(f.p[0] + q[0] - eye.x, f.p[1] + q[1] - eye.y, f.p[2] + q[2] - eye.z);
      };
    S.y = 0;
    u.uFire.value.w = 0;
    if (T.prop || T.heli || !T.pods?.length) return;
    const e = f.engines[0],
      ab = Math.max(...f.engines.map((q) => q.ab ?? 0));
    if (ab > 0.01) {
      const p = at(-3.4, 0);
      u.uFire.value.set(p.x, p.y, p.z, ab * (0.1 + 0.9 * u.uNight.value) * (0.9 + 0.1 * Math.sin((f.time ?? 0) * 47)));
    }
    if (!outside || !e.run) return;
    const twin = T.mil,
      m = new THREE.Matrix4().multiplyMatrices(E.camera.projectionMatrix, E.camera.matrixWorldInverse),
      R = T.mil ? 0.6 : T.pods[0][3] * 0.75,
      L = T.mil ? 13 + 9 * (e.ab ?? 0) : R * 16,
      on = (p: THREE.Vector3) => {
        const q = p.clone().applyMatrix4(m);
        return p.dot(E.F) < 1 ? null : [q.x * 0.5 + 0.5, q.y * 0.5 + 0.5, p.dot(E.F)];
      };
    const a = on(at(T.mil ? -1 : -R * 2.4, twin ? 0 : undefined)),
      b = on(at(T.mil ? -L : -R * 2.4 - L, twin ? 0 : undefined));
    if (!a || !b || Math.max(a[2], b[2]) > 260) return;
    const k = 1 / (2 * Math.tan((E.fov * DEG) / 2));
    E.fu.uHeat.value.set(a[0], a[1], b[0], b[1]);
    S.set((R * 1.5 * k) / a[2], (R * 3.6 * k) / b[2], 0.02 + 0.03 * e.n1 + 0.035 * ab, innerWidth / innerHeight);
  }
  /** Lowers the resolution when frames take too long. */
  measure(raw: number) {
    if (raw > 0.4 || this.mode !== 'fly') return;
    this.ms = mix(this.ms ?? 16, raw * 1000, 0.05);
    if (this.time < (this.tuneAt ?? 6)) return;
    this.tuneAt = this.time + 2.5;
    const q = this.set.quality,
      E = this.E,
      lo = q === 'high' ? 0.85 : 0.6,
      hi = q === 'low' ? 0.7 : 1,
      soft = q === 'high' ? 1 : 0.68,
      S = E.scale,
      C = E.crisp;
    if (this.ms > 27) {
      if (S > lo + 0.01) E.scale = Math.max(lo, S * 0.88);
      else if (this.ms > 30 && this.terrain.tier < 2) {
        this.terrain.tier++;
        E.scale = Math.min(hi, S + 0.08);
      } else if (C > soft + 0.01) E.crisp = Math.max(soft, C * 0.9);
      else return;
      E.dirty = true;
    } // the instruments give way last
    else if (this.ms < 18 && (C < 1 || S < hi)) {
      if (C < 1) E.crisp = Math.min(1, C * 1.05);
      else E.scale = Math.min(hi, S * 1.06);
      E.dirty = true;
    } else if (S > hi) {
      E.scale = hi;
      E.dirty = true;
    }
  }

  // ---------- what happens on the way ----------
  /** Greatest height above the ground since take-off, in feet; -1 for a flight that began in the air. */
  topped = -1;
  /** Traffic alert of the step before. */
  evading = 0;
  /** A flock in the way: one engine swallows birds, and on a large aircraft a hydraulic line gives way soon after. */
  birds() {
    const f = this.f,
      T = f.type,
      s = this.sys;
    if (f.onGround || f.agl < 5) return this.note(tr('離地以後才會遇到鳥擊'), false, 2600);
    const live = f.engines.map((e, i) => i).filter((i) => f.engines[i].run),
      i = live[Math.floor(Math.random() * live.length)] ?? 0,
      pod = T.pods?.[i] ?? [0, 0, T.noseTip];
    for (let k = 0; k < 26; k++) {
      const q = rotate(f.q, [pod[0] + (Math.random() - 0.5) * 5, pod[1] + (Math.random() - 0.5) * 3, pod[2] + Math.random() * 6]);
      this.puffs.add(
        [f.p[0] + q[0], f.p[1] + q[1], f.p[2] + q[2]],
        [f.v[0] * (0.4 + Math.random() * 0.4), Math.random() * 4 - 1, f.v[2] * (0.4 + Math.random() * 0.4)],
        k % 3 ? 0.35 : 1.6,
        k % 3 ? 0.4 : 5,
        0.8 + Math.random() * 1.4,
        0.6,
        k % 3 ? 0.1 : 0.3,
      );
    }
    this.sound.cue('birds');
    this.sys.fail['engine' + (i + 1)] = true;
    if (!T.small && !T.heli && f.n > 1) s.hurt = 25 + Math.random() * 20;
    this.note(tr('鳥擊！飛機撞上鳥群'), true, 4000);
  }
  /** The next fault out of the blue. */
  trouble() {
    const f = this.f,
      T = f.type,
      air = !f.onGround,
      L = T.prop
        ? ['engine1']
        : [
            ...f.engines.flatMap((e, i) => ['engine' + (i + 1), 'fire' + (i + 1)]),
            'hyd',
            'elec',
            ...(air ? ['birds'] : []),
            ...(air && !T.fixedGear && f.gear < 0.05 ? ['gear'] : []),
            ...(!T.small && !T.heli && f.altitude > 3600 ? ['press'] : []),
          ],
      open = L.filter((k) => !this.sys.fail[k]),
      k = open[Math.floor(Math.random() * open.length)];
    if (k === 'birds') this.birds();
    else if (k) this.sys.fail[k] = true;
  }
  events(dt: number) {
    if (this.surprise > 0 && (this.surprise -= dt / Math.max(1, this.rate)) <= 0) {
      /* the fault asked for, in this flight only */ this.trouble();
    }
    const f = this.f,
      c = f.controls,
      T = f.type,
      S = this.sound,
      said = this.said,
      once = (k: string, fn) => {
        if (!said.has(k)) {
          said.add(k);
          fn();
        }
      };
    this.warn = '';
    if (f.crashed) {
      S.crash();
      this.live = false;
      this.finish(true);
      return;
    }
    this.alerts.update(dt);
    this.drill.update(dt);
    if (this.lesson && !this.drill.on) this.teach(dt);
    this.coach.update(dt);
    this.mission?.update(dt);
    if (this.tour)
      for (const p of this.tour)
        if (!p.seen && hyp(p.x - f.p[0], p.z - f.p[2]) < 2600 && !f.onGround) {
          p.seen = true;
          this.note(tr`已飛越${p.name}`, false, 3500);
        }
    const agl = f.agl / FT,
      kt = f.ias / KT,
      V_ = f.speeds(),
      jet = !T.prop && !T.heli;
    if (!f.onGround && f.agl > 60) this.reported = false;
    this.still = this.settledIn() ? this.still + dt : 0;
    if (this.still > 2) {
      this.still = 0;
      this.arrived();
    }
    if (f.onGround && T.heli) {
      if (
        f.touch &&
        f.gs < 1 &&
        c.throttle < 0.2 &&
        !this.reported &&
        this.time > 0 &&
        (this.challenge || (this.lesson === null && !this.plan && !this.job && !this.pilot.full))
      ) {
        this.reported = true;
        this.finish(false);
      }
      return;
    }
    if (f.onGround) {
      this.topped = 0;
      if (!f.touch && c.throttle > 0.5) {
        if (jet && kt > 100) once('100', () => S.say('one hundred knots'));
        if (jet && !T.small && kt > V_.v1 / KT) once('v1', () => S.say('V one'));
        if (kt > V_.vr / KT)
          once('vr', () => {
            S.say('rotate');
            if (!this.pilot.full) this.note(tr('拉起機頭（按住 S）'), false, 2600);
          });
      }
      if (
        f.touch &&
        f.gs < (this.challenge ? 9 : 1) &&
        !this.reported &&
        this.time > 0 &&
        (this.challenge || (this.lesson === null && !this.plan && !this.job && !this.pilot.full))
      ) {
        this.reported = true;
        this.finish(false);
      }
      if (f.rev > 0.9 && f.gs < 33) once('70', () => S.say('seventy knots'));
      return;
    }
    if (f.v[1] > 1.5 && f.agl > 12 && !T.heli) once('up', () => S.say('positive climb'));
    const calls =
      T.small && jet
        ? {}
        : jet
          ? {
              2500: 'twenty five hundred',
              1000: 'one thousand',
              500: 'five hundred',
              400: 'four hundred',
              300: 'three hundred',
              200: 'two hundred',
              100: 'one hundred',
              50: 'fifty',
              40: 'forty',
              30: 'thirty',
              20: 'twenty',
              10: this.ap.vert === 'FLARE' || this.ap.vert === 'ROLL' ? 'ten' : 'retard',
            }
          : { 500: 'five hundred' };
    if (f.v[1] < -0.8 && f.gear > 0.9)
      for (const h in calls) if (agl < +h && agl > (h as any) * 0.72 - 4) once('h' + h, () => S.say(calls[h], 'box'));
    if (agl > 700) for (const h in calls) if (agl > +h + 300) said.delete('h' + h);
    if (this.ap.appr && !T.small && T.maker !== 'airbus' && agl < 380 && agl > 310)
      once('near', () => S.say('approaching minimums', 'box'));
    if (this.ap.appr && !T.small && agl < 300) once('min', () => S.say('minimums', 'box'));
    if (f.agl > 20) {
      const near = this.airport?.d.ends.some((e) => {
          const b = Autopilot.beam(f, e);
          return b.along < e.len && b.dist < 26000 && Math.abs(b.side) < 1500 + Math.max(0, -b.along) * 0.16;
        }),
        homing = near && (f.gear > 0.9 || T.fixedGear || f.agl > 300);
      let hit = 99;
      const room = Math.min(jet ? 40 : 25, f.agl * 0.55);
      /* just off the runway and climbing is not terrain */ for (let t = 1; t <= 26; t += 1.5)
        if (f.p[1] + f.v[1] * t < this.terrain.ground(f.p[0] + f.v[0] * t, f.p[2] + f.v[2] * t) + room) {
          hit = t;
          break;
        }
      if (T.heli && f.gs < 22) hit = 99;
      if (!homing && hit < 11) {
        this.warn = 'PULL UP';
        S.alarm('whoop whoop, pull up');
      } else if (!homing && hit < 24) {
        this.warn = 'TERRAIN';
        S.alarm('terrain ahead');
      }
      if (!T.small && near && f.v[1] < -7.5 - f.agl * 0.02 && f.agl < 450) {
        this.warn = 'SINK RATE';
        S.alarm('sink rate');
      }
      if (jet && near && f.gear < 0.5 && c.throttle > 0.85 && f.v[1] < -2 && f.agl < 200) {
        this.warn = 'SINK RATE';
        S.alarm('sink rate');
      }
      if (f.ias < f.stallSpeed() * 1.05) {
        this.warn = 'STALL';
        S.alarm(jet ? 'stall, stall' : 'stall', 1500);
      }
      if (
        jet &&
        !c.gear &&
        f.v[1] < -0.5 &&
        c.throttle < 0.85 &&
        ((agl < 600 && c.flaps >= 3 && !T.mil) || (near && agl < 750 && f.ias < f.speeds().clean * 1.1))
      ) {
        this.warn = 'GEAR';
        S.alarm('too low, gear');
      } else if (
        jet &&
        !T.small &&
        near &&
        !this.drill.on &&
        f.gear > 0.9 &&
        c.flaps < T.flapName.length - 2 &&
        agl < 245 &&
        f.v[1] < -1.5
      ) {
        this.warn = 'FLAPS';
        S.alarm('too low, flaps');
      }
      // losing height again right after take-off
      if (this.topped >= 0 && !f.touch && jet && !T.small) {
        this.topped = Math.max(this.topped, agl);
        if (this.topped < 1300 && agl < this.topped * 0.9 - 20 && f.v[1] < -1) {
          this.warn ||= "DON'T SINK";
          S.alarm('dont sink');
        }
      }
      if (Math.abs(f.bank) > 45 * DEG && !T.small) S.alarm('bank angle');
    }
    if (T.heli && !f.onGround && f.nr < 0.95) {
      this.warn = 'LOW RPM';
    }
    const al = this.sys.tcas && jet ? this.traffic.alert : 0;
    if (al === 2) {
      this.hint(tr`TCAS：${this.traffic.threat === 'CLIMB' ? tr('爬升') : tr('下降')}避讓`, true, 700);
      S.alarm(this.traffic.threat === 'CLIMB' ? 'climb, climb' : 'descend, descend');
    } else {
      if (this.evading === 2) S.alarm('clear of conflict', 0);
      else if (al === 1) S.alarm('traffic, traffic', 12000);
    }
    this.evading = al;
  }
  /** Whoever is guiding now: a procedure for a fault goes before a lesson. */
  get teacher() {
    return this.drill.on ? this.drill : this.lesson ? this.tutor : null;
  }
  teach(dt: number) {
    this.tutor.run(dt);
  }
  finishLesson() {
    const l = this.lesson.l,
      d = save.get('lessons', []);
    if (!d.includes(l.id)) save.set('lessons', [...d, l.id]);
    this.ui.passed(l);
  }
  still = 0;
  /** Parked by hand at the end of a trip: at the stand it was sent to, or at any other with the brake set. The crew reports for itself. */
  settledIn() {
    const f = this.f,
      c = f.controls,
      d = this.airport?.d;
    if (
      !f.onGround ||
      !f.touch ||
      f.gs > 0.3 ||
      this.reported ||
      this.pilot.full ||
      this.lesson ||
      this.mission ||
      this.challenge ||
      this.drill.on ||
      !(this.job || this.plan) ||
      !d ||
      d.onRunway(f.p[0], f.p[2])
    )
      return false;
    const off = (s: Stand) => hyp(s.p[0] - f.p[0], s.p[1] - f.p[2]),
      near = f.type.noseTip + 6,
      down = f.type.heli ? c.throttle < 0.1 : c.throttle < 0.06;
    return (
      down && ((!!this.goalStand && off(this.goalStand) < near) || ((c.park || !!f.type.skids) && d.stands.some((s) => off(s) < near + 25)))
    );
  }
  arrived() {
    if (this.reported) return;
    this.reported = true;
    this.finish(false);
  }
  /** The report after landing, parking or crashing. */
  finish(crashed: boolean) {
    if (crashed) this.keeper.lost();
    const f = this.f,
      e = this.scoreEnd;
    if (e && f.touch) this.score = grade(f, e);
    const out: any = { crashed, score: this.score, challenge: this.challenge, job: this.job, pay: null };
    if (this.challenge && this.score) {
      const b = save.get('best', {});
      out.best = b[this.challenge.id] ?? 0;
      if (this.score.score > out.best) {
        b[this.challenge.id] = this.score.score;
        save.set('best', b);
      }
    }
    if (this.job && !crashed && this.score && this.airport?.d.icao === this.job.to && (!this.tour || this.tour.every((p) => p.seen))) {
      out.pay = settle(this.job, this);
      const cr = save.get('career', { credits: 0, done: 0 });
      cr.credits += out.pay.total;
      cr.done++;
      save.set('career', cr);
      this.job = null;
    }
    if (this.flightMinutes > 0.5)
      logbook.add({
        at: Date.now(),
        type: f.type.short,
        from: this.opt.cross?.from ?? this.opt.from,
        to: this.airport?.d.icao ?? '—',
        min: Math.round(this.flightMinutes),
        fpm: f.touch?.fpm ?? null,
        grade: crashed ? tr('墜毀') : (this.score?.letter ?? ''),
      });
    if (crashed) this.coach.tell('g.crash', { now: true, pri: 1 });
    else if (out.pay) this.coach.tell('j.paid', { pri: 1 });
    else if (this.score) this.coach.tell('report.' + this.score.letter, { pri: 1 });
    this.ui.report(out);
  }
  get inspecting() {
    return this.cams.view === 'walk' ? (this.walk ??= {}) && points(this.f.type) : null;
  }
}
const sim = new Sim();
sim.lists = { CHALLENGES, LESSONS, WEATHER, TYPES, PLACES };
sim.api = { I, quick, NM };
(window as any).booted = true;
sim
  .boot()
  .then(() => {
    (window as any).sim = sim;
  })
  .catch((e) => {
    console.error(e);
    document.getElementById('loadText').textContent = /WebGL|浮點/.test(e.message)
      ? tr('這個瀏覽器無法顯示 3D 畫面，請改用新版的 Chrome、Edge 或 Safari。')
      : tr`載入失敗，請重新整理頁面。（${e.message}）`;
  });
