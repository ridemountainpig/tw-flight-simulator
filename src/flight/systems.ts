// Electrics, fuel, bleed air, engines, lights, warnings and checklists. One set of switches; each cockpit labels them its own way.
import { KT, clamp } from '../core/core';
import type { Sim } from '../main';
import type { Flight } from './physics';
import { tr } from '../core/lang';
const move = (v: number, to: number, by: number) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

/** The switches of the aircraft and what they feed: electrics, fuel, bleed air, hydraulics, warnings and checklists. */
export class Systems {
  xfeed: any;
  hydX: any;
  horns: any;
  deice: any;
  shield: boolean;
  wipers: number;
  wxr: boolean;
  tcas: boolean;
  lights: any;
  master: any;
  std: boolean;
  baro: number;
  ndMode: string;
  range: number;
  mcdu: string;
  auto: boolean;
  irsOn: any;
  belts: boolean;
  smoke: any;
  wingIce: any;
  engIce: any;
  probe: any;
  packs: any;
  apuBleed: boolean;
  bleed: any;
  bat: boolean;
  ext: boolean;
  extAvail: boolean;
  gen: any;
  clutch: boolean;
  apuGen: any;
  pumps: any;
  hyd: any;
  fired: any;
  fail: Record<string, boolean>;
  /** Something struck the aircraft: seconds until the next thing gives way. */
  hurt: number;
  starting: any;
  minutes: any;
  avionics: any;
  mixture: number;
  hook: boolean;
  seat: any;
  epu: any;
  stab: any;
  fly: any;
  hawk: string[];
  mpd: string[];
  minimums: any;
  pwr: string;
  brakeTemp: any;
  cabinAlt: any;
  mfd: string[];
  sim: Sim;
  doors: any;
  doorsWant: any;
  oat: number;
  apu: any;
  apuStart: boolean;
  irs: any;
  mode: number;
  pressure: number;
  page: string;
  apuMaster: boolean;
  propBrake: any;
  newest: (string | number | string[])[];
  quiet: boolean;
  key: any;
  alerts: (string | number | string[])[][];
  magneto: number;
  constructor(sim: Sim) {
    this.sim = sim;
    this.reset(true);
  }
  get f() {
    return this.sim.f;
  }
  get n() {
    return this.f.n;
  }
  reset(ready: boolean) {
    const n = this.f?.n ?? 2,
      on = !!ready,
      T = this.f?.type ?? {},
      fresh = {
        bat: on,
        ext: false,
        extAvail: true,
        apuMaster: false,
        apuStart: false,
        apu: 0,
        apuBleed: false,
        apuGen: true,
        gen: Array(n).fill(on || (T as any).small || (T as any).maker === 'airbus'),
        master: Array(n).fill(on),
        starting: Array(n).fill(false),
        mode: 0,
        pumps: Array(n).fill(on),
        hyd: Array(3).fill(on),
        packs: [on, on],
        bleed: Array(n).fill(true),
        engIce: Array(n).fill(false),
        wingIce: false,
        probe: on,
        irs: on ? 1 : 0,
        irsOn: on,
        avionics: on,
        fly: Array(n).fill(on),
        stab: true,
        clutch: on,
        belts: on,
        smoke: on,
        wipers: 0,
        mixture: on ? 1 : 0,
        magneto: on ? 3 : 0,
        lights: {
          beacon: on,
          nav: on,
          strobe: false,
          landing: false,
          taxi: false,
          logo: on,
          wing: false,
          dome: 0,
          flood: 0.25,
          panel: 0.8,
          cabin: true,
        },
        seat: on,
        epu: false,
        hook: false,
        propBrake: !on && !!(T as any).turbo && !(T as any).light,
        atrPage: 'ENG',
        xfeed: false,
        hydX: false,
        horns: false,
        shield: true,
        pwr: 'TO',
        deice: false,
        mfd: ['HSD', 'ENG'],
        doorsWant: null,
        baro: 1013,
        std: false,
        minimums: 200,
        page: 'WHEEL',
        auto: true,
        range: 20,
        ndMode: 'ARC',
        terr: false,
        wxr: false,
        cstr: true,
        tcas: true,
        fd: true,
        minutes: 0,
        fail: {},
        hurt: 0,
        alerts: [],
        fired: Array(n).fill(false),
        apuFire: false,
        doors: ready !== ('flight' as any) && !on ? 1 : 0,
        chime: false,
        pressure: 0,
        cabinAlt: 0,
        brakeTemp: 40,
        oat: 22,
      };
    if (this.f) this.f.gearJam = this.f.gravity = false;
    // the generator buttons of an Airbus stay in when it is parked, so the engines take over the supply by themselves
    // the switches of a flight deck hold on to these lists, so a new flight refills them instead of making new ones
    for (const k in fresh) {
      const v = fresh[k],
        old = this[k];
      if (Array.isArray(v) && Array.isArray(old)) old.splice(0, old.length, ...v.map((q) => (q === undefined ? false : q)));
      else if (k === 'lights' && old) Object.assign(old, v);
      else this[k] = Array.isArray(v) ? v.map((q) => (q === undefined ? false : q)) : v;
    }
  }
  get dc() {
    return this.bat || this.ac;
  }
  get ac() {
    const T = this.f.type;
    return (
      (this.ext && this.extAvail && this.f.onGround) ||
      (this.apu > 0.95 && this.apuGen) ||
      this.f.engines.some((e, i) => this.gen[i] && !((this.fail as any).elec && (!(T.turbo || T.light) || !i)) && e.n2 > 0.55 && e.run) ||
      (T.prop && this.bat) ||
      (T.mil && this.epu) ||
      (T.heli && this.f.nr > 0.85 && this.gen.some(Boolean) && !(this.fail as any).elec)
    );
  }
  /** Right engine running with its propeller held: power and air at the stand, as this aircraft has no APU. */
  get hotel() {
    return this.f.type.turbo && this.propBrake && this.f.engines[1].run;
  }
  get air() {
    return (
      ((this.f.type.mil || this.f.type.turbo || this.f.type.light) && this.bat) ||
      (this.apu > 0.95 && this.apuBleed) ||
      this.f.engines.some((e) => e.run && e.n2 > 0.55)
    );
  }
  get displays() {
    return this.f.type.turbo || this.f.type.light
      ? this.dc
      : this.f.type.prop
        ? this.bat && this.avionics
        : this.f.type.mil || this.f.type.heli
          ? this.dc && this.avionics
          : this.ac;
  }
  get hydraulics() {
    return (
      this.f.type.prop ||
      (!(this.fail as any).hyd && (this.f.engines.some((e) => e.n2 > 0.4) || (this.ac && this.hyd[0]))) ||
      !this.f.onGround
    );
  }
  update(dt: number) {
    const f = this.f,
      T = f.type;
    this.minutes += dt / 60;
    f.powered = this.hydraulics;
    f.gearJam = !!this.fail.gear;
    if (f.onGround && !this.fail.gear) f.gravity = false;
    if (this.hurt > 0 && (this.hurt -= dt) <= 0) this.fail.hyd = true;
    if (T.mil && this.doorsWant !== null) {
      this.doors = move(this.doors, this.doorsWant, dt / 6);
      if (this.doors === this.doorsWant) this.doorsWant = null;
    }
    f.canopy = this.doors;
    if (T.heli) {
      f.goal = f.engines.some((e, i) => e.run && this.fly[i]) ? 1 : 0.68;
      this.doors = 0;
      this.packs.fill(false);
      this.master.forEach((m, i: number) => {
        if (!m) this.fly[i] = false;
      });
      f.stabAuto = this.stab;
      if (T.piston) {
        f.clutch = this.clutch;
        if (!f.engines[0].run) this.fly[0] = false;
      }
    }
    if (T.turbo) this.levers(f, dt);
    this.oat = f.temp - 273.15;
    if (T.light) this.irsOn = this.bat;
    if (this.apuMaster && this.apuStart && this.dc) this.apu = move(this.apu, 1, dt / 22);
    else this.apu = move(this.apu, 0, dt / 12);
    if (!this.apuMaster) this.apuStart = false;
    this.irs = move(this.irs, this.irsOn && this.dc ? 1 : 0, this.irsOn ? dt / 40 : dt);
    f.engines.forEach((e, i) => {
      if (T.prop) {
        const go = this.master[0] && this.magneto > 0 && this.mixture > 0.2 && f.fuel > 0 && !e.fail;
        if (e.run && !go) e.run = false;
        if (!e.run && this.starting[0] && this.bat) {
          e.start = move(e.start, 0.3, dt * 0.3);
          e.n1 = Math.max(e.n1, e.start * 0.55);
          if (e.start >= 0.3 && go) {
            e.run = true;
            this.starting[0] = false;
            e.start = 0;
          }
        } else e.start = 0;
        return;
      }
      const fuel = this.master[i] && (!T.piston || this.pumps[0]) && f.fuel > 0 && !e.fail && !this.fired[i];
      if (e.run) {
        if (!fuel) e.run = false;
        return;
      }
      const spin = f.tas > 75 || (this.starting[i] && this.air);
      if (this.starting[i] && !e.run) {
        e.start = move(e.start, spin ? 0.6 : 0, dt / (T.piston ? 6 : f.onGround ? 26 : 12));
        if (e.start > 0.22 && fuel) {
          e.n1 = Math.max(e.n1, e.start * T.idle * 1.5);
          e.egt += (620 - e.egt) * dt * 0.12;
          e.flow = T.burn * 0.05;
        }
        if (e.start >= 0.58 && fuel) {
          e.run = true;
          e.start = 0;
          this.starting[i] = false;
        }
      } else e.start = move(e.start, 0, dt / 20);
    });
    for (const [i, e] of f.engines.entries()) {
      if (this.fail['engine' + (i + 1)] && !e.fail) {
        e.fail = true;
        e.run = false;
      }
      e.fire = !!this.fail['fire' + (i + 1)] && !this.fired[i];
      if (this.fired[i] || ((T.mil || T.piston) && !this.master[i])) this.fail['fire' + (i + 1)] = false;
    }
    if (T.maker === 'boeing' && this.mode && !this.starting.some(Boolean) && f.engines.every((e) => e.run)) this.mode = 0; // the start switches spring back by themselves
    f.antiIce = this.wingIce || (T.prop ? this.probe : this.engIce.some(Boolean));
    if (f.braking > 0.1 && f.gs > 5) this.brakeTemp += f.braking * f.gs * dt * 0.09;
    else this.brakeTemp += (this.oat + 15 - this.brakeTemp) * dt * 0.002;
    const h = T.heli ? 0 : Math.max(0, f.altitude),
      packs = this.packs.some(Boolean) && this.air && !this.fail.press; // a hole lets out more than the packs bring in
    this.cabinAlt += clamp((packs ? Math.min(h * 0.19, 2438) : h) - this.cabinAlt, -8 * dt, (packs ? 3 : 25) * dt);
    this.cabinAlt = Math.min(this.cabinAlt, h); // relief valves let the outside air in
    this.pressure = clamp(((h - this.cabinAlt) / 12000) * 8.6, 0, 8.6);
    if (this.auto) this.page = this.pageFor();
    this.watch();
  }
  /** Turboprop: condition levers, propeller brake and the rating chosen for the engines. */
  levers(f: Flight, dt: number) {
    this.apu = 0;
    this.apuMaster = this.apuStart = false;
    if (this.propBrake && (!f.onGround || (!this.master[1] && !this.f.engines[1].run && !this.dc)))
      this.propBrake = f.onGround && this.propBrake;
    f.rating = this.pwr;
    if (f.type.light) {
      this.propBrake = false;
      f.engines.forEach((e, i) => {
        this.fly[i] = this.master[i] && e.run;
        e.held = false;
        e.feather = (!e.run || this.fired[i]) as any;
      });
      return;
    } // lever to low idle and the propeller unfeathers by itself; it feathers itself when the engine stops
    f.engines.forEach((e, i) => {
      if (!this.master[i]) this.fly[i] = false;
      const held = i === 1 && this.propBrake;
      e.held = held;
      e.feather = !(this.fly[i] && !held && !this.fired[i]) as any;
    });
  }
  pageFor() {
    const f = this.f;
    if (this.starting.some(Boolean)) return 'ENG';
    if (this.apuMaster && this.apu > 0.02 && this.apu < 0.99) return 'APU';
    if (!f.onGround) return f.gear > 0.02 && f.altitude < 4900 ? 'WHEEL' : f.altitude > 1500 ? 'CRUISE' : 'ENG';
    return f.engines.some((e) => e.run) ? 'WHEEL' : 'DOOR';
  }
  /** Every caution and warning now active: [level, text, what to do]. */
  watch() {
    const f = this.f,
      T = f.type,
      A = [];
    f.engines.forEach((e, i) => {
      if (e.fire)
        A.push([
          3,
          `ENG ${i + 1} FIRE`,
          [
            'THR LEVER ' + (i + 1) + ' ... IDLE',
            'ENG MASTER ' + (i + 1) + ' ... OFF',
            'ENG ' + (i + 1) + ' FIRE P/B ... PUSH',
            'AGENT ... DISCH',
          ],
        ]);
      else if (!e.run && !f.onGround)
        A.push([
          T.prop ? 3 : 2,
          `ENG ${i + 1} FAIL`,
          T.piston
            ? ['COLLECTIVE ... LOWER', 'AIRSPEED ... 70', 'LAND']
            : T.heli
              ? ['RPM R ... MAINTAIN 100', 'ENG PCL ' + (i + 1) + ' ... OFF', 'LAND ASAP']
              : ['ENG MODE SEL ... IGN', 'THR LEVER ' + (i + 1) + ' ... IDLE', 'LAND ASAP'],
        ]);
    });
    if (T.heli) {
      if (f.nr < 0.95 && !f.onGround) A.push([3, 'LOW ROTOR RPM', ['COLLECTIVE ... LOWER']]);
      if (f.torque > 1.06) A.push([2, 'TRQ LIMIT', ['COLLECTIVE ... REDUCE']]);
      if (f.vrs > 0.35) A.push([3, 'SETTLING WITH POWER', ['CYCLIC ... FORWARD']]);
      if (!this.stab && !f.onGround && !T.piston) A.push([2, 'STABILATOR', ['AUTO CONTROL ... RESET']]);
      if (!this.ac && this.bat && f.onGround === false) A.push([2, 'GEN 1 / GEN 2', []]);
    }
    if (!f.onGround && f.ias < f.stallSpeed() * 1.05) A.push([3, 'STALL', ['NOSE DOWN', 'THR LEVERS ... TOGA']]);
    const lim = Math.min(T.vmo, T.flapSpeed[Math.round(f.flap)] ?? 999);
    if (f.ias / KT > lim + 4) A.push([3, 'OVERSPEED', [`VMAX ... ${lim}`]]);
    if (
      !T.fixedGear &&
      !f.controls.gear &&
      f.agl < 230 &&
      f.v[1] < 0 &&
      (T.mil ? f.ias < 98 : f.controls.flaps >= (T.turbo ? 2 : T.light ? T.flapName.length - 1 : 3))
    )
      A.push([3, 'L/G GEAR NOT DOWN', []]);
    if (this.fail.gear && !T.fixedGear && f.controls.gear && f.gear < 0.95 && !f.onGround)
      A.push([3, 'L/G NOT DOWNLOCKED', f.gravity ? ['L/G GRVTY ... WAIT'] : ['L/G LEVER ... DOWN', 'L/G GRVTY EXTN ... DOWN']]);
    if ((this.fail as any).hyd) A.push([2, 'HYD G SYS LO PR', ['SPOILERS ... SLOW', 'MAX SPEED ... 320/.77']]);
    if ((this.fail as any).elec)
      A.push([
        2,
        this.f.type.turbo ? 'DC GEN 1' : 'ELEC GEN 1 FAULT',
        T.piston
          ? ['ALT ... OFF THEN ON', 'LAND WHEN PRACTICAL']
          : ['GEN 1 ... OFF THEN ON', this.f.type.turbo ? 'DC GEN 2 ... CHECK' : this.f.type.light ? 'GEN 2 ... CHECK' : 'APU ... START'],
      ]);
    if (this.cabinAlt > 3000) A.push([3, 'CAB PR EXCESS CAB ALT', ['OXY MASKS ... USE', 'DESCENT ... INITIATE']]);
    if (f.fuel < T.fuelMax * 0.04) A.push([2, 'FUEL LO LVL', ['LAND ASAP']]);
    if (f.ice > 0.15) A.push([2, T.prop ? 'ICING' : 'ANTI ICE NOT ON', ['ANTI ICE ... ON']]);
    if (this.brakeTemp > 300) A.push([2, 'BRAKES HOT', ['BRK FAN ... ON']]);
    if (f.onGround && !T.heli && f.controls.throttle > 0.7 && f.controls.park) A.push([3, 'CONFIG PARK BRK ON', []]);
    if (f.onGround && f.controls.throttle > 0.7 && !T.prop && T.flapName.length > 1 && f.controls.flaps === 0)
      A.push([3, 'CONFIG FLAPS NOT IN T.O. CONFIG', []]);
    if (f.scraped) A.push([1, 'TAIL STRIKE', []]);
    const key = A.map((a) => a[1]).join();
    if (key !== this.key) {
      const old = (this.key ?? '').split(',');
      this.newest = A.find((a) => !old.includes(a[1]));
      if (this.newest) this.quiet = false;
      this.key = key;
    }
    this.alerts = A;
  }
  memos() {
    const f = this.f,
      m = [];
    if (f.controls.park) m.push('PARK BRK');
    if (this.apu > 0.95) m.push(this.apuBleed ? 'APU BLEED' : 'APU AVAIL');
    if (this.engIce.some(Boolean)) m.push('ENG A.ICE');
    if (this.wingIce) m.push('WING A.ICE');
    if (this.lights.landing && f.type.maker === 'airbus') m.push('LDG LT');
    if (this.belts) m.push('SEAT BELTS');
    if (f.spoil > 0.1) m.push('SPEED BRK');
    if (f.controls.armed) m.push('GND SPLRS ARMED');
    if (f.controls.auto) m.push('AUTO BRK ' + ['', 'LO', 'MED', 'MAX'][f.controls.auto]);
    if (this.ext && f.onGround) m.push('EXT PWR');
    if (this.irs < 1 && this.irsOn) m.push(`IR ALIGN ${Math.ceil((1 - this.irs) * 7)} MN`);
    return m;
  }
  /** Brings what is still starting on the ground up to speed at once, for a lesson step that is skipped: the next steps need its power and air. */
  settle() {
    const f = this.f,
      T = f.type;
    if (!f.onGround) return;
    if (this.apuMaster && this.apuStart && this.dc) this.apu = 1;
    f.engines.forEach((e, i) => {
      const fuel = this.master[i] && f.fuel > 0 && !e.fail && !this.fired[i];
      if (e.run || !this.starting[i] || !fuel || !(T.prop ? this.bat && this.mixture > 0.2 : this.air)) return;
      Object.assign(e, { run: true, start: 0 });
      e.n1 = Math.max(e.n1, T.idle);
      e.n2 = Math.max(e.n2, 0.6);
      this.starting[i] = false;
    });
  }
  startEngine(i: number) {
    this.starting[i] = true;
    if (this.f.type.prop) this.magneto = 3;
  }
  /** Fuel lever, as on every flight deck: with the start selector on it lights the engine, off cuts it. */
  toggleMaster(i: number) {
    if (this.sim.drill?.on && !this.f.onGround && this.starting[i] && this.master[i] && !this.fail['fire' + (i + 1)])
      return this.sim.note(tr('正在啟動，等轉速上來'), false, 1800);
    this.master[i] = !this.master[i];
    if (
      this.master[i] &&
      !this.f.engines[i].run &&
      ((this.mode === 1 && !this.f.type.turbo && !this.f.type.light) ||
        (this.f.type.maker === 'boeing' && this.starting[i]) ||
        ((this.f.type.mil || this.f.type.heli || this.f.type.turbo || this.f.type.light) && (!this.f.onGround || this.starting[i])))
    )
      this.starting[i] = true;
    if (!this.master[i]) this.starting[i] = false;
  }

  checklists() {
    const s = this,
      f = this.f,
      T = f.type,
      c = f.controls,
      sim = this.sim,
      L = this.lights,
      set =
        (o, k: string, v = true) =>
        () =>
          (o[k] = v),
      I = (t: string, v: string, done, run?, id?) => ({ t, v, done, run, id: typeof id === 'function' ? id() : id }),
      all = (a) => a.every(Boolean),
      nth = (a, id: string, name: string) => () => {
        const k = a.findIndex((v: number) => !v);
        return k > 0 ? `each:${name}:${id === 'gen' && (T.id === 'B787' || T.id === 'B777') ? k * 2 : k}` : id;
      },
      out = [],
      fly = () => !f.onGround;
    if (T.prop)
      return [
        [
          tr('駕駛艙準備'),
          [
            I(tr('停機煞車'), 'SET', () => c.park, set(c, 'park'), 'park'),
            I(
              tr('主電源 MASTER'),
              'ON',
              () => s.bat,
              () => {
                s.bat = true;
                s.gen[0] = true;
              },
              'bat',
            ),
            I(
              tr('燃油選擇 FUEL'),
              'BOTH',
              () => s.master[0],
              () => (s.master[0] = true),
              'fuel',
            ),
          ],
        ],
        [
          tr('啟動發動機'),
          [
            I(tr('混合比 MIXTURE'), 'RICH', () => s.mixture > 0.9, set(s, 'mixture', 1 as any), 'mixture'),
            I(tr('油門'), 'OPEN 1/4 INCH', () => c.throttle < 0.2, set(c, 'throttle', 0.05 as any), 'throttle'),
            I(tr('信標燈 BEACON'), 'ON', () => L.beacon, set(L, 'beacon'), 'beacon'),
            I(
              tr('點火鑰匙'),
              'START',
              () => f.engines[0].run,
              () => s.startEngine(0),
              'start',
            ),
            I(tr('航電開關 AVIONICS'), 'ON', () => s.avionics, set(s, 'avionics'), 'avionics'),
            I(tr('導航燈 NAV'), 'ON', () => L.nav, set(L, 'nav'), 'nav'),
          ],
        ],
        [
          tr('滑行前'),
          [
            I(tr('襟翼'), '10°', () => c.flaps === 1, set(c, 'flaps', 1 as any), 'flaps'),
            I(tr('滑行燈 TAXI'), 'ON', () => L.taxi, set(L, 'taxi'), 'taxi'),
            I(tr('配平'), 'T/O', () => Math.abs(c.trim) < 0.1, set(c, 'trim', 0 as any), 'trim'),
          ],
        ],
        [
          tr('起飛前'),
          [
            I(tr('落地燈'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
            I(tr('頻閃燈'), 'ON', () => L.strobe, set(L, 'strobe'), 'strobe'),
            I(tr('皮托管加溫'), 'ON', () => s.probe, set(s, 'probe'), 'pitot'),
          ],
        ],
        [
          tr('起飛後'),
          [
            I(tr('襟翼'), 'UP', () => c.flaps === 0, set(c, 'flaps', 0 as any), 'flaps'),
            I(tr('落地燈'), 'OFF', () => !L.landing, set(L, 'landing', false), 'landing'),
          ],
        ],
        [
          tr('落地前'),
          [
            I(tr('混合比'), 'RICH', () => s.mixture > 0.9, set(s, 'mixture', 1 as any), 'mixture'),
            I(tr('落地燈'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
            I(tr('襟翼'), 'FULL', () => c.flaps === 3, set(c, 'flaps', 3 as any), 'flaps'),
          ],
        ],
        [
          tr('關車'),
          [
            I(tr('停機煞車'), 'SET', () => c.park, set(c, 'park'), 'park'),
            I(tr('航電開關'), 'OFF', () => !s.avionics, set(s, 'avionics', false), 'avionics'),
            I(tr('混合比'), 'CUT OFF', () => s.mixture < 0.1, set(s, 'mixture', 0 as any), 'mixture'),
            I(tr('主電源'), 'OFF', () => !s.bat, set(s, 'bat', false), 'bat'),
          ],
        ],
      ].map(([name, items]) => ({ name, items }));
    if (T.piston)
      return [
        [
          tr('駕駛艙準備'),
          [
            I(tr('主電瓶 MASTER BATTERY'), 'ON', () => s.bat, set(s, 'bat'), 'bat'),
            I(
              tr('燃油閥 FUEL VALVE'),
              'ON',
              () => all(s.pumps),
              () => s.pumps.fill(true),
              'pumps',
            ),
            I(
              tr('混合比 MIXTURE'),
              'FULL RICH',
              () => s.master[0],
              () => (s.master[0] = true),
              'master0',
            ),
            I(tr('旋翼煞車 ROTOR BRAKE'), 'DISENGAGED', () => !c.park, set(c, 'park', false), 'park'),
          ],
        ],
        [
          tr('啟動前'),
          [
            I(tr('離合器 CLUTCH'), 'DISENGAGED', () => !s.clutch || f.engines[0].run, set(s, 'clutch', false), 'clutch'),
            I(tr('集體桿 COLLECTIVE'), 'FULL DOWN', () => c.throttle < 0.06 || fly(), set(c, 'throttle', 0 as any), 'throttle'),
            I(
              tr('頻閃燈 STROBE'),
              'ON',
              () => L.beacon,
              () => (L.beacon = L.strobe = true),
              'beacon',
            ),
          ],
        ],
        [
          tr('啟動發動機'),
          [
            I(
              tr('點火鑰匙 IGNITION'),
              'START',
              () => f.engines[0].run,
              () => s.startEngine(0),
              'start0',
            ),
            I(
              tr('離合器 CLUTCH'),
              'ENGAGED',
              () => s.clutch,
              () => {
                if (f.engines[0].run) s.clutch = true;
              },
              'clutch',
            ),
            I(
              tr('發電機 ALT'),
              'ON',
              () => s.gen[0],
              () => (s.gen[0] = true),
              'gen',
            ),
          ],
        ],
        [
          tr('啟動後'),
          [
            I(tr('航電 AVIONICS'), 'ON', () => s.avionics, set(s, 'avionics'), 'avionics'),
            I(
              tr('調速器 GOVERNOR 與油門'),
              tr('ON，102%'),
              () => s.fly[0],
              () => {
                if (f.engines[0].run) s.fly[0] = true;
              },
              'gov',
            ),
            I(
              tr('旋翼轉速 ROTOR RPM'),
              '102%',
              () => f.nr > 0.97,
              () => {},
              'nr',
            ),
          ],
        ],
        [
          tr('起飛前'),
          [
            I(tr('落地燈 LNDG LT'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
            I(tr('航行燈 NAV LTS'), 'ON', () => L.nav, set(L, 'nav'), 'nav'),
            I(tr('空速管加溫 PITOT HEAT'), 'ON', () => s.probe, set(s, 'probe'), 'pitot'),
            I(
              tr('旋翼轉速 ROTOR RPM'),
              '102%',
              () => f.nr > 0.97,
              () => {},
              'nr',
            ),
          ],
        ],
        [tr('起飛後'), [I(tr('落地燈'), 'OFF', () => !L.landing, set(L, 'landing', false), 'landing')]],
        [tr('進場'), [I(tr('高度表撥定 BARO'), 'QNH', () => !s.std, set(s, 'std', false), 'baro')]],
        [
          tr('落地前'),
          [
            I(tr('落地燈'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
            I(
              tr('旋翼轉速 ROTOR RPM'),
              '102%',
              () => f.nr > 0.95,
              () => {},
              'nr',
            ),
          ],
        ],
        [tr('落地後'), [I(tr('空速管加溫'), 'OFF', () => !s.probe, set(s, 'probe', false), 'pitot')]],
        [
          tr('停機'),
          [
            I(tr('集體桿 COLLECTIVE'), 'FULL DOWN', () => c.throttle < 0.06, set(c, 'throttle', 0 as any), 'throttle'),
            I(
              tr('調速器 GOVERNOR'),
              tr('OFF，慢車'),
              () => !s.fly[0],
              () => (s.fly[0] = false),
              'gov',
            ),
            I(tr('航電 AVIONICS'), 'OFF', () => !s.avionics, set(s, 'avionics', false), 'avionics'),
            I(tr('離合器 CLUTCH'), 'DISENGAGED', () => !s.clutch, set(s, 'clutch', false), 'clutch'),
            I(
              tr('混合比 MIXTURE'),
              'FULL LEAN',
              () => !f.engines[0].run,
              () => (s.master[0] = false),
              'master0',
            ),
            I(tr('旋翼煞車 ROTOR BRAKE'), 'APPLY', () => c.park, set(c, 'park'), 'park'),
            I(
              tr('頻閃燈 STROBE'),
              'OFF',
              () => !L.beacon,
              () => (L.beacon = L.strobe = false),
              'beacon',
            ),
            I(tr('主電瓶'), 'OFF', () => !s.bat, set(s, 'bat', false), 'bat'),
          ],
        ],
      ].map(([name, items]) => ({ name, items }));
    if (T.heli)
      return [
        [
          tr('駕駛艙準備'),
          [
            I(tr('停機煞車'), 'SET', () => c.park, set(c, 'park'), 'park'),
            I(tr('電瓶 BATT'), 'ON', () => s.bat, set(s, 'bat'), 'bat'),
            I(tr('多功能螢幕 MFD'), 'ON', () => s.avionics, set(s, 'avionics'), 'avionics'),
            I(tr('慣性導航 EGI'), 'ON', () => s.irsOn, set(s, 'irsOn'), 'irs'),
            I(tr('航行燈 POSITION'), 'STEADY', () => L.nav, set(L, 'nav'), 'nav'),
          ],
        ],
        [
          tr('啟動前'),
          [
            I(
              'APU CONTROL',
              'ON',
              () => s.apu > 0.95 || f.engines.some((e) => e.run),
              () => {
                s.apuMaster = s.apuStart = s.apuBleed = true;
              },
              'apuStart',
            ),
            I(tr('APU 發電機'), 'ON', () => s.apuGen, set(s, 'apuGen'), 'apuGen'),
            I(
              tr('燃油增壓泵 FUEL BOOST'),
              'ON',
              () => all(s.pumps),
              () => s.pumps.fill(true),
              'pumps',
            ),
            I(tr('防撞燈 ANTI-COLLISION'), 'ON', () => L.beacon, set(L, 'beacon'), 'beacon'),
          ],
        ],
        [
          tr('啟動發動機'),
          [
            ...f.engines.flatMap((e, i) => [
              I(
                tr`${i + 1} 號起動鈕 START`,
                'PRESS',
                () => s.starting[i] || e.run,
                () => {
                  s.apuBleed = true;
                  s.startEngine(i);
                },
                'start' + i,
              ),
              I(
                tr`${i + 1} 號動力桿 PCL`,
                'IDLE',
                () => e.run,
                () => {
                  s.master[i] = true;
                  if (!e.run) s.starting[i] = true;
                },
                'master' + i,
              ),
            ]),
            I(
              tr('兩支動力桿 PCL'),
              'FLY',
              () => all(s.fly),
              () =>
                s.fly.forEach((v: number, i: number) => {
                  if (s.master[i]) s.fly[i] = true;
                }),
              () =>
                'master' +
                Math.max(
                  0,
                  s.fly.findIndex((v: number) => !v),
                ),
            ),
            I(
              tr('發電機 GEN 1、2'),
              'ON',
              () => all(s.gen),
              () => s.gen.fill(true),
              nth(s.gen, 'gen', '發電機'),
            ),
          ],
        ],
        [
          tr('啟動後'),
          [
            I(
              tr('主旋翼轉速 RPM R'),
              '100%',
              () => f.nr > 0.97,
              () => {},
              'nr',
            ),
            I(
              'APU CONTROL',
              'OFF',
              () => !s.apuMaster,
              () => {
                s.apuMaster = s.apuStart = s.apuBleed = false;
              },
              'apuStart',
            ),
            I(T.twin ? tr('迴旋桿配平 CYCLIC TRIM') : tr('平尾 STABILATOR'), 'AUTO', () => s.stab, set(s, 'stab'), 'stab'),
            I(tr('空速管加溫 PITOT HEAT'), 'ON', () => s.probe, set(s, 'probe'), 'pitot'),
          ],
        ],
        [
          tr('滑行'),
          [
            I(tr('探照燈 SEARCH LT'), 'ON', () => L.taxi || L.landing || fly(), set(L, 'taxi'), 'taxi'),
            I(tr('停機煞車'), 'OFF', () => !c.park, set(c, 'park', false), 'park'),
          ],
        ],
        [
          tr('起飛前'),
          [
            I(tr('落地燈 LANDING LT'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
            I(tr('頻閃燈 STROBE'), 'ON', () => L.strobe, set(L, 'strobe'), 'strobe'),
            I(
              tr('主旋翼轉速 RPM R'),
              '100%',
              () => f.nr > 0.97,
              () => {},
              'nr',
            ),
          ],
        ],
        [tr('起飛後'), [I(tr('落地燈'), 'OFF', () => !L.landing, set(L, 'landing', false), 'landing')]],
        [
          tr('進場'),
          [
            I(tr('高度表撥定 BARO'), 'QNH', () => !s.std, set(s, 'std', false), 'baro'),
            I(T.twin ? tr('迴旋桿配平 CYCLIC TRIM') : tr('平尾 STABILATOR'), 'AUTO', () => s.stab, set(s, 'stab'), 'stab'),
          ],
        ],
        [
          tr('落地前'),
          [I(tr('落地燈'), 'ON', () => L.landing, set(L, 'landing'), 'landing'), I(tr('停機煞車'), 'AS REQUIRED', () => true)],
        ],
        [
          tr('落地後'),
          [
            I(tr('頻閃燈'), 'OFF', () => !L.strobe, set(L, 'strobe', false), 'strobe'),
            I(tr('空速管加溫'), 'OFF', () => !s.probe, set(s, 'probe', false), 'pitot'),
          ],
        ],
        [
          tr('停機'),
          [
            I(tr('停機煞車'), 'SET', () => c.park, set(c, 'park'), 'park'),
            I(tr('集體桿 COLLECTIVE'), 'DOWN', () => c.throttle < 0.06, set(c, 'throttle', 0 as any), 'throttle'),
            I(
              tr('兩支動力桿 PCL'),
              'OFF',
              () => f.engines.every((e) => !e.run),
              () => s.master.fill(false),
              () => 'master' + Math.max(0, s.master.findIndex(Boolean)),
            ),
            I(tr('防撞燈'), 'OFF', () => !L.beacon, set(L, 'beacon', false), 'beacon'),
            I(tr('多功能螢幕'), 'OFF', () => !s.avionics, set(s, 'avionics', false), 'avionics'),
            I(tr('電瓶'), 'OFF', () => !s.bat, set(s, 'bat', false), 'bat'),
          ],
        ],
      ].map(([name, items]) => ({ name, items }));
    if (T.turbo && !T.light)
      return [
        [
          tr('駕駛艙準備'),
          [
            I(tr('停機煞車 PARKING BRAKE'), 'SET', () => c.park, set(c, 'park'), 'park'),
            I(tr('電瓶 BATTERY'), 'ON', () => s.bat, set(s, 'bat'), 'bat'),
            I(
              tr('航行燈 NAV'),
              'ON',
              () => L.nav,
              () => (L.nav = L.logo = true),
              'nav',
            ),
            I(
              tr('燃油泵 FUEL PUMPS'),
              'ON',
              () => all(s.pumps),
              () => s.pumps.fill(true),
              nth(s.pumps, 'pumps', '燃油泵'),
            ),
            I(
              tr('飛行計畫'),
              'ENTERED',
              () => !!sim.plan?.active,
              () => sim.planDefault?.(),
              'fms',
            ),
            I(tr('安全帶指示燈'), 'ON', () => s.belts, set(s, 'belts'), 'belts'),
          ],
        ],
        [
          tr('啟動 2 號發動機'),
          [
            I(tr('防撞燈 BEACON'), 'ON', () => L.beacon, set(L, 'beacon'), 'beacon'),
            I(
              tr('ENG START 選擇鈕'),
              'START A&B',
              () => s.mode === 1 || f.engines.every((e) => e.run),
              () => (s.mode = 1),
              'mode',
            ),
            I(
              'START 2',
              'PRESS',
              () => s.starting[1] || f.engines[1].run,
              () => s.startEngine(1),
              'start1',
            ),
            I(
              tr('2 號條件桿 CL 2'),
              'FTR',
              () => f.engines[1].run,
              () => {
                s.master[1] = true;
                if (!f.engines[1].run) s.starting[1] = true;
              },
              'master1',
            ),
            I(
              tr('艙門'),
              'CLOSED',
              () => s.doors < 0.05,
              () => sim.closeDoors?.(),
              'doors',
            ),
            I(tr('螺旋槳煞車 PROP BRK'), 'OFF', () => !s.propBrake, set(s, 'propBrake', false), 'propBrake'),
            I(
              tr('2 號條件桿 CL 2'),
              'AUTO',
              () => s.fly[1],
              () => {
                if (f.engines[1].run) s.fly[1] = true;
              },
              'master1',
            ),
          ],
        ],
        [
          tr('啟動 1 號發動機'),
          [
            I(
              'START 1',
              'PRESS',
              () => s.starting[0] || f.engines[0].run,
              () => {
                s.mode = 1;
                s.startEngine(0);
              },
              'start0',
            ),
            I(
              tr('1 號條件桿 CL 1'),
              'FTR',
              () => f.engines[0].run,
              () => {
                s.master[0] = true;
                if (!f.engines[0].run) s.starting[0] = true;
              },
              'master0',
            ),
            I(
              tr('1 號條件桿 CL 1'),
              'AUTO',
              () => s.fly[0],
              () => {
                if (f.engines[0].run) s.fly[0] = true;
              },
              'master0',
            ),
            I(
              tr('ENG START 選擇鈕'),
              'OFF',
              () => s.mode === 0 && f.engines.every((e) => e.run),
              () => {
                if (f.engines.every((e) => e.run)) s.mode = 0;
              },
              'mode',
            ),
            I(
              tr('發電機 DC GEN'),
              'ON',
              () => all(s.gen),
              () => s.gen.fill(true),
              nth(s.gen, 'gen', '發電機'),
            ),
            I(tr('外部電源'), 'OFF', () => !s.ext, set(s, 'ext', false), 'ext'),
          ],
        ],
        [
          tr('滑行前'),
          [
            I(
              tr('空調 PACKS'),
              'ON',
              () => all(s.packs),
              () => s.packs.fill(true),
              nth(s.packs, 'packs', '空調'),
            ),
            I(tr('探頭加溫 PROBES HTG'), 'ON', () => s.probe, set(s, 'probe'), 'pitot'),
            I(tr('襟翼'), '15', () => c.flaps === 1 || fly(), set(c, 'flaps', 1 as any), 'flaps'),
            I('PWR MGT', 'TO', () => s.pwr === 'TO' || fly(), set(s, 'pwr', 'TO' as any), 'pwr'),
            I(tr('配平'), 'T/O', () => Math.abs(c.trim) < 0.1 || fly(), set(c, 'trim', 0 as any), 'trim'),
          ],
        ],
        [
          tr('滑行'),
          [
            I(tr('滑行燈 TAXI & T.O.'), 'ON', () => L.taxi || fly(), set(L, 'taxi'), 'taxi'),
            I(tr('停機煞車'), 'OFF', () => !c.park, set(c, 'park', false), 'park'),
          ],
        ],
        [
          tr('起飛前'),
          [
            I(tr('落地燈 LAND'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
            I(tr('頻閃燈 STROBE'), 'ON', () => L.strobe, set(L, 'strobe'), 'strobe'),
            I(
              tr('條件桿 CL 1、2'),
              'AUTO',
              () => all(s.fly),
              () =>
                s.fly.forEach((v: number, i: number) => {
                  if (f.engines[i].run) s.fly[i] = true;
                }),
              () =>
                'master' +
                Math.max(
                  0,
                  s.fly.findIndex((v: number) => !v),
                ),
            ),
            I(
              tr('飛航指引 FD'),
              'ON',
              () => sim.ap.fd,
              () => (sim.ap.fd = true),
              'fd',
            ),
          ],
        ],
        [
          tr('起飛後'),
          [
            I(
              tr('起落架'),
              'UP',
              () => f.gear < 0.05,
              () => {
                if (fly()) c.gear = false;
              },
              'gear',
            ),
            I(
              tr('襟翼'),
              '0',
              () => c.flaps === 0,
              () => {
                if (f.ias > f.stallSpeed(0) * 1.2) c.flaps = 0;
              },
              'flaps',
            ),
            I('PWR MGT', 'CLB', () => s.pwr === 'CLB' || s.pwr === 'CRZ', set(s, 'pwr', 'CLB' as any), 'pwr'),
          ],
        ],
        [tr('巡航'), [I('PWR MGT', 'CRZ', () => s.pwr === 'CRZ', set(s, 'pwr', 'CRZ' as any), 'pwr')]],
        [
          tr('進場'),
          [
            I(tr('高度表撥定 BARO'), 'QNH', () => !s.std, set(s, 'std', false), 'baro'),
            I(tr('安全帶指示燈'), 'ON', () => s.belts, set(s, 'belts'), 'belts'),
          ],
        ],
        [
          tr('落地前'),
          [
            I('PWR MGT', 'TO', () => s.pwr === 'TO', set(s, 'pwr', 'TO' as any), 'pwr'),
            I(tr('起落架'), 'DOWN', () => f.gear > 0.95, set(c, 'gear', true), 'gear'),
            I(tr('襟翼'), '30', () => c.flaps === 2, set(c, 'flaps', 2 as any), 'flaps'),
            I(tr('落地燈'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
          ],
        ],
        [
          tr('落地後'),
          [
            I(tr('襟翼'), '0', () => c.flaps === 0 && f.onGround, set(c, 'flaps', 0 as any), 'flaps'),
            I(tr('頻閃燈'), 'OFF', () => !L.strobe, set(L, 'strobe', false), 'strobe'),
            I(tr('落地燈'), 'OFF', () => !L.landing, set(L, 'landing', false), 'landing'),
            I(tr('探頭加溫'), 'OFF', () => !s.probe, set(s, 'probe', false), 'pitot'),
          ],
        ],
        [
          tr('停機'),
          [
            I(tr('停機煞車'), 'SET', () => c.park, set(c, 'park'), 'park'),
            I(
              tr('1 號條件桿 CL 1'),
              tr('FTR 再 FUEL SO'),
              () => !f.engines[0].run,
              () => (s.master[0] = false),
              'master0',
            ),
            I(
              tr('2 號條件桿 CL 2'),
              'FTR',
              () => !s.fly[1],
              () => (s.fly[1] = false),
              'master1',
            ),
            I(tr('螺旋槳煞車 PROP BRK'), 'ON', () => s.propBrake || !f.engines[1].run, set(s, 'propBrake'), 'propBrake'),
            I(tr('防撞燈'), 'OFF', () => !L.beacon, set(L, 'beacon', false), 'beacon'),
            I(tr('安全帶指示燈'), 'OFF', () => !s.belts, set(s, 'belts', false), 'belts'),
          ],
        ],
      ].map(([name, items]) => ({ name, items }));
    if (T.mil)
      return [
        [
          tr('駕駛艙準備'),
          [
            I(tr('停機煞車'), 'PARK', () => c.park, set(c, 'park'), 'park'),
            I(
              tr('主電源 MAIN PWR'),
              'ON',
              () => s.bat,
              () => {
                s.bat = true;
                s.gen[0] = true;
              },
              'bat',
            ),
            I(tr('航電 MMC'), 'ON', () => s.avionics, set(s, 'avionics'), 'avionics'),
            I(tr('慣性導航 INS'), 'NAV', () => s.irsOn, set(s, 'irsOn'), 'irs'),
            I(tr('航行燈 POSITION'), 'STEADY', () => L.nav, set(L, 'nav'), 'nav'),
          ],
        ],
        [
          tr('啟動前'),
          [
            I(
              tr('發動機供油 ENGINE FEED'),
              'NORM',
              () => s.pumps[0],
              () => s.pumps.fill(true),
              'pumps',
            ),
            I(tr('防撞燈 ANTI-COLLISION'), 'ON', () => L.beacon, set(L, 'beacon'), 'beacon'),
            I(
              tr('座艙罩 CANOPY'),
              'CLOSE',
              () => s.doors < 0.02,
              () => (s.doorsWant = 0),
              'doors',
            ),
          ],
        ],
        [
          tr('啟動發動機'),
          f.engines.flatMap((e, i) => {
            const n = f.n > 1 ? tr`${i + 1} 號` : '';
            return [
              I(
                n + (T.id === 'M2000' ? tr('起動機 STARTER') : tr('JFS 起動機')),
                'START',
                () => s.starting[i] || e.run,
                () => s.startEngine(i),
                i ? 'start' + i : 'jfs',
              ),
              I(
                n + tr('油門 THROTTLE'),
                tr('IDLE（轉速 20% 後）'),
                () => e.run,
                () => {
                  s.master[i] = true;
                  if (!e.run) s.starting[i] = true;
                },
                'master' + i,
              ),
            ];
          }),
        ],
        [
          tr('啟動後'),
          [
            I(
              tr('空調 AIR SOURCE'),
              'NORM',
              () => s.packs[0],
              () => s.packs.fill(true),
              'packs',
            ),
            I(tr('空速管加溫 PROBE HEAT'), 'ON', () => s.probe, set(s, 'probe'), 'pitot'),
            I(tr('俯仰配平'), 'CENTER', () => Math.abs(c.trim) < 0.1 || fly(), set(c, 'trim', 0 as any), 'trim'),
          ],
        ],
        [
          tr('滑行'),
          [
            I(tr('滑行燈 TAXI'), 'ON', () => L.taxi || L.landing || fly(), set(L, 'taxi'), 'landing'),
            I(tr('停機煞車'), 'OFF', () => !c.park, set(c, 'park', false), 'park'),
          ],
        ],
        [
          tr('起飛前'),
          [
            I(tr('落地燈 LANDING'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
            I(tr('頻閃燈 STROBE'), 'ON', () => L.strobe, set(L, 'strobe'), 'strobe'),
            I(tr('座椅保險 SEAT'), 'ARMED', () => s.seat, set(s, 'seat'), 'seat'),
          ],
        ],
        [
          tr('起飛後'),
          [
            I(
              tr('起落架'),
              'UP',
              () => f.gear < 0.05,
              () => {
                if (fly()) c.gear = false;
              },
              'gear',
            ),
            I(tr('落地燈'), 'OFF', () => !L.landing, set(L, 'landing', false), 'landing'),
          ],
        ],
        [
          tr('進場'),
          [I(tr('高度表撥定 BARO'), 'QNH', () => !s.std, set(s, 'std', false), 'baro'), I(tr('減速板'), 'AS REQUIRED', () => true)],
        ],
        [
          tr('落地前'),
          [
            I(tr('起落架'), 'DOWN', () => f.gear > 0.95, set(c, 'gear', true), 'gear'),
            I(tr('落地燈'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
          ],
        ],
        [
          tr('落地後'),
          [
            I(tr('座椅保險 SEAT'), 'SAFE', () => !s.seat, set(s, 'seat', false), 'seat'),
            I(tr('空速管加溫'), 'OFF', () => !s.probe, set(s, 'probe', false), 'pitot'),
            I(tr('頻閃燈'), 'OFF', () => !L.strobe, set(L, 'strobe', false), 'strobe'),
          ],
        ],
        [
          tr('停機'),
          [
            I(tr('停機煞車'), 'PARK', () => c.park, set(c, 'park'), 'park'),
            ...f.engines.map((e, i) =>
              I(
                (f.n > 1 ? tr`${i + 1} 號` : '') + tr('油門'),
                'OFF',
                () => !e.run,
                () => (s.master[i] = false),
                'master' + i,
              ),
            ),
            I(tr('防撞燈'), 'OFF', () => !L.beacon, set(L, 'beacon', false), 'beacon'),
            I(tr('航電 MMC'), 'OFF', () => !s.avionics, set(s, 'avionics', false), 'avionics'),
            I(tr('主電源'), 'OFF', () => !s.bat, set(s, 'bat', false), 'bat'),
          ],
        ],
      ].map(([name, items]) => ({ name, items }));
    const A = T.maker === 'airbus',
      eng = f.engines.map((e, i) => i),
      order = eng.length === 4 ? [1, 2, 0, 3] : A ? [0, 1] : [1, 0];
    out.push([
      tr('駕駛艙準備'),
      [
        I(tr('停機煞車'), 'ON', () => c.park, set(c, 'park'), 'park'),
        I(tr('電瓶 BATTERY'), 'ON', () => s.bat, set(s, 'bat'), 'bat'),
        I(tr('外部電源 EXT PWR'), 'ON', () => s.ext || s.apu > 0.95 || f.engines.some((e) => e.run), set(s, 'ext'), 'ext'),
        I(A ? 'ADIRS' : 'IRS', 'NAV', () => s.irsOn, set(s, 'irsOn'), 'irs'),
        I(
          tr('導航燈 NAV & LOGO'),
          'ON',
          () => L.nav,
          () => (L.nav = L.logo = true),
          'nav',
        ),
        I(
          tr('飛行計畫'),
          'ENTERED',
          () => !!sim.plan?.active,
          () => sim.planDefault?.(),
          'fms',
        ),
        I(tr('安全帶指示燈'), 'ON', () => s.belts, set(s, 'belts'), 'belts'),
      ],
    ]);
    out.push([
      tr('啟動前'),
      [
        I('APU MASTER', 'ON', () => s.apuMaster || f.engines.some((e) => e.run), set(s, 'apuMaster'), 'apuMaster'),
        I(
          'APU START',
          'ON',
          () => s.apu > 0.95 || f.engines.some((e) => e.run),
          () => {
            s.apuMaster = true;
            s.apuStart = true;
          },
          'apuStart',
        ),
        I('APU BLEED', 'ON', () => s.apuBleed || f.engines.some((e) => e.run), set(s, 'apuBleed'), 'apuBleed'),
        I(
          tr('外部電源'),
          'OFF',
          () => !s.ext,
          () => {
            if (s.apu > 0.95 || f.engines.some((e) => e.run)) s.ext = false;
          },
          'ext',
        ),
        I(
          tr('燃油泵 FUEL PUMPS'),
          'ON',
          () => all(s.pumps),
          () => s.pumps.fill(true),
          'pumps',
        ),
        I(tr('信標燈 BEACON'), 'ON', () => L.beacon, set(L, 'beacon'), 'beacon'),
        I(
          tr('艙門'),
          'CLOSED',
          () => s.doors < 0.05,
          () => sim.closeDoors?.(),
          'doors',
        ),
      ],
    ]);
    out.push([
      tr('啟動發動機'),
      [
        I(
          A ? 'ENG MODE SEL' : 'ENG START',
          A ? 'IGN/START' : 'GND',
          () => s.mode === 1 || f.engines.every((e) => e.run),
          () => (s.mode = 1),
          'mode',
        ),
        ...order.map((i) =>
          I(
            A ? `ENG MASTER ${i + 1}` : `FUEL CONTROL ${i + 1}`,
            A ? 'ON' : 'RUN',
            () => f.engines[i].run,
            () => {
              if (!f.engines.some((e, k) => s.starting[k] && s.master[k] && !e.run)) {
                s.master[i] = true;
                s.startEngine(i);
              }
            },
            'master' + i,
          ),
        ),
        I(
          A ? 'ENG MODE SEL' : 'ENG START',
          'NORM',
          () => s.mode === 0 && f.engines.every((e) => e.run),
          () => {
            if (f.engines.every((e) => e.run)) s.mode = 0;
          },
          'mode',
        ),
        I(
          tr('發電機 GEN'),
          'ON',
          () => all(s.gen),
          () => s.gen.fill(true),
          nth(s.gen, 'gen', '發電機'),
        ),
      ],
    ]);
    out.push([
      tr('啟動後'),
      [
        I('APU BLEED', 'OFF', () => !s.apuBleed, set(s, 'apuBleed', false), 'apuBleed'),
        I('APU MASTER', 'OFF', () => !s.apuMaster, set(s, 'apuMaster', false), 'apuMaster'),
        I(
          tr('空調 PACKS'),
          'ON',
          () => all(s.packs),
          () => s.packs.fill(true),
          nth(s.packs, 'packs', '空調'),
        ),
        I(tr('皮托管加溫'), 'ON', () => s.probe, set(s, 'probe'), 'pitot'),
        I(tr('襟翼'), T.flapName[T.flapTake], () => c.flaps === T.flapTake || fly(), set(c, 'flaps', T.flapTake as any), 'flaps'),
        I(tr('擾流板'), 'ARMED', () => c.armed || fly(), set(c, 'armed'), 'spoilers'),
        I(tr('自動煞車'), A ? 'MAX' : 'RTO', () => c.auto === 3 || fly(), set(c, 'auto', 3 as any), 'autobrake#MAX'),
      ],
    ]);
    out.push([
      tr('滑行'),
      [
        I(tr('滑行燈 TAXI'), 'ON', () => L.taxi || fly(), set(L, 'taxi'), 'taxi'),
        I(tr('停機煞車'), 'OFF', () => !c.park, set(c, 'park', false), 'park'),
      ],
    ]);
    out.push([
      tr('起飛前'),
      [
        I(tr('落地燈 LANDING'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
        I(tr('頻閃燈 STROBE'), 'ON', () => L.strobe, set(L, 'strobe'), 'strobe'),
        I(
          tr('自動推力'),
          'ARMED',
          () => sim.ap.thr || sim.ap.armedThr,
          () => (sim.ap.armedThr = true),
          'athr',
        ),
        I(
          tr('飛航指引 FD'),
          'ON',
          () => sim.ap.fd,
          () => (sim.ap.fd = true),
          'fd',
        ),
      ],
    ]);
    out.push([
      tr('起飛後'),
      [
        I(
          tr('起落架'),
          'UP',
          () => f.gear < 0.05,
          () => {
            if (fly()) c.gear = false;
          },
          'gear',
        ),
        I(
          tr('襟翼'),
          T.flapName[0],
          () => c.flaps === 0,
          () => {
            if (f.ias > f.stallSpeed(0) * 1.2) c.flaps = 0;
          },
          'flaps',
        ),
        I(tr('擾流板'), 'DISARMED', () => !c.armed, set(c, 'armed', false), 'spoilers'),
      ],
    ]);
    out.push([
      tr('進場'),
      [
        I(tr('高度表撥定 BARO'), 'QNH', () => !s.std, set(s, 'std', false), 'baro'),
        I(tr('安全帶指示燈'), 'ON', () => s.belts, set(s, 'belts'), 'belts'),
        I(tr('自動煞車'), 'MED', () => c.auto === 2, set(c, 'auto', 2 as any), 'autobrake#MED'),
      ],
    ]);
    out.push([
      tr('落地前'),
      [
        I(tr('起落架'), 'DOWN', () => f.gear > 0.95, set(c, 'gear', true), 'gear'),
        I(
          tr('襟翼'),
          T.flapName[T.flapName.length - 1],
          () => c.flaps >= T.flapName.length - 2,
          set(c, 'flaps', (T.flapName.length - 1) as any),
          'flaps',
        ),
        I(tr('擾流板'), 'ARMED', () => c.armed, set(c, 'armed'), 'spoilers'),
        I(tr('落地燈'), 'ON', () => L.landing, set(L, 'landing'), 'landing'),
      ],
    ]);
    out.push([
      tr('落地後'),
      [
        I(tr('襟翼'), T.flapName[0], () => c.flaps === 0 && f.onGround, set(c, 'flaps', 0 as any), 'flaps'),
        I(tr('擾流板'), 'DISARMED', () => !c.armed, set(c, 'armed', false), 'spoilers'),
        I(tr('頻閃燈'), 'OFF', () => !L.strobe, set(L, 'strobe', false), 'strobe'),
        I(tr('落地燈'), 'OFF', () => !L.landing, set(L, 'landing', false), 'landing'),
        I(
          'APU',
          'START',
          () => s.apu > 0.95,
          () => {
            s.apuMaster = s.apuStart = true;
          },
          'apuStart',
        ),
      ],
    ]);
    out.push([
      tr('停機'),
      [
        I(tr('停機煞車'), 'ON', () => c.park, set(c, 'park'), 'park'),
        I(
          tr('發動機'),
          'OFF',
          () => f.engines.every((e) => !e.run),
          () => s.master.fill(false),
          () => 'master' + Math.max(0, s.master.findIndex(Boolean)),
        ),
        I(tr('信標燈'), 'OFF', () => !L.beacon, set(L, 'beacon', false), 'beacon'),
        I(
          tr('燃油泵'),
          'OFF',
          () => !s.pumps.some(Boolean),
          () => s.pumps.fill(false),
          'pumps',
        ),
        I(tr('安全帶指示燈'), 'OFF', () => !s.belts, set(s, 'belts', false), 'belts'),
      ],
    ]);
    if (T.light) {
      // battery start, one button for fuel and one to turn each engine
      out[2][1] = [
        ...order.flatMap((i) => [
          I(
            tr`${i + 1} 號起動鈕 START`,
            'PRESS',
            () => s.starting[i] || f.engines[i].run,
            () => s.startEngine(i),
            'start' + i,
          ),
          I(
            tr`${i + 1} 號發動機供油`,
            'RUN',
            () => f.engines[i].run,
            () => {
              s.master[i] = true;
              if (!f.engines[i].run) s.starting[i] = true;
            },
            'master' + i,
          ),
        ]),
        I(
          tr('發電機 GEN'),
          'ON',
          () => all(s.gen),
          () => s.gen.fill(true),
          nth(s.gen, 'gen', '發電機'),
        ),
      ];
      const skip = T.noSpoil ? /^(apu|irs|autobrake|athr|spoilers)/ : /^(apu|irs|autobrake|athr)/;
      for (const l of out) l[1] = l[1].filter((q) => !(q.id && skip.test(q.id)) && !(q.id === 'ext' && l[0] === tr('啟動前')));
      out[3][1].unshift(I(tr('外部電源'), 'OFF', () => !s.ext, set(s, 'ext', false), 'ext'));
    }
    return out.map(([name, items]) => ({ name, items }));
  }
}
