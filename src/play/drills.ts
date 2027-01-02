// When something breaks in flight: a card that goes through the whole procedure, one step after another, until the aircraft is safe.
import { DEG, KT, FT, NM, wrap } from '../core/core';
import { AIRPORTS, airportData } from '../world/airport';
import { locate } from '../ui/names';
import { Tutor, fly, demo } from './tutor';
import type { AirportInfo } from '../core/domain';
import type { Sim } from '../main';
import { tr } from '../core/lang';
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  hyp = Math.hypot,
  kts = (v: number) => Math.round(v / KT),
  ground = (s: Sim) => s.f.onGround,
  idle = (s: Sim) => {
    s.ap.thr = false;
    s.f.controls.throttle = 0;
  };
const hold = (m, key: string, ok: boolean, need: number, s) => {
  m[key] = ok ? (m[key] ?? 0) + s.dt : 0;
  return m[key] > need;
};
/** Airports by distance from the aircraft. */
const near = (s: Sim) => AIRPORTS.map((a) => ({ a, d: hyp(a.x - s.f.p[0], a.z - s.f.p[2]) })).sort((p, q) => p.d - q.d);
const course = (s: Sim, a: AirportInfo) =>
  String(Math.round(wrap(Math.atan2(a.x - s.f.p[0], -(a.z - s.f.p[2])) / DEG)) % 360).padStart(3, '0');
const aligned = (s: Sim) => {
  const e = s.landEndAhead();
  return !!e && e.dist < 16000;
};

/** Items worked with a key or a touch button rather than a switch. */
const KEYED = {
  flaps: tr('{flapDown}或{flapUp}，直到顯示正確的位置。'),
  gear: tr('{gear}。'),
  park: tr('{park}。'),
  throttle: tr('{thrDown}，收到底。'),
  spoilers: tr('{arm}。'),
};
/** Why nothing seems to happen yet. */
const waiting = (s: Sim, id: string) => {
  const y = s.sys,
    i = y.starting.findIndex((v: number, k: number) => v && y.master[k] && !s.f.engines[k].run);
  if (id?.startsWith('master') && i >= 0) return tr`${i + 1} 號發動機正在啟動，等轉速上來，大約 15 秒`;
  if (id === 'apuStart' && y.apuStart && y.apu < 0.95) return tr`APU 正在啟動 ${Math.round(y.apu * 100)}%`;
  if (id === 'gear' && s.f.gear > 0.05 && s.f.gear < 0.95) return tr('起落架移動中');
  return '';
};

// ---------- what comes between two checklists ----------
const inbound = (s: Sim) => ['landed', 'taxiin'].includes(s.atc.state),
  rolling = (s: Sim) => !ground(s) || ['taxi', 'hold', 'lineup'].includes(s.atc.state),
  /** Asks the tower, unless someone is still talking. */
  ask = (s: Sim, run: () => void) => !s.atc.queue.length && !(s.atc.speaking > 0) && run();
/** From the stand to being cleared to taxi. */
const leave = (s: Sim) => [
  ...(!rolling(s) && !s.rollsOut && s.atc.state === 'parked' && s.stand && !s.ground.push
    ? [
        {
          t: tr('要求後推'),
          how: tr('打開上方「飛行」的「塔台」，選「要求後推」。'),
          why: tr('客機是機頭朝內停的，要先請拖車把飛機往後推出去。'),
          sys: true,
          done: (m, s: Sim) => !!s.ground.push || rolling(s),
          help: (s: Sim) => ask(s, () => s.atc.back()),
        },
      ]
    : []),
  ...(!rolling(s) && !s.rollsOut && s.stand
    ? [
        {
          t: tr('讓拖車後推'),
          how: tr('拖車接好後，{park}放開停機煞車，等它推完。'),
          why: tr('停機煞車還拉著的時候，拖車推不動飛機。'),
          id: 'park',
          sys: true,
          done: (m, s: Sim) => !s.ground.push,
          live: (s: Sim) => (s.ground.push && !s.ground.ready('tug') ? tr('拖車正在過來') : ''),
          help: (s: Sim) => {
            if (s.ground.ready('tug')) s.f.controls.park = false;
          },
        },
      ]
    : []),
  ...(!rolling(s)
    ? [
        {
          t: tr('要求滑行'),
          how: tr('打開上方「飛行」的「塔台」，選「要求滑行」。'),
          why: tr('地面上有其他飛機，要等塔台許可才能滑行。'),
          sys: true,
          done: (m, s: Sim) => rolling(s),
          help: (s: Sim) => ask(s, () => s.atc.taxi()),
        },
      ]
    : []),
];
const toHold = {
  t: tr('滑到跑道外'),
  how: tr('跟著藍色箭頭慢慢滑，到跑道外的等待點停下來。'),
  why: tr('跑道上可能有飛機正在起降，沒有許可不能進去。'),
  done: (m, s: Sim) => !ground(s) || s.atc.state === 'lineup' || s.atc.atHold,
};
const depart = [
  {
    t: tr('要求起飛'),
    how: tr('打開上方「飛行」的「塔台」，選「準備好了，要求起飛」。'),
    why: tr('塔台會確認跑道上沒有其他飛機。'),
    sys: true,
    done: (m, s: Sim) => !ground(s) || s.atc.state === 'lineup',
    help: (s: Sim) => ask(s, () => s.atc.takeoff()),
  },
  {
    t: tr('起飛'),
    how: (s: Sim) =>
      s.f.type.heli
        ? tr('{thrUp}慢慢提起集體桿，離地後放開就會停在空中。{push}往前飛。')
        : tr`進跑道對準中線，{thrUp}到底，${kts(s.f.speeds().vr)} 節時{pull}。`,
    done: (m, s: Sim) => !ground(s) && s.f.agl > 10,
  },
];
const toStand = [
  {
    t: tr('要求滑行到停機位'),
    how: tr('打開上方「飛行」的「塔台」，選「要求滑行到停機位」。'),
    sys: true,
    done: (m, s: Sim) => s.atc.state !== 'landed',
    help: (s: Sim) => ask(s, () => s.atc.inbound()),
  },
  {
    t: tr('滑到停機位'),
    how: tr('跟著藍色箭頭滑到停機位，停好後{park}拉起停機煞車。'),
    done: (m, s: Sim) => !ground(s) || s.atStand(),
  },
];

// ---------- steps that several procedures share ----------
const level = (side: string) => ({
  t: tr('先穩住飛機'),
  how: tr`${side ? tr`${side}修正機頭，再` : ''}用搖桿讓機翼保持水平，維持 3 秒。`,
  why: tr('飛機穩定比什麼都重要。先飛好，再處理故障。'),
  auto: false,
  done: (m, s: Sim) => ground(s) || hold(m, 'a', Math.abs(s.f.bank) < 9 * DEG, 3, s),
  live: (s: Sim) => tr`目前傾斜 ${Math.round(Math.abs(s.f.bank / DEG))} 度`,
  help: (s: Sim) => fly(s, { hdg: s.f.track, alt: s.f.altitude, spd: Math.max(s.f.ias, need(s)) }),
});
const need = (s: Sim) => {
  const f = s.f,
    v = f.speeds();
  return f.type.heli
    ? 34
    : f.type.prop
      ? 33
      : f.type.mil
        ? f.flap > 0.5
          ? v.ref
          : v.clean
        : f.flap > f.type.flapMax.length - 2.5
          ? v.ref
          : f.flap > 0.5
            ? f.stallSpeed() * 1.25
            : v.clean;
};
const power = {
  t: tr('用剩下的推力保持速度'),
  how: (s: Sim) => tr`{thrUp}，讓速度保持在 ${kts(need(s))} 節以上，維持 3 秒。`,
  why: (s: Sim) =>
    s.f.type.heli
      ? tr('剩下一具發動機的力氣不夠懸停，但是有前進速度時旋翼比較省力，所以要保持 60 節以上。')
      : tr('少了一具發動機，要靠其他發動機多出力。速度太慢會失速，也會更難保持方向。'),
  id: 'throttle',
  done: (m, s: Sim) => ground(s) || hold(m, 'a', s.f.ias > need(s) - 1, 3, s),
  live: (s: Sim) => tr`目前 ${kts(s.f.ias)} 節，推力 ${Math.round(s.f.controls.throttle * 100)}%`,
  help: (s: Sim) => {
    if (!s.f.type.heli) s.f.controls.throttle = Math.max(0.85, s.f.controls.throttle);
    if (!s.ap.on) fly(s, { hdg: s.f.track, alt: s.f.altitude, spd: need(s) + 8 });
  },
};
const cutoff = (i: number) => ({
  t: tr`關掉 ${i + 1} 號發動機的燃油`,
  how: (s: Sim) =>
    s.f.type.piston
      ? tr('往下看，{click}黃框裡的混合比拉桿，拉到底。')
      : s.f.type.heli
        ? tr('往上看，{click}黃框裡的動力桿，拉到 OFF。')
        : s.f.type.turbo
          ? tr('{click}黃框裡的條件桿，拉到底切斷燃油。螺旋槳會順槳，減少阻力。')
          : s.f.type.mil
            ? tr('{click}黃框裡的油門關斷，切到 OFF。')
            : tr('{click}黃框裡的燃油開關，轉到關。'),
  why: tr('切斷燃油，壞掉的發動機才不會漏油或再起火。'),
  id: 'master' + i,
  sys: true,
  done: (m, s: Sim) => !s.sys.master[i],
  help: (s: Sim) => {
    s.sys.master[i] = false;
    s.sys.starting[i] = false;
  },
});
const handle = (i: number) => ({
  t: tr`使用 ${i + 1} 號滅火手柄`,
  how: tr('{click}黃框裡紅色的滅火手柄。'),
  why: tr('它會關閉通往發動機的油路和電路，並噴出滅火劑。'),
  id: `name:${i + 1} 號發動機滅火手柄`,
  sys: true,
  done: (m, s: Sim) => s.sys.fired[i] || !s.f.engines[i].fire,
  help: (s: Sim) => {
    s.sys.fired[i] = true;
    s.sys.master[i] = false;
  },
});
const divert = {
  t: tr('決定去哪裡降落'),
  how: (s: Sim) => {
    const { a, d } = near(s)[0];
    return tr`最近的是${a.name}，距離 ${(d / NM).toFixed(0)} 浬，方位 ${course(s, a)}°。按「帶我過去」會直接到跑道前方。想自己飛，就按「我自己飛」。`;
  },
  why: tr('帶著故障不要飛太遠。離你最近、跑道夠長的機場最安全。'),
  ok: tr('帶我過去'),
  extra: [tr('我自己飛'), (s: Sim) => s.drill.own()],
  done: (m, s: Sim) => ground(s) || aligned(s),
};
/** The emergency release of the wheels: a guarded switch where the flight deck has one, otherwise on the tablet and in the menu. */
const lever = (s: Sim) => (s.pit?.find('gearAlt') ? 'gearAlt' : null);
const release = (s: Sim) =>
  lever(s) ? tr('{click}黃框裡的重力放輪開關。') : tr('打開駕駛艙平板或「飛機」選單，到「故障」按「重力放輪」。');
const wheels = {
  t: tr('放下起落架'),
  how: (s: Sim) => (s.sys.fail.gear ? release(s) : tr('{gear}，等大約 10 秒，直到顯示「已放下」。')),
  why: tr('有故障時可能放得比較慢，要提早做。'),
  id: (s: Sim) => (s.sys.fail.gear ? lever(s) : 'gear'),
  sys: true,
  only: (s: Sim) => !s.f.type.fixedGear,
  done: (m, s: Sim) => ground(s) || s.f.gear > 0.95,
  live: (s: Sim) => tr`起落架 ${Math.round(s.f.gear * 100)}%`,
  help: (s: Sim) => (s.sys.fail.gear ? s.do('gearAlt') : (s.f.controls.gear = true)),
};
const flaps = {
  t: tr('放下襟翼'),
  how: (s: Sim) => tr`{flapDown}，直到顯示 ${s.f.type.flapName[s.f.type.flapName.length - 2]} 或更多。`,
  why: tr('襟翼放下以後可以飛得比較慢，跑道才夠用。'),
  id: 'flaps',
  sys: true,
  only: (s: Sim) => s.f.type.flapName.length > 1,
  done: (m, s: Sim) => ground(s) || s.f.controls.flaps >= s.f.type.flapName.length - 2,
  live: (s: Sim) => tr`目前 ${s.f.type.flapName[s.f.controls.flaps]}`,
  help: (s: Sim) => (s.f.controls.flaps = s.f.type.flapName.length - 2),
};
const land = {
  t: tr('對準跑道降落'),
  how: (s: Sim) =>
    s.f.type.heli
      ? tr('保持 60 節，看跑道左邊的燈兩白兩紅。離地 15 公尺{pull}慢慢減速，用滑跑的方式慢慢著地。')
      : tr`保持 ${kts(s.f.speeds().ref)} 節左右，看跑道左邊的燈兩白兩紅。離地 30 呎收油門，輕輕拉平。`,
  why: tr('一次就落好。真的太高或太偏，推油門重飛也可以。'),
  done: (m, s: Sim) => ground(s),
  live: (s: Sim) => {
    const e = s.landEndAhead();
    return e
      ? tr`離跑道 ${(e.dist / 1000).toFixed(1)} 公里，${e.slope > 3.7 ? tr('太高，收一點推力') : e.slope < 2.3 ? tr('太低，加一點推力') : tr('高度剛好')}，${kts(s.f.ias)} 節`
      : tr`離地 ${Math.round(s.f.agl / FT / 10) * 10} 呎，${kts(s.f.ias)} 節`;
  },
  help: demo,
};
const stop = {
  t: tr('放到底，把飛機停下來'),
  how: tr('{thrDown}到底，再{brake}，直到完全停止。'),
  why: tr('停在跑道上沒有關係。有故障的飛機不要繼續滑行，等救援車過來。'),
  id: 'throttle',
  sys: true,
  only: (s: Sim) => !s.f.onGround || s.f.gs > 1,
  done: (m, s: Sim) => s.f.onGround && s.f.gs < 1 && s.f.controls.throttle < 0.1,
  live: (s: Sim) => tr`目前 ${kts(s.f.gs)} 節`,
  help: (s: Sim) => {
    if (!s.f.onGround) return;
    if (s.pilot.full) s.pilot.stop();
    s.ap.off();
    idle(s);
    s.drill.brake = true;
  },
};
const park = {
  t: tr('拉上停機煞車'),
  how: tr('{park}。'),
  why: tr('確定飛機不會再動，才能離開駕駛座。'),
  id: 'park',
  sys: true,
  only: (s: Sim) => !s.f.type.skids,
  done: (m, s: Sim) => s.f.controls.park,
  help: (s: Sim) => (s.f.controls.park = true),
};
const toLand = [divert, wheels, flaps, land, stop, park],
  onGround = [stop, park];
const relight = (i: number, s0) => ({
  t: s0.f.n > 1 ? tr`重新啟動 ${i + 1} 號發動機` : tr('重新啟動發動機'),
  how:
    s0.f.type.turbo && s0.f.type.light
      ? tr`{click} ${i + 1} 號條件桿拉回 FUEL CUTOFF，打開 ${i + 1} 號的 IGNITION AND ENGINE START，轉速起來後推到 LOW IDLE。`
      : s0.f.type.turbo
        ? tr`{click} ${i + 1} 號條件桿拉回 FUEL SO，按頂板的 START ${i + 1}，轉速起來後推到 FTR，最後推到 AUTO。`
        : s0.f.type.prop
          ? tr('{click}點火鑰匙，等螺旋槳重新轉起來。')
          : s0.f.type.mil
            ? tr('{click}油門關斷，先切到 OFF 再推回 IDLE。')
            : tr('{click}它的燃油開關。如果已經開著，先關掉再打開。'),
  why: s0.f.type.prop ? tr('燃油和空氣都有了，起動機一帶動就能點著。') : tr('飛行中氣流會吹著風扇轉，只要重新供油和點火就能啟動。'),
  id: s0.f.type.prop
    ? 'start'
    : s0.f.type.turbo
      ? (s: Sim) => (s.f.engines[i].run || s.sys.master[i] || s.sys.starting[i] ? 'master' : 'start') + i
      : 'master' + i,
  sys: true,
  begin: (m, s: Sim) => {
    s.sys.fail['engine' + (i + 1)] = false;
    s.f.engines[i].fail = false;
    s.sys.fired[i] = false;
    if (!s.f.type.prop && s.sys.master[i] && !s.sys.starting[i]) s.sys.master[i] = false;
  },
  done: (m, s: Sim) => s.f.engines[i].run && (!s.f.type.turbo || s.sys.fly[i]),
  live: (s: Sim) =>
    s.sys.starting[i] ? tr('正在啟動，等轉速上來') : s.f.type.prop ? '' : s.sys.master[i] ? tr('燃油開著') : tr('燃油關著'),
  help: (s: Sim) => {
    s.sys.bat = s.sys.master[i] = true;
    s.sys.mixture = 1;
    s.sys.mode = 1;
    if (s.f.type.turbo) s.sys.fly[i] = true;
    s.sys.startEngine(i);
  },
});

// ---------- the procedures ----------
/** Both engines out in a helicopter: the air coming up through the rotor keeps it turning. */
const AUTO = [
  {
    t: tr('集體桿放到底'),
    how: tr('{thrDown}，一直到底。'),
    why: tr('葉片放平以後，往上吹的空氣會帶著旋翼繼續轉。慢兩秒，轉速就救不回來了。'),
    id: 'throttle',
    done: (m, s: Sim) => ground(s) || (s.f.controls.throttle < 0.06 && s.f.nr > 0.9),
    live: (s: Sim) => tr`旋翼 ${Math.round(s.f.nr * 100)}%`,
    help: (s: Sim) => {
      s.f.controls.throttle = 0;
      s.drill.glide(38);
    },
  },
  {
    t: tr('保持 80 節往下滑'),
    how: tr('{push}或{pull}，讓速度在 65 到 100 節之間，維持 3 秒。'),
    why: tr('這個速度下降得最慢，也留著足夠的速度，等一下可以用來煞車。'),
    done: (m, s: Sim) => ground(s) || s.f.agl < 60 || hold(m, 'a', s.f.ias > 33 && s.f.ias < 52, 3, s),
    live: (s: Sim) => tr`目前 ${kts(s.f.ias)} 節，離地 ${Math.round(s.f.agl)} 公尺，旋翼 ${Math.round(s.f.nr * 100)}%`,
    help: (s: Sim) => s.drill.glide(38),
  },
  {
    t: tr('離地 30 公尺時抬高機頭'),
    how: tr('選一塊平地或水面旁的空地。離地 30 公尺{pull}減速，最後 5 公尺{thrUp}提集體桿，用旋翼剩下的力氣接住飛機。'),
    why: tr('抬頭讓速度變慢，同時讓旋翼轉更快。旋翼存下來的能量只夠用一次。'),
    done: (m, s: Sim) => ground(s),
    live: (s: Sim) => tr`離地 ${Math.round(s.f.agl)} 公尺，${kts(s.f.ias)} 節，每分鐘下降 ${Math.round((-s.f.v[1] / FT) * 6) * 10} 呎`,
    help: (s: Sim) => s.drill.glide(38),
  },
  stop,
  park,
];
const side = (s: Sim, i: number) => (i < s.f.n / 2 ? '{rudR}' : '{rudL}');
/** kind: [name, how urgent, is it happening, steps, what to say at the end, recorded line]. */
const PROCS = {
  fire: {
    top: 5,
    name: (s: Sim, i: number) => (s.f.n > 1 ? tr`${i + 1} 號發動機起火` : tr('發動機起火')),
    find: (s: Sim) => s.f.engines.findIndex((e) => e.fire),
    steps: (s: Sim, i: number) =>
      s.f.type.mil || s.f.type.piston
        ? ground(s)
          ? [stop, park, cutoff(i)]
          : [cutoff(i)]
        : ground(s)
          ? [stop, park, cutoff(i), handle(i)]
          : [cutoff(i), handle(i), ...(s.f.engines.some((e, k: number) => k !== i && e.run) ? [level(side(s, i)), power, ...toLand] : [])],
    end: (s: Sim) =>
      ground(s) || s.f.n > 1 ? tr('火已經撲滅，飛機安全停好了。') : tr('燃油切斷了，火會自己熄滅。沒有發動機，接著要滑翔。'),
    say: 'w.fire',
  },
  glide: {
    top: 4,
    only: 0,
    name: (s: Sim) => (s.f.n > 1 ? tr('所有發動機都停了') : tr('發動機停了')),
    find: (s: Sim) => (!ground(s) && s.f.agl > 5 && s.f.engines.every((e) => !e.run) ? 0 : -1),
    steps: (s) => {
      if (s.f.type.heli) return AUTO;
      const T = s.f.type,
        v = s.f.speeds().clean,
        lo = T.prop ? 60 : kts(v) - 5,
        hi = T.prop ? 85 : kts(v) + 70;
      return [
        {
          t: tr('放低機頭，保持滑翔速度'),
          how: tr`沒有推力時要靠高度換速度。{push}，保持 ${lo} 到 ${hi} 節，維持 3 秒。`,
          why: tr('這個速度可以滑得最遠。拉機頭只會變慢，最後失速。'),
          done: (m, x) => ground(x) || hold(m, 'a', x.f.ias / KT > lo - 3, 3, x),
          live: (x) => tr`目前 ${kts(x.f.ias)} 節，離地 ${Math.round(x.f.agl / FT / 100) * 100} 呎`,
          help: (x) => x.drill.glide(((lo + hi) / 2) * KT),
        },
        {
          t: tr('油箱空了'),
          how: tr('真的飛行時只能滑翔到最近的機場。這裡可以按「幫我做」補一些油，再重新啟動。'),
          why: tr('起飛前要算好油量，並多帶 45 分鐘的備用油。'),
          only: (x) => x.f.fuel <= 0,
          sys: true,
          done: (m, x) => x.f.fuel > 0,
          help: (x) => (x.f.fuel = x.f.type.fuelMax * 0.2),
        },
        ...(T.prop
          ? [
              {
                t: tr('燃油選擇轉到 BOTH'),
                how: tr('往下看，{click}地板中間的旋鈕。'),
                why: tr('發動機突然停下，最常見的原因是用完了一邊油箱。換到兩邊一起供油。'),
                id: 'fuel',
                sys: true,
                done: (m, x) => x.sys.master[0],
                help: (x) => (x.sys.master[0] = true),
              },
              {
                t: tr('混合比推到底'),
                how: tr('{click}紅色的拉桿。'),
                why: tr('太稀的油氣點不著。'),
                id: 'mixture',
                sys: true,
                done: (m, x) => x.sys.mixture > 0.9,
                help: (x) => (x.sys.mixture = 1),
              },
              relight(0, s),
            ]
          : T.mil
            ? [
                {
                  t: tr('打開緊急動力裝置'),
                  how: tr('{click}左側面板的 EPU 開關。'),
                  why: tr('發動機停了就沒有發電機和液壓。EPU 會接手，讓電傳操縱繼續工作。'),
                  id: 'epu',
                  sys: true,
                  done: (m, x) => x.sys.epu,
                  help: (x) => (x.sys.epu = true),
                },
                ...s.f.engines.map((e, i: number) => relight(i, s)),
              ]
            : s.f.type.light
              ? s.f.engines.map((e, i: number) => relight(i, s))
              : [
                  {
                    t: tr('把啟動模式轉到點火'),
                    how: tr('{click}啟動模式旋鈕，轉到啟動位置。'),
                    why: tr('點火器打開，燃油噴進去才會著。'),
                    id: 'mode',
                    sys: true,
                    done: (m, x) => x.sys.mode === 1,
                    help: (x) => (x.sys.mode = 1),
                  },
                  ...s.f.engines.map((e, i: number) => relight(i, s)),
                ]),
        {
          t: tr('恢復推力'),
          how: tr('{thrUp}到 60% 以上，把機頭慢慢帶回水平。'),
          why: tr('發動機回來了，先爬回安全高度。'),
          id: 'throttle',
          done: (m, x) =>
            ground(x) ||
            (x.f.engines.some((e) => e.run) &&
              ((x.f.controls.throttle > 0.55 && x.f.engines.some((e) => e.n1 > 0.4)) ||
                hold(m, 'a', x.ap.thr && x.f.ias > x.f.speeds().clean - 3, 3, x))),
          live: (x) => tr`推力 ${Math.round(x.f.controls.throttle * 100)}%`,
          help: (x) => {
            x.f.controls.throttle = 0.8;
            fly(x, {
              hdg: x.f.track,
              alt: Math.max(x.f.altitude, x.f.altitude - x.f.agl + 450),
              spd: Math.max(x.f.speeds().clean + 5, x.f.ias),
            });
          },
        },
      ];
    },
    end: (s: Sim) => (s.f.type.heli ? tr('你靠自旋下降安全落地了，這是直升機飛行員最重要的一課。') : tr('發動機重新啟動了，可以繼續飛。')),
    say: 'w.engine',
  },
  engine: {
    top: 3,
    name: (s: Sim, i: number) => (s.f.n > 1 ? tr`${i + 1} 號發動機停了` : tr('發動機停了')),
    find: (s: Sim) =>
      s.f.engines.findIndex(
        (e, i: number) =>
          (ground(s) ? !!s.sys.fail['engine' + (i + 1)] && e.fail : !e.run && !s.sys.starting[i]) && (s.f.n > 1 || ground(s)),
      ),
    steps: (s: Sim, i: number) =>
      ground(s) ? [stop, park, ...(s.f.type.prop ? [] : [cutoff(i)])] : [level(side(s, i)), power, cutoff(i), ...toLand],
    end: tr('你靠剩下的發動機安全落地了。'),
    say: 'w.engine',
  },
  cabin: {
    top: 2,
    name: () => tr('客艙失壓'),
    find: (s: Sim) => (!s.f.type.small && !ground(s) && s.sys.cabinAlt > 3000 ? 0 : -1),
    steps: (s0: Sim) => [
      {
        only: (s: Sim) => !s.sys.fail.press,
        t: tr('打開空調'),
        how: tr('到頂板{click}黃框裡的 PACK 開關。'),
        why: tr('客艙的空氣是空調送進來的。關著就會慢慢漏光。'),
        id: 'packs',
        sys: true,
        done: (m, s: Sim) => s.sys.packs.some(Boolean),
        help: (s: Sim) => {
          s.sys.packs.fill(true);
          s.sys.bleed.fill(true);
        },
      },
      {
        t: tr('下降到 10,000 呎以下'),
        how: tr('{thrDown}，{push}，下降到 10,000 呎。'),
        why: tr('這個高度不用氧氣面罩也能正常呼吸。'),
        done: (m, s: Sim) => ground(s) || s.f.altitude < 3100 || s.sys.cabinAlt < 2600,
        live: (s: Sim) =>
          tr`目前 ${(Math.round(s.f.altitude / FT / 100) * 100).toLocaleString('en')} 呎，客艙相當於 ${(Math.round(s.sys.cabinAlt / FT / 100) * 100).toLocaleString('en')} 呎`,
        help: (s: Sim) => fly(s, { hdg: s.f.track, alt: 2900, spd: Math.max(s.f.ias, s.f.speeds().clean) }),
      },
      ...(s0.sys.fail.press ? toLand : []),
    ],
    end: (s: Sim) => (s.sys.fail.press ? tr('機身破損的飛機已經安全停好。') : tr('客艙氣壓恢復了，可以繼續飛。')),
  },
  gear: {
    top: 1.5,
    name: () => tr('起落架放不下來'),
    find: (s: Sim) => (s.sys.fail.gear && !ground(s) && s.f.controls.gear && s.f.gear < 0.95 && !s.f.type.fixedGear ? 0 : -1),
    steps: () => [
      {
        t: tr('用重力放下起落架'),
        how: release,
        why: tr('正常的放輪靠液壓。重力放輪會直接鬆開上鎖，讓輪子靠自己的重量掉下來。'),
        id: lever,
        sys: true,
        done: (m, s: Sim) => s.f.gravity || s.f.gear > 0.95,
        help: (s: Sim) => s.do('gearAlt'),
      },
      {
        t: tr('等輪子放好上鎖'),
        how: tr('保持平飛，大約 20 秒。先不要靠近跑道。'),
        why: tr('重力放輪比液壓慢，而且放下以後在空中收不回來。'),
        done: (m, s: Sim) => ground(s) || s.f.gear > 0.95,
        live: (s: Sim) => tr`起落架 ${Math.round(s.f.gear * 100)}%`,
        help: (s: Sim) => fly(s, { hdg: s.f.track, alt: s.f.altitude, spd: Math.max(s.f.ias, need(s)) }),
      },
    ],
    end: tr('起落架已經放下並鎖好，可以正常降落。'),
  },
  elec: {
    top: 1,
    name: () => tr('發電機故障'),
    find: (s) => (s.sys.fail.elec ? 0 : -1),
    steps: (s0) =>
      s0.f.type.mil
        ? [
            {
              t: tr('打開緊急動力裝置'),
              how: tr('往左下看，{click} EPU 開關。'),
              why: tr('電傳操縱的飛機一定要有電。EPU 用燃料帶動小渦輪，自己發電。'),
              id: 'epu',
              sys: true,
              done: (m, s: Sim) => s.sys.epu,
              help: (s: Sim) => (s.sys.epu = true),
            },
          ]
        : [
            {
              t: tr('關掉發電機'),
              how: tr('到頂板{click} GEN 開關，把它關掉。'),
              why: tr('先關再開，等於重新開機。有時候這樣就會恢復。'),
              id: 'gen',
              sys: true,
              begin: (m, s: Sim) => (m.seen = !s.sys.gen.every(Boolean)),
              done: (m, s: Sim) => s.drill.reset1 || (s.drill.reset1 = !s.sys.gen.every(Boolean)),
              help: (s: Sim) => (s.sys.gen[0] = false),
            },
            {
              t: tr('再打開發電機'),
              how: tr('再{click}同一個 GEN 開關。'),
              why: tr('如果故障燈還亮著，就表示發電機真的壞了，要改用別的電源。'),
              id: 'gen',
              sys: true,
              done: (m, s: Sim) => s.sys.gen.every(Boolean),
              help: (s: Sim) => s.sys.gen.fill(true),
            },
            ...(s0.f.type.piston
              ? [divert, land, stop]
              : s0.f.type.turbo || s0.f.type.light
                ? [
                    {
                      t: tr('關掉壞掉的 1 號發電機'),
                      how: tr('再{click} 1 號發電機的開關，讓它留在 OFF。'),
                      why: tr('2 號發電機會自動供電給全機。這型飛機沒有 APU，剩下一具發電機也夠用。'),
                      id: 'gen',
                      sys: true,
                      done: (m, s: Sim) => !s.sys.gen[0] && s.sys.ac,
                      help: (s: Sim) => {
                        s.sys.gen[0] = false;
                        s.sys.gen[1] = true;
                      },
                    },
                  ]
                : [
                    {
                      t: tr('沒有恢復，打開 APU 主開關'),
                      how: tr('{click}頂板的 APU MASTER。'),
                      why: tr('APU 是機尾的小發動機，自己帶著一具發電機，可以代替壞掉的那一具。'),
                      id: 'apuMaster',
                      sys: true,
                      only: (s: Sim) => !s.f.type.heli,
                      done: (m, s: Sim) => s.sys.apuMaster,
                      help: (s: Sim) => (s.sys.apuMaster = true),
                    },
                    {
                      t: tr('啟動 APU'),
                      how: (s: Sim) =>
                        s.f.type.heli
                          ? tr('抬頭看頂板，{click} APU CONTR 打到 ON，等它到 100%，大約 20 秒。')
                          : tr('{click} APU START，等它到 100%，大約 20 秒。'),
                      why: tr('電瓶只能撐大約 30 分鐘，要在那之前接上新的電源。'),
                      id: 'apuStart',
                      sys: true,
                      done: (m, s: Sim) => s.sys.apu > 0.95,
                      live: (s: Sim) => (s.sys.apuStart ? `APU ${Math.round(s.sys.apu * 100)}%` : tr('還沒按 START')),
                      help: (s: Sim) => {
                        s.sys.bat = s.sys.apuMaster = s.sys.apuStart = true;
                      },
                    },
                    {
                      t: tr('接上 APU 發電機'),
                      how: tr('{click} APU GEN。'),
                      why: tr('接上以後，螢幕和泵就有電了。'),
                      id: 'apuGen',
                      sys: true,
                      done: (m, s: Sim) => s.sys.apuGen && s.sys.ac,
                      help: (s: Sim) => (s.sys.apuGen = true),
                    },
                  ]),
          ],
    end: (s: Sim) =>
      s.f.type.piston
        ? tr('安全落地了。發動機的點火不靠電瓶，所以沒有發電機也能飛回來。')
        : tr('備用電源已經接手供電，可以繼續飛到目的地。'),
  },
  hyd: {
    top: 0,
    name: () => tr('液壓系統失壓'),
    find: (s) => (s.sys.fail.hyd ? 0 : -1),
    steps: (s: Sim) => (ground(s) ? onGround : [level(''), ...toLand]),
    end: tr('液壓故障的飛機已經安全停好。'),
  },
};

/** Notices a fault and leads through its procedure step by step. */
export class Drill extends Tutor {
  now:
    | {
        key: string;
        k: string;
        top: any;
        l: { id: string; name: any; steps: any };
        i: number;
        m: {};
        at: any;
        end: any;
        t: number;
        name?: undefined;
        crew?: any;
        shown?: any;
        ai?: any;
        hand?: any;
      }
    | {
        key: string;
        k: string;
        top: number;
        l: { id: string; name: any; steps: any };
        i: number;
        m: {};
        at: any;
        end: string;
        name: any;
        t: number;
      };
  seen: Set<any>;
  wait: number;
  brake: boolean;
  reset1: boolean;
  sink: any;
  spot: number[] | null = null;
  way: number | null = null;
  /** The checklist finished last while the lists follow each other, or nothing when nobody is being led. */
  last: string | null = null;
  constructor(sim: Sim) {
    super(sim);
    this.reset();
  }
  kept: any = null;
  keptAt = -1;
  /** The instructor is showing a step by hand: the copilot leaves the heading and the height alone until it is done. */
  get showing() {
    return this.on && this.kept === this.now && this.keptAt === this.now.i;
  }
  get L() {
    return this.now;
  }
  get on() {
    return !!this.now && this.sim.mode === 'fly';
  }
  /** A fault is being dealt with, not just a checklist. */
  get trouble() {
    return this.on && this.now.top >= 0;
  }
  /** A checklist that came up by itself. */
  get led() {
    return this.on && !!(this.now as any).led;
  }
  reset() {
    this.now = null;
    this.last = null;
    this.seen = new Set();
    this.wait = 0;
    this.brake = this.reset1 = false;
    this.sink = null;
  }
  /** Looks for trouble, starts the right procedure, and moves it along. */
  update(dt: number) {
    const s = this.sim;
    if (s.mode !== 'fly' || s.f.crashed || this.busy) return;
    if (this.brake) {
      s.f.controls.brake = 1;
      if (s.f.gs < 0.6 || s.f.controls.throttle > 0.3) this.brake = false;
    }
    if (this.sink !== null && s.f.type.heli) {
      const f = s.f;
      if (s.stick.on || f.engines.some((e) => e.run) || ground(s)) {
        this.sink = null;
        f.guide = null;
      } else {
        if (!this.spot && f.agl > 160) this.spot = this.flat();
        const q = this.spot,
          off =
            f.agl > 150
              ? q
                ? wrapA(Math.atan2(q[0] - f.p[0], -(q[1] - f.p[2])) - f.heading)
                : 0
              : f.agl > 22
                ? wrapA((this.way ??= this.lane()) - f.heading)
                : 0;
        if (f.agl > 170) this.way = null;
        f.guide = {
          climb: -5,
          spd: f.agl < 90 ? Math.min(38, Math.max(6, (f.agl - 4) * 0.44)) : 38,
          bank: Math.max(-0.42, Math.min(0.42, off * 1.1)),
          own: true,
        };
      }
    }
    if (this.sink !== null) {
      if (s.ap.on || s.stick.on || s.f.engines.some((e) => e.run) || ground(s)) this.sink = null;
      else {
        const f = s.f,
          bias = (f.ias - this.sink) / 30;
        f.controls.pitch = Math.max(-0.5, Math.min(0.35, bias * 0.6 - f.pitch * 0.4 + (f.v[1] < -14 ? 0.12 : 0)));
        f.controls.roll = Math.max(-0.4, Math.min(0.4, -f.bank * 1.2));
      }
    }
    if (s.lesson?.l.id !== 'l6' && (this.wait += dt) > 0.4) {
      this.wait = 0;
      for (const k in PROCS) {
        const P = PROCS[k],
          i = P.find(s),
          key = k + i;
        for (const q of this.seen) if (q.startsWith(k) && q !== key && this.now?.key !== q) this.seen.delete(q);
        if (i < 0 || this.seen.has(key) || (this.now && P.top <= this.now.top)) continue;
        if (this.now) this.seen.delete(this.now.key);
        this.start(k, i);
        break;
      }
      this.follow();
    }
    if (!this.now) return;
    if (s.pilot.full) (this.now as any).crew = true;
    else if (s.stick.on) (this.now as any).crew = false;
    if ((this.now as any).crew && !(this.now as any).shown) this.auto(dt);
    this.run(dt);
  }
  start(k: string, i: number) {
    const s = this.sim,
      P = PROCS[k],
      still = ground(s),
      steps = P.steps(s, i).filter((q) => !q.only || q.only(s));
    this.seen.add(k + i);
    this.last = null;
    this.reset1 = false;
    this.now = {
      key: k + i,
      k,
      top: P.top,
      l: { id: 'drill', name: P.name(s, i), steps },
      i: 0,
      m: {},
      at: null,
      end:
        still && k !== 'elec' && k !== 'fire'
          ? tr('飛機安全停在地面上，接下來交給機務檢查。')
          : typeof P.end === 'function'
            ? P.end(s)
            : P.end,
      t: 0,
    };
    s.setRate1?.();
    const say = k === 'fire' && (s.f.type.mil || s.f.type.piston) ? (s.f.type.mil ? 'b.warning' : '') : P.say;
    /* neither has a fire handle */ if (say) s.coach.tell(say, { now: true, pri: 1 });
    s.advice.now = null;
    s.advice.key = null;
    s.advice.el.hidden = true;
    s.ui.objective();
  }
  /** A checklist, taken one switch at a time with the same card. The next list follows by itself, as soon as the flight gets to it.
   *  led: it follows another list, so the card also tells how to get from that one to this one. */
  lead(name: string, led = false) {
    const s = this.sim,
      list = () => s.sys.checklists().find((l) => l.name === name),
      L = list();
    if (!L || (this.now && this.now.top >= 0)) return;
    const by = (id: string) => (id ? locate(s.pit, id) : null);
    const steps = L.items
      .map((it, i: number) => {
        const item = () => list()?.items[i] ?? it,
          q = by(it.id);
        return {
          t: tr`${it.t}：${it.v}`,
          how: q ? (KEYED[it.id] ?? tr('{click}黃框裡的開關。')) : tr('這一項由組員完成，按「幫我做」就可以。'),
          why: q?.d ? tr`${q.d}。` : '',
          id: () => item().id,
          sys: true,
          done: () => item().done(),
          live: () => waiting(s, item().id),
          help: () => item().run(),
        };
      })
      .filter((q) => !q.done()) as any[];
    if (led) {
      const out = ground(s) && !inbound(s),
        up = name === tr('起飛前');
      if (out && (up || name === tr('滑行'))) steps.unshift(...leave(s), ...(up && !toHold.done(null, s) ? [toHold] : []));
      if (out && up) steps.push(...depart);
      if (inbound(s) && name === tr('落地後') && s.airport) steps.push(...toStand);
    }
    this.last = name;
    if (!steps.length) {
      const n = this.after(name);
      this.now = null;
      if (n) return this.lead(n);
      s.ui.objective();
      return led ? undefined : s.note(tr('這張檢查表已經完成'), false, 2200);
    }
    if (led) s.sound.beep(880, 0.25, 0.08);
    this.now = {
      key: 'list',
      k: 'list',
      top: -1,
      l: { id: 'list', name, steps },
      i: 0,
      m: {},
      at: null,
      end: tr`「${name}」完成`,
      name,
      t: 0,
      led,
    } as any;
    s.ui.objective();
  }
  /** Brings up the next checklist when the flight has come to it. The crew does its own lists, and a lesson or a challenge has its own steps. */
  follow() {
    const s = this.sim,
      f = s.f;
    if (!this.last || s.pilot.full || s.lesson || s.challenge || s.mission || this.trouble) return;
    if (this.now && !this.led) return;
    const O = s.sys.checklists().map((l) => l.name),
      i = O.indexOf(this.last);
    let to = -1;
    if (ground(s) && !inbound(s)) {
      if (!this.now && i < O.indexOf(tr('起飛前')) && f.engines.every((e) => e.run)) to = i + 1;
    } else to = O.indexOf(this.phase());
    if (to > i) this.lead(O[to], true);
  }
  /** The checklist that belongs to this part of the flight, from the climb to the stand. */
  phase() {
    const s = this.sim,
      f = s.f,
      T = f.type,
      p = s.plan?.phase;
    if (ground(s)) {
      if (!f.touch) return null;
      /* the report of the trip comes first */
      if (s.atStand() && f.gs < 0.3 && (s.reported || !(s.job || s.plan))) return T.prop ? tr('關車') : tr('停機');
      return f.gs < 15 && !s.atc.onRunway ? tr('落地後') : null;
    }
    const e = s.landEndAhead(),
      down = f.v[1] < -0.5;
    if (e && down && e.dist < (T.prop || T.heli ? 5000 : 12000) && (T.heli || e.dist < 7000 || f.ias < f.speeds().clean * 1.15))
      return tr('落地前');
    if (s.ap.appr || p === 'approach' || (p === 'descent' && f.altitude < 3350)) return tr('進場');
    if (p === 'cruise') return tr('巡航');
    /* not before there is speed enough to fly without flaps */
    return f.v[1] > 0 && f.agl > 270 && (T.heli || f.ias > f.stallSpeed(0) * 1.25) ? tr('起飛後') : null;
  }
  after(name: string) {
    const O = this.sim.sys.checklists().map((l) => l.name),
      i = O.indexOf(name),
      stop = O.indexOf(
        this.sim.f.type.prop ? tr('啟動發動機') : this.sim.f.type.turbo && !this.sim.f.type.light ? tr('滑行前') : tr('啟動後'),
      );
    return this.sim.f.onGround && i >= 0 && i < stop ? O[i + 1] : null;
  }
  /** While the AI flies it also works the switches, slowly enough to follow. */
  auto(dt: number) {
    const L = this.now,
      q = this.step;
    if (!q) return;
    if ((L as any).ai !== L.i) {
      (L as any).ai = L.i;
      L.t = 0;
    }
    L.t += dt;
    if (L.k === 'glide' && this.sim.f.type.heli && !q.sys && this.sink === null && !ground(this.sim)) {
      /* no engine left: the crew takes it down on the rotor */ const s = this.sim,
        w = L as any;
      s.pilot.stop();
      if (s.ap.on) s.ap.off();
      s.ap.thr = false;
      w.crew = true;
      w.hand = false;
      s.f.controls.throttle = 0;
      this.glide(38);
      return;
    }
    if (L.k !== 'list' && !q.sys && L.t > 15 && q.t === tr('先穩住飛機')) return this.next();
    if (q === divert) {
      const s = this.sim;
      if (L.t > 2 && !this.busy)
        return s.arr && s.plan && hyp(s.arr.x - s.f.p[0], s.arr.z - s.f.p[2]) < near(s)[0].d + 25000 ? this.next() : this.own();
      return;
    }
    if (
      (q === wheels || q === flaps) &&
      !(this.sim.ap.lat === 'LOC' && this.sim.landEndAhead()?.slope < 5 && this.sim.landEndAhead().dist < 7000)
    )
      return;
    if (q.sys && L.t > 4) {
      L.t = -20;
      q.help?.(this.sim);
    }
  }
  next() {
    const s = this.sim,
      L = this.now;
    if (!L) return;
    const old = this.step;
    L.i++;
    L.m = {};
    const q = this.step;
    if (!s.pilot.full || old?.help === demo) {
      if ((L as any).hand && !(q?.help === demo && s.pilot.full)) this.back(old?.help === demo);
    }
    s.sound.beep(880, 0.25, 0.08);
    if (!q) return this.finish();
    s.ui.objective();
  }
  help() {
    const s = this.sim,
      q = this.step,
      on = s.ap.on;
    if (!q?.help) return;
    if (s.paused) s.pause(false);
    q.help(s);
    if (!q.sys && q.help !== demo) {
      this.kept = this.now;
      this.keptAt = this.now.i;
    }
    if (!q.sys && !on && (s.ap.on || q.help === demo)) (this.now as any).hand = true;
    s.note(q.sys ? tr('教練幫你做好了') : tr('教練示範中，動搖桿就會還給你'), false, 2200);
    s.ui.sync();
  }
  skip() {
    const q = this.step;
    if (!q) return;
    if (q.sys && q.help) q.help(this.sim);
    this.next();
  }
  back(demoed: boolean) {
    const s = this.sim;
    if (s.pilot.full) s.pilot.stop();
    if (s.ap.on && ((this.now as any).hand || demoed)) {
      s.ap.off();
      s.ap.thr = false;
    }
    (this.now as any).hand = false;
    this.sink = null;
    if (!ground(s)) s.note(tr('換你操控'), false, 2200);
  }
  /** The flattest dry ground within reach of a helicopter coming down on its rotor. */
  flat() {
    const f = this.sim.f,
      w = f.world,
      far = Math.min(9000, f.agl * 3.6);
    let best = null,
      low = 1e9;
    for (let a = 0; a < 16; a++)
      for (const k of [0.15, 0.35, 0.55, 0.75, 1]) {
        const h = f.heading + (a / 16) * 6.2832,
          x = f.p[0] + Math.sin(h) * far * k,
          z = f.p[2] - Math.cos(h) * far * k,
          g = w.ground(x, z);
        if (f.p[1] - g < far * k * 0.24 + 60) continue;
        let rough = 0;
        for (let i = 0; i < 8; i++)
          for (const r of [260, 620]) {
            const u = x + Math.sin((i / 8) * 6.2832) * r,
              v = z - Math.cos((i / 8) * 6.2832) * r;
            rough += Math.min(60, Math.abs(w.ground(u, v) - g)) + (w.wet(u, v) ? 45 : 0);
          }
        if (w.wet(x, z)) rough += 300;
        rough += k * 14 + Math.min(a, 16 - a) * 1.5;
        if (rough < low) {
          low = rough;
          best = [x, z];
        }
      }
    return best;
  }
  /** The clearest strip straight ahead or a little to the side, for the last turn before the flare. */
  lane() {
    const f = this.sim.f,
      w = f.world;
    const d0 = this.sim.airport?.d as any,
      blocks = (d0?.solid ?? d0?.terminals ?? []).flat().filter(([u, v]) => hyp(u - f.p[0], v - f.p[2]) < 1500);
    let best = f.heading,
      low = 1e9;
    for (let i = -7; i <= 7; i++) {
      const h = f.heading + i * 0.2;
      let bad = Math.abs(i) * 3,
        last = null;
      for (let d = 200; d <= 1150; d += 50) {
        const x = f.p[0] + Math.sin(h) * d,
          z = f.p[2] - Math.cos(h) * d,
          g = w.ground(x, z);
        if (w.wet(x, z)) bad += 40;
        for (const [u, v] of blocks) if (hyp(u - x, v - z) < 120) bad += 30;
        if (last !== null) bad += Math.max(0, Math.abs(g - last) - 1) * 6;
        last = g;
      }
      if (bad < low) {
        low = bad;
        best = h;
      }
    }
    return best;
  }
  /** Best glide without an engine, held by the instructor. */
  glide(v: number) {
    const s = this.sim;
    if (s.ap.on) s.ap.off();
    s.ap.thr = false;
    if (this.sink === null) this.spot = this.way = null;
    this.sink = v;
  }
  /** The nearest airport whose runway is long enough. */
  async pick() {
    const s = this.sim,
      T = s.f.type,
      min = T.heli ? 100 : T.prop ? 600 : T.wide ? 2400 : 1700;
    for (const { a } of near(s)) {
      const d = await airportData(a.icao);
      if (d.ends.some((e) => e.len >= min)) return d;
    }
    return s.airport.d;
  }
  /** Chooses the landing direction into the wind and makes it the destination. */
  async aim() {
    const s = this.sim,
      d = await this.pick(),
      w = s.f.windNow ?? [0, 0, 0],
      e = [...d.ends]
        .filter((q) => q.len >= Math.max(...d.ends.map((k) => k.len)) * 0.8)
        .sort((p, q) => Math.sin(p.h) * w[0] - Math.cos(p.h) * w[2] - (Math.sin(q.h) * w[0] - Math.cos(q.h) * w[2]))[0];
    s.dest = d;
    s.arr = e;
    s.plan = null;
    return d;
  }
  async ok() {
    const s = this.sim,
      L = this.now;
    if (!L || this.busy) return;
    this.busy = true;
    try {
      await this.aim();
      L.i++;
      L.m = {};
      await s.travel('final', 15000);
      s.planDefault('final');
      s.live = true;
    } finally {
      this.busy = false;
    }
    s.ui.objective();
  }
  async own() {
    const s = this.sim;
    if (this.busy) return;
    this.busy = true;
    try {
      const d = await this.aim();
      s.planDefault('divert');
      s.ap.plan = s.plan;
      if (s.ap.on) {
        s.ap.lat = 'NAV';
        s.ap.managed = true;
      }
      s.note(tr`航路已改到${d.name ?? d.short}。地圖上的紫線就是方向`, false, 4000);
    } finally {
      this.busy = false;
    }
    this.next();
  }
  finish() {
    const s = this.sim,
      L = this.now;
    this.now = null;
    s.target = null;
    if (L.k === 'list') {
      const n = this.after(L.name);
      s.ui.objective();
      if (n) {
        s.note(L.end, false, 2600);
        return this.lead(n);
      }
      this.follow();
      if (this.now) return;
      const O = s.sys.checklists().map((l) => l.name),
        x = O[O.indexOf(L.name) + 1];
      return x && !s.pilot.full && !s.lesson && !s.challenge && !s.mission
        ? s.note(tr`「${L.name}」完成。時候到了會自動接著做「${x}」`, false, 4200)
        : s.note(L.end, false, 2600);
    }
    s.ui.objective();
    if (s.challenge || s.job || s.lesson || s.pilot.full || s.ui.sheetOpen || !ground(s)) return s.note(L.end, false, 5000);
    s.ui.fixed(L);
  }
  quit() {
    this.now = null;
    this.last = null;
    this.sim.target = null;
    this.sim.ui.objective();
  }
  /** A fault was repaired from the panel. */
  mended() {
    if (this.now && this.now.top >= 0 && PROCS[this.now.k].find(this.sim) < 0) {
      this.quit();
      this.sim.note(tr('故障已修好'), false, 1800);
    }
  }
}
