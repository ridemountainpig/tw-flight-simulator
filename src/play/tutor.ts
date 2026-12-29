// Teaching from the very start: two guided flights, each step with what to do, why, where, and an instructor who can do it for you.
import { DEG, KT, FT, clamp } from '../core/core';
import type { Sim } from '../main';
import type { Flight } from '../flight/physics';
import { LANG, tr } from '../core/lang';
const kt = (s: Sim) => s.f.ias / KT,
  agl = (s: Sim) => s.f.agl / FT,
  hold = (m, key: string, ok: boolean, need: number, s: Sim) => {
    m[key] = ok ? (m[key] ?? 0) + s.dt : 0;
    return m[key] > need;
  },
  now = (t: string) => tr`目前 ${t}`;
/** The words for a control: [on a computer, on a touch screen]. {name} in any text becomes one of these. */
const PHRASE = {
  pull: [tr('按住 <kbd>S</kbd> 拉起機頭'), tr('把搖桿往下拉，抬起機頭')],
  push: [tr('按住 <kbd>W</kbd> 推低機頭'), tr('把搖桿往上推，放低機頭')],
  left: [tr('按住 <kbd>A</kbd> 向左傾'), tr('把搖桿往左推')],
  right: [tr('按住 <kbd>D</kbd> 向右傾'), tr('把搖桿往右推')],
  rudL: [tr('按 <kbd>Q</kbd> '), tr('按「左舵」')],
  rudR: [tr('按 <kbd>E</kbd> '), tr('按「右舵」')],
  rud: [tr('<kbd>Q</kbd>、<kbd>E</kbd>'), tr('左舵、右舵')],
  photo: [tr('按 <kbd>O</kbd> 開啟拍照模式，'), tr('打開右上的選單，到「相機」按「拍照模式」，')],
  thrUp: [tr('按住 <kbd>Shift</kbd> 加推力'), tr('按住「推力 +」')],
  thrDown: [tr('按住 <kbd>F</kbd> 收推力'), tr('按住「推力 −」')],
  brake: [tr('按住 <kbd>空白鍵</kbd> 煞車'), tr('按住「煞車」')],
  park: [tr('按 <kbd>K</kbd> '), tr('按「停機煞車」')],
  flapDown: [tr('按 <kbd>X</kbd> '), tr('按「襟翼 +」')],
  flapUp: [tr('按 <kbd>Z</kbd> '), tr('按「襟翼 −」')],
  gear: [tr('按 <kbd>G</kbd> '), tr('按「起落架」')],
  ap: [tr('按 <kbd>T</kbd> '), tr('按「自動駕駛」')],
  arm: [tr('按 <kbd>I</kbd> '), tr('按「擾流板」')],
  appr: [tr('按 <kbd>L</kbd> '), tr('點面板上的 APPR')],
  pause: ['<kbd>P</kbd>', tr('右上的暫停圖示')],
  view: [tr('按 <kbd>C</kbd> '), tr('按右上的眼睛圖示')],
  look: [tr('按住滑鼠拖曳畫面'), tr('用手指拖曳畫面')],
  knob: [tr('滑鼠移上去轉滾輪'), tr('點一下旋鈕，再按加或減')],
  click: [tr('用滑鼠點一下'), tr('用手指點一下')],
  ring: [tr('黃框'), tr('黃框')],
  up: [tr('按 <kbd>4</kbd> '), tr('往下拖曳畫面，')],
  down: [tr('按 <kbd>5</kbd> '), tr('往上拖曳畫面，')],
  next: [tr('按 <kbd>Enter</kbd> 或「下一步」'), tr('按「下一步」')],
};
/** The same words in a helicopter, where they differ. */
const ROTOR = {
  pull: [tr('按住 <kbd>S</kbd> 把迴旋桿往後拉'), tr('把搖桿往下拉')],
  push: [tr('按住 <kbd>W</kbd> 把迴旋桿往前推'), tr('把搖桿往上推')],
  thrUp: [tr('按住 <kbd>Shift</kbd> 提起集體桿'), tr('按住「集體 +」')],
  thrDown: [tr('按住 <kbd>F</kbd> 放下集體桿'), tr('按住「集體 −」')],
  hover: [tr('按 <kbd>V</kbd> '), tr('按「懸停」')],
};
export const phrase = (t: number, touch: boolean, heli: boolean) => {
  const w = String(t ?? '').replace(/\{(\w+)\}/g, (m, k) => {
    const p = (heli && ROTOR[k]) || PHRASE[k];
    return p ? p[touch ? 1 : 0] : m;
  });
  return LANG === 'en' ? w.replace(/(^|[.!?] )([a-z])/g, (_, a, c) => a + c.toUpperCase()) : w; // a sentence may start with the words of a control
};

/** Lets the autopilot hold something while the learner watches; the next step gives the aircraft back. */
export const fly = (s, { hdg, alt, spd }: any = {}) => {
  const a = s.ap;
  if (hdg !== undefined) {
    a.lat = 'HDG';
    a.kept = true;
    a.sel.hdg = hdg;
  }
  if (alt !== undefined) {
    a.sel.alt = alt;
    a.vert = alt > s.f.altitude + 30 ? 'CLB' : alt < s.f.altitude - 30 ? 'DES' : 'ALT';
  }
  a.managed = false;
  a.sel.spd = spd ?? s.f.ias;
  a.engage();
  a.thr = true;
};
export const demo = (s: Sim) => s.pilot.begin();
/** Wheels up, but never from under an aircraft that still stands on them: then the instructor takes off first. */
const gearUp = (s: Sim) => {
  if (s.f.onGround) {
    (s.lesson.m as any).up = true;
    demo(s);
  } else s.f.controls.gear = false;
};
const S =
  (k: string, v = true) =>
  (s: Sim) =>
    (s.sys[k] = v);

/** Step: say the number of its recorded line when that is not its place, t title, how what to do, why, id control to ring, done test, live reading, help what the instructor does, ok a button for steps that are only read. */
const FIRST = [
  {
    t: tr('歡迎坐上機長座位'),
    how: tr('這是一架賽斯納 172 小飛機，停在台東機場的跑道上，還沒發動。每做完一步，卡片會自動換到下一步。{next}開始。'),
    why: tr('畫面上的黃框會指出要按的開關。找不到就按「在哪裡」，不會做就按「幫我做」。'),
    ok: tr('下一步'),
  },
  {
    t: tr('轉頭看看四周'),
    how: tr('{look}，左右各看一下。'),
    why: tr('開關分散在駕駛艙各處，要會轉頭才找得到。滾輪或兩指可以拉近。'),
    begin: (m, s: Sim) => (m.y = s.cams.yaw),
    done: (m, s: Sim) => {
      m.turn = Math.max(m.turn ?? 0, Math.abs(s.cams.yaw - (m.y ??= s.cams.yaw)), Math.abs(s.cams.tilt + 7) - 6);
      return m.turn > 18;
    },
    help: (s: Sim) => s.cams.look(4),
    touch: true,
  },
  {
    t: tr('打開主電源'),
    how: tr('{click}黃框裡紅色的開關。'),
    why: tr('電瓶供電給儀表和起動機。沒有它，什麼都不會動。'),
    id: 'bat',
    done: (m, s: Sim) => s.sys.bat,
    help: (s: Sim) => (s.sys.bat = s.sys.gen[0] = true),
  },
  {
    say: 5,
    t: tr('燃油選擇轉到 BOTH'),
    how: tr('往下看，{click}地板中間的旋鈕。'),
    why: tr('它決定用哪一邊油箱。轉到 OFF 時汽油過不來，發動機會熄火。'),
    id: 'fuel',
    done: (m, s: Sim) => s.sys.master[0],
    help: (s: Sim) => (s.sys.master[0] = true),
  },
  {
    say: 6,
    t: tr('混合比推到底'),
    how: tr('{click}紅色的拉桿。'),
    why: tr('它調整汽油和空氣的比例。推到底叫富油，起飛和降落都用這個位置；拉到底會熄火。'),
    id: 'mixture',
    done: (m, s: Sim) => s.sys.mixture > 0.9,
    help: S('mixture', 1 as any),
  },
  {
    say: 7,
    t: tr('啟動發動機'),
    how: tr('{click}點火鑰匙，螺旋槳會開始轉。'),
    why: tr('起動機先把發動機帶動，點著火以後它就自己運轉。'),
    id: 'start',
    done: (m, s: Sim) => s.f.engines[0].run && s.f.engines[0].n1 > 0.15,
    help: (s: Sim) => s.sys.startEngine(0),
  },
  {
    say: 3,
    t: tr('打開航電總開關'),
    how: tr('{click} AVIONICS 開關，兩個大螢幕會亮起來。'),
    why: tr('螢幕、無線電和導航都接在這個開關後面。啟動發動機時電壓會忽高忽低，所以等它轉穩了才開。'),
    id: 'avionics',
    done: (m, s: Sim) => s.sys.avionics,
    help: S('avionics'),
  },
  {
    say: 4,
    t: tr('認識主儀表'),
    how: tr('左邊數字是速度（節），右邊是高度（呎），中間藍色是天、棕色是地。{next}。'),
    why: tr('飛行時最常看的就是這三樣。畫面上方也有同樣的速度和高度，不必一直低頭。'),
    id: 'glass:主飛行',
    ok: tr('下一步'),
  },
  {
    t: tr('打開落地燈和頻閃燈'),
    how: tr('{click}黃框裡的開關，兩個都要開。'),
    why: tr('讓別人看見你。上跑道之前一定要打開。'),
    id: (s: Sim) => (s.sys.lights.landing ? 'strobe' : 'landing'),
    done: (m, s: Sim) => s.sys.lights.landing && s.sys.lights.strobe,
    help: (s: Sim) => (s.sys.lights.landing = s.sys.lights.strobe = s.sys.lights.beacon = s.sys.lights.nav = true),
  },
  {
    t: tr('放出一段襟翼'),
    how: tr('{flapDown}一次。'),
    why: tr('襟翼讓機翼更彎，速度比較慢就能離地。'),
    id: 'flaps',
    done: (m, s: Sim) => s.f.controls.flaps === 1,
    help: (s: Sim) => (s.f.controls.flaps = 1),
    at: 'runway',
  },
  {
    t: tr('放開停機煞車'),
    how: tr('{park}。'),
    why: tr('煞車拉著時輪子是鎖住的，推力再大也不會動。'),
    id: 'park',
    done: (m, s: Sim) => !s.f.controls.park,
    help: (s: Sim) => (s.f.controls.park = false),
  },
  {
    t: tr('油門推到底'),
    how: tr('{thrUp}，直到右邊的推力顯示 100%。'),
    why: tr('起飛要用全部的力量，盡快達到能飛的速度。'),
    id: 'throttle',
    done: (m, s: Sim) => s.f.controls.throttle > 0.95,
    live: (s: Sim) => now(`${Math.round(s.f.controls.throttle * 100)}%`),
    help: (s: Sim) => (s.f.controls.throttle = 1),
  },
  {
    t: tr('保持在跑道中線'),
    how: tr('用 {rud}修正方向，加速到 55 節。'),
    why: tr('螺旋槳會讓機頭往左偏，要輕輕踩一點右舵。'),
    done: (m, s: Sim) => kt(s) > 55 || !s.f.onGround,
    live: (s: Sim) => now(tr`${Math.round(kt(s))} 節，要到 55 節`),
    help: demo,
  },
  {
    t: tr('抬起機頭，離地'),
    how: tr('輕輕{pull}，看到地平線降到儀表板上緣就停住。'),
    why: tr('速度夠了，機翼的升力已經比飛機重。拉太多反而會慢下來。'),
    done: (m, s: Sim) => !s.f.onGround && s.f.agl > 8,
    live: (s: Sim) => now(tr`${Math.round(kt(s))} 節`),
    help: demo,
  },
  {
    t: tr('保持 65 到 90 節往上爬'),
    how: tr('太慢就{push}一點，太快就{pull}一點。爬到離地 500 呎。'),
    why: tr('速度是最重要的事。太慢會失速，太快就爬不高。'),
    done: (m, s: Sim) => agl(s) > 500 && kt(s) > 58,
    live: (s: Sim) => now(tr`${Math.round(kt(s))} 節，離地 ${Math.round(agl(s) / 10) * 10} 呎`),
    help: (s: Sim) => fly(s, { hdg: s.f.track, alt: 1700 * FT, spd: 39 }),
  },
  {
    t: tr('收起襟翼'),
    how: tr('{flapUp}一次。'),
    why: tr('離地以後不再需要它，收起來阻力比較小。'),
    id: 'flaps',
    done: (m, s: Sim) => s.f.controls.flaps === 0,
    help: (s: Sim) => (s.f.controls.flaps = 0),
  },
  {
    t: tr('爬到 1,500 呎'),
    how: tr('繼續保持同樣的姿態往上爬。'),
    why: tr('高一點比較安全，有問題時才有時間處理。'),
    done: (m, s: Sim) => s.f.altitude / FT > 1500,
    live: (s: Sim) => now(tr`${Math.round(s.f.altitude / FT / 10) * 10} 呎，${Math.round(kt(s))} 節`),
    help: (s: Sim) => fly(s, { hdg: s.f.track, alt: 1700 * FT, spd: 39 }),
  },
  {
    t: tr('改成平飛'),
    how: tr('{push}一點，再{thrDown}到 65% 左右，讓高度不再變化。維持 5 秒。'),
    why: tr('爬升用全油門，平飛只要一半多一點就夠。推力和機頭要一起調。'),
    done: (m, s: Sim) => hold(m, 'a', Math.abs(s.f.v[1]) < 1.8, 5, s),
    live: (s: Sim) => now(tr`${s.f.v[1] >= 0 ? tr('上升') : tr('下降')}每分鐘 ${Math.abs(Math.round((s.f.v[1] / FT) * 6) * 10)} 呎`),
    help: (s: Sim) => fly(s, { hdg: s.f.track, alt: s.f.altitude, spd: 50 }),
  },
  {
    t: tr('往右轉彎'),
    how: tr('{right}，傾斜到 20 度左右就放開，維持 5 秒。'),
    why: tr('飛機靠傾斜來轉彎。傾斜時機頭會往下掉，要稍微拉住。'),
    done: (m, s: Sim) => hold(m, 'a', s.f.bank / DEG > 10 && s.f.bank / DEG < 38, 5, s),
    live: (s: Sim) => now(tr`傾斜 ${Math.round(Math.abs(s.f.bank / DEG))} 度`),
    help: (s: Sim) => fly(s, { hdg: s.f.heading + 2.4, alt: s.f.altitude, spd: 50 }),
  },
  {
    t: tr('轉回水平'),
    how: tr('{left}，直到機翼變平，維持 3 秒。'),
    why: tr('放開搖桿不會自動回正，要自己往反方向帶回來。'),
    done: (m, s: Sim) => hold(m, 'a', Math.abs(s.f.bank) < 6 * DEG, 3, s),
    live: (s: Sim) => now(tr`傾斜 ${Math.round(Math.abs(s.f.bank / DEG))} 度`),
    help: (s: Sim) => fly(s, { hdg: s.f.heading, alt: s.f.altitude, spd: 50 }),
  },
  {
    t: tr('準備降落'),
    how: tr('你已經會爬升、平飛和轉彎了。按「帶我過去」，會直接到跑道前方 4 公里。'),
    why: tr('平常要繞一圈飛回來，大約 6 分鐘。這裡先跳過，直接練最重要的降落。'),
    ok: tr('帶我過去'),
    go: 'final',
  },
  {
    t: tr('襟翼全部放下'),
    how: tr('{flapDown}，直到顯示 30。'),
    why: tr('襟翼全放時可以飛得很慢，又看得到前面的跑道。'),
    id: 'flaps',
    begin: (m, s: Sim) => s.f.place([...s.f.p], s.f.heading, 36, -3 * DEG, { flaps: 1, throttle: 0.45 }),
    done: (m, s: Sim) => s.f.controls.flaps === 3,
    help: (s: Sim) => (s.f.controls.flaps = 3),
    at: 'final',
  },
  {
    t: tr('保持 60 到 75 節'),
    how: tr('太快就{thrDown}，太慢就{thrUp}。維持 3 秒。'),
    why: tr('太快會停不住，太慢會失速。整段降落都維持這個速度。'),
    done: (m, s: Sim) => hold(m, 'a', kt(s) > 57 && kt(s) < 78, 3, s),
    live: (s: Sim) => now(tr`${Math.round(kt(s))} 節`),
    id: 'throttle',
    help: demo,
  },
  {
    t: tr('看跑道左邊的四個燈'),
    how: tr('兩白兩紅就是剛好。全白是太高，全紅是太低。飛到離地 150 呎。'),
    why: tr('這組燈叫 PAPI，告訴你有沒有在 3 度的下滑道上。'),
    done: (m, s: Sim) => agl(s) < 150,
    live: (s: Sim) => {
      const e = s.landEndAhead();
      return e
        ? now(
            e.slope > 3.7
              ? tr('太高，收一點推力')
              : e.slope < 2.4
                ? tr('太低，加一點推力')
                : tr`剛好，離跑道 ${(e.dist / 1000).toFixed(1)} 公里`,
          )
        : now(tr`離地 ${Math.round(agl(s))} 呎`);
    },
    help: demo,
  },
  {
    t: tr('收油門，輕輕拉平'),
    how: tr('到跑道上方時{thrDown}到底，再輕輕{pull}，等主輪著地。'),
    why: tr('拉平讓下降慢下來，後面兩個主輪先著地才不會彈起來。'),
    done: (m, s: Sim) => !!s.f.touch,
    live: (s: Sim) => now(tr`離地 ${Math.round(agl(s))} 呎，${Math.round(kt(s))} 節`),
    help: demo,
  },
  {
    t: tr('煞車停下來'),
    how: tr('{brake}，用 {rud}保持在跑道上。'),
    why: tr('著地以後還有 50 多節，要慢慢減速，方向也要顧好。'),
    done: (m, s: Sim) => s.f.onGround && s.f.gs < 1.5,
    live: (s: Sim) => now(tr`${Math.round(s.f.gs / KT)} 節`),
    help: (s: Sim) => {
      s.f.controls.throttle = 0;
      s.f.controls.park = true;
    },
  },
];
const JET = [
  {
    t: tr('從一片漆黑開始'),
    how: tr('這是 A320，停在桃園機場的停機位，完全沒有電。我們會把它叫醒、飛起來，再讓它自動降落。{next}。'),
    why: tr('客機的開關很多，但順序很固定：先有電，再有氣，最後才發動。'),
    ok: tr('下一步'),
  },
  {
    t: tr('打開電瓶'),
    how: tr('{up}抬頭看頂板，{click}黃框裡的 BAT 1。'),
    why: tr('電瓶先喚醒最基本的系統。'),
    id: 'bat',
    done: (m, s: Sim) => s.sys.bat,
    help: S('bat'),
  },
  {
    t: tr('接上外部電源'),
    how: tr('{click} EXT PWR。'),
    why: tr('地面電源車供電，才不會把電瓶用完。按下去以後螢幕會亮。'),
    id: 'ext',
    done: (m, s: Sim) => s.sys.ac,
    help: S('ext'),
  },
  {
    t: tr('認識六個螢幕'),
    how: tr('最左邊是主飛行顯示，旁邊是導航圖，中間上面是發動機、下面是系統。{next}。'),
    why: tr('點一下螢幕可以靠近看，再點一下退回來。'),
    id: 'glass:主飛行',
    ok: tr('下一步'),
  },
  {
    t: tr('啟動慣性導航'),
    how: tr('在頂板左上角，{click}旋鈕轉到 NAV。'),
    why: tr('它感測飛機的每一個動作，算出位置和方向。'),
    id: 'irs',
    done: (m, s: Sim) => s.sys.irsOn,
    help: S('irsOn'),
  },
  {
    t: tr('打開 APU'),
    how: tr('{click} APU 的 MASTER SW。'),
    why: tr('APU 是機尾的小發動機，用來供應電和壓縮空氣。'),
    id: 'apuMaster',
    done: (m, s: Sim) => s.sys.apuMaster,
    help: S('apuMaster'),
  },
  {
    t: tr('啟動 APU'),
    how: tr('{click}下面的 START，等到 100%。'),
    why: tr('它要先轉到全速，才有足夠的空氣去帶動大發動機。'),
    id: 'apuStart',
    done: (m, s: Sim) => s.sys.apu > 0.95,
    live: (s: Sim) => (s.sys.apuStart ? now(`${Math.round(s.sys.apu * 100)}%`) : ''),
    help: (s: Sim) => (s.sys.apuMaster = s.sys.apuStart = true),
  },
  {
    t: tr('打開 APU 供氣'),
    how: tr('{click} APU BLEED。'),
    why: tr('把 APU 的壓縮空氣送到發動機的起動機。'),
    id: 'apuBleed',
    done: (m, s: Sim) => s.sys.apuBleed,
    help: S('apuBleed'),
  },
  {
    t: tr('打開燃油泵'),
    how: tr('{click}黃框，六個油泵會一起打開。'),
    why: tr('把油箱裡的油加壓送到發動機。'),
    id: 'pumps',
    done: (m, s: Sim) => s.sys.pumps.every(Boolean),
    help: (s: Sim) => s.sys.pumps.fill(true),
  },
  {
    t: tr('打開防撞燈和安全帶燈'),
    how: tr('{click}黃框裡的開關，兩個都要開。'),
    why: tr('防撞燈告訴地勤：發動機要轉了，請離遠一點。'),
    id: (s: Sim) => (s.sys.lights.beacon ? 'belts' : 'beacon'),
    done: (m, s: Sim) => s.sys.lights.beacon && s.sys.belts,
    help: (s: Sim) => (s.sys.lights.beacon = s.sys.lights.nav = s.sys.belts = true),
  },
  {
    t: tr('請拖車把飛機推出去'),
    how: tr('按卡片上的「請拖車」，接好以後{park}放開停機煞車。'),
    why: tr('客機機頭朝著航廈停，自己不能倒車，要靠拖車。'),
    id: (s: Sim) => (s.ground.push ? 'park' : null),
    extra: [
      tr('請拖車'),
      (s: Sim) => {
        if (!s.ground.push) s.ground.startPush(0);
      },
    ],
    done: (m, s: Sim) => (s.ground.push && !s.f.controls.park && s.ground.ready('tug') && s.f.gs > 0.3) || s.atc.state === 'pushed',
    live: (s: Sim) =>
      !s.ground.push ? '' : !s.ground.ready('tug') ? tr('拖車正在接上') : s.f.controls.park ? tr('拖車好了，請放開煞車') : tr('開始後推'),
    help: (s: Sim) => {
      if (!s.ground.push) s.ground.startPush(0);
      s.f.controls.park = false;
    },
  },
  {
    t: tr('啟動模式轉到 IGN/START'),
    how: tr('{down}看中央台，{click}中間的旋鈕。'),
    why: tr('讓發動機準備點火。'),
    id: 'mode',
    done: (m, s: Sim) => s.sys.mode === 1,
    help: S('mode', 1 as any),
  },
  {
    t: tr('啟動 1 號發動機'),
    how: tr('{click} ENG MASTER 1，等它點著，大約 15 秒。'),
    why: tr('壓縮空氣先帶動它，到一定轉速才噴油點火。'),
    id: 'master0',
    done: (m, s: Sim) => s.f.engines[0].run,
    live: (s: Sim) => now(`N2 ${Math.round(s.f.engines[0].n2 * 100)}%`),
    help: (s: Sim) => {
      if (!s.sys.master[0]) s.do('master', 0);
      else s.sys.startEngine(0);
    },
  },
  {
    t: tr('啟動 2 號發動機'),
    how: tr('{click} ENG MASTER 2。'),
    why: tr('一次只啟動一具，壓縮空氣才夠用。'),
    id: 'master1',
    done: (m, s: Sim) => s.f.engines[1].run,
    live: (s: Sim) => now(`N2 ${Math.round(s.f.engines[1].n2 * 100)}%`),
    help: (s: Sim) => {
      if (!s.sys.master[1]) s.do('master', 1);
      else s.sys.startEngine(1);
    },
  },
  {
    t: tr('啟動模式轉回 NORM'),
    how: tr('{click}同一個旋鈕。'),
    why: tr('兩具發動機都自己轉了，不需要再點火。'),
    id: 'mode',
    done: (m, s: Sim) => s.sys.mode === 0,
    help: S('mode', 0 as any),
  },
  {
    t: tr('關掉 APU'),
    how: tr('在頂板{click}黃框，先關 APU BLEED，再關 MASTER SW。'),
    why: tr('發動機已經能供電和供氣，不需要它了。'),
    id: (s: Sim) => (s.sys.apuBleed ? 'apuBleed' : 'apuMaster'),
    done: (m, s: Sim) => !s.sys.apuBleed && !s.sys.apuMaster,
    help: (s: Sim) => (s.sys.apuBleed = s.sys.apuMaster = false),
  },
  {
    t: tr('襟翼放到 2'),
    how: tr('{flapDown}兩次。'),
    why: tr('客機很重，沒有襟翼的話跑道會不夠長。'),
    id: 'flaps',
    done: (m, s: Sim) => s.f.controls.flaps === 2,
    live: (s: Sim) => now(tr`襟翼 ${s.f.type.flapName[s.f.controls.flaps]}`),
    help: (s: Sim) => (s.f.controls.flaps = 2),
  },
  {
    t: tr('預位擾流板和自動煞車'),
    how: tr('{arm}預位擾流板，再{click}中央儀表板的 MAX。'),
    why: tr('萬一起飛中止，它們會自動立起來並全力煞車。'),
    id: (s: Sim) => (s.f.controls.armed ? 'autobrake#MAX' : 'spoilers'),
    done: (m, s: Sim) => s.f.controls.armed && s.f.controls.auto === 3,
    help: (s: Sim) => {
      s.f.controls.armed = true;
      s.f.controls.auto = 3;
    },
  },
  {
    t: tr('到跑道去'),
    how: tr('按「直接到跑道」最快。想自己滑過去，就打開「塔台」要求滑行，跟著地上的箭頭走。'),
    why: tr('滑行速度保持在 15 節以內，轉彎時更慢。桃園機場很大，自己滑大約 6 分鐘。'),
    ok: tr('直接到跑道'),
    go: 'runway',
    done: (m, s: Sim) => s.atc.state === 'lineup',
  },
  {
    t: tr('放開煞車，推力全開'),
    how: tr('{park}放開煞車，然後{thrUp}到底。'),
    why: tr('起飛推力要一次推到位，方向用 {rud}保持。'),
    id: (s: Sim) => (s.f.controls.park ? 'park' : 'throttle'),
    done: (m, s: Sim) => !s.f.controls.park && s.f.controls.throttle > 0.93,
    live: (s: Sim) => now(`${Math.round(s.f.controls.throttle * 100)}%`),
    help: (s: Sim) => {
      s.f.controls.park = false;
      s.f.controls.throttle = 1;
    },
    at: 'runway',
  },
  {
    t: tr('保持中線，等待抬頭速度'),
    how: tr('用 {rud}保持在中線上。'),
    why: tr('過了 V1 就不能再停下來，一定要起飛。'),
    done: (m, s: Sim) => s.f.ias > s.f.speeds().vr || !s.f.onGround,
    live: (s: Sim) => now(tr`${Math.round(kt(s))} 節，${Math.round(s.f.speeds().vr / KT)} 節抬頭`),
    help: demo,
  },
  {
    t: tr('抬起機頭'),
    how: tr('慢慢{pull}，抬到 12 度左右。'),
    why: tr('拉太快機尾會擦到跑道。大約 3 秒抬到位就好。'),
    done: (m, s: Sim) => !s.f.onGround && s.f.agl > 15,
    live: (s: Sim) => now(tr`機頭 ${Math.round(s.f.pitch / DEG)} 度`),
    help: demo,
  },
  {
    t: tr('收起起落架'),
    how: tr('{gear}。'),
    why: tr('確定在上升就馬上收，阻力會少很多。'),
    id: 'gear',
    done: (m, s: Sim) => !s.f.controls.gear,
    help: gearUp,
  },
  {
    t: tr('打開自動駕駛'),
    how: tr('離地 200 呎以上，{ap}。'),
    why: tr('從這裡開始，飛機會照飛行計畫自己爬升和轉彎。'),
    id: 'ap',
    done: (m, s: Sim) => s.ap.on,
    live: (s: Sim) => now(tr`離地 ${Math.round(agl(s) / 10) * 10} 呎`),
    help: (s: Sim) => {
      if (s.f.agl > 62) s.do('ap');
      else demo(s);
    },
  },
  {
    t: tr('收起襟翼'),
    how: tr('速度超過 190 節以後，{flapUp}，直到顯示 0。'),
    why: tr('先加速再收，太早收會失速。自動駕駛會幫你保持姿態。'),
    id: 'flaps',
    done: (m, s: Sim) => s.f.controls.flaps === 0,
    live: (s: Sim) => now(tr`${Math.round(kt(s))} 節，襟翼 ${s.f.type.flapName[s.f.controls.flaps]}`),
    help: (s) => {
      s.lesson.m.tidy = true;
    },
  },
  {
    t: tr('認識自動駕駛面板'),
    how: tr('四個旋鈕由左到右：速度、航向、高度、升降率。{knob}就能改。{next}。'),
    why: tr('平常自動駕駛照航路飛。塔台要你改變高度或方向時，就用這些旋鈕。'),
    id: 'ap',
    ok: tr('下一步'),
  },
  {
    t: tr('跳到高雄附近'),
    how: tr('按「帶我過去」，直接到高雄機場跑道外 15 公里。'),
    why: tr('飛到高雄要 40 分鐘左右，這裡先跳過巡航。'),
    ok: tr('帶我過去'),
    go: 'approach',
  },
  {
    t: tr('讓飛機自己對準跑道'),
    how: tr('{appr}（在遮光罩的面板上）。'),
    why: tr('跑道會發出無線電波，飛機跟著它就能對準方向和下滑角度，這叫 ILS。'),
    id: 'appr',
    done: (m, s: Sim) => s.ap.gs || s.ap.appr,
    help: (s: Sim) => {
      if (!s.ap.gs && !s.ap.appr) s.do('appr');
    },
    at: 'approach',
  },
  {
    t: tr('等待對準跑道'),
    how: tr('看主飛行顯示的最上面，等 LOC 出現。'),
    why: tr('出現 LOC，就表示飛機已經抓到跑道的延長線，會自己保持左右對準。'),
    id: 'glass:主飛行',
    done: (m, s: Sim) => hold(m, 'a', s.ap.lat === 'LOC', 5, s),
    live: (s: Sim) => {
      const e = s.landEndAhead();
      return e ? now(tr`離跑道 ${(e.dist / 1000).toFixed(0)} 公里`) : '';
    },
    help: () => {},
  },
  {
    t: tr('放下起落架'),
    how: tr('{gear}，等三個綠燈亮。'),
    why: tr('要在離跑道 5 浬以前放好。它也會幫忙減速。'),
    id: 'gear',
    done: (m, s: Sim) => s.f.gear > 0.95,
    help: (s: Sim) => (s.f.controls.gear = true),
  },
  {
    t: tr('襟翼一段一段放到 FULL'),
    how: tr('速度低於上限再{flapDown}，直到顯示 FULL。'),
    why: tr('客機要慢到 140 節左右才能安全著陸。'),
    id: 'flaps',
    done: (m, s: Sim) => s.f.controls.flaps === 4,
    live: (s: Sim) => {
      const c = s.f.controls,
        n = Math.min(4, c.flaps + 1),
        l = s.f.type.flapSpeed[n];
      return now(
        tr`${Math.round(kt(s))} 節，${kt(s) < l ? tr`可以放 ${s.f.type.flapName[n]}` : tr`等低於 ${l} 節再放 ${s.f.type.flapName[n]}`}`,
      );
    },
    help: (s) => {
      s.lesson.m.dress = true;
    },
  },
  {
    t: tr('看它自動降落'),
    how: tr('什麼都不用按，看著跑道。'),
    why: tr('自動駕駛會在 30 呎左右拉平，自動推力會收油門。'),
    done: (m, s: Sim) => !!s.f.touch,
    live: (s: Sim) => now(tr`離地 ${Math.round(agl(s))} 呎`),
    help: () => {},
  },
  {
    t: tr('停下來，交還控制'),
    how: tr('等速度變慢，{ap}關掉自動駕駛，再{brake}。'),
    why: tr('自動煞車會先減速。離開跑道前要由你接手。'),
    done: (m, s: Sim) => s.f.onGround && s.f.gs < 2,
    live: (s: Sim) => now(tr`${Math.round(s.f.gs / KT)} 節`),
    help: (s: Sim) => {
      s.ap.off();
      s.ap.thr = false;
      s.f.controls.throttle = 0;
      s.f.controls.park = true;
    },
  },
];
/** Third course: the fighter, from start-up to afterburner climb, a roll, a hard turn and a landing. */
const roll = (s: Sim, m) => {
  m.r = (m.r ?? 0) + (s.f.w?.[2] ?? 0) * s.dt;
  return Math.abs(m.r);
};
const FIGHTER = [
  {
    t: tr('打開主電源'),
    how: tr('{click}左側面板的 MAIN PWR。'),
    why: tr('電瓶先供電給操縱電腦。F-16 是用電線控制的，沒有電就不能飛。'),
    id: 'bat',
    done: (m, s: Sim) => s.sys.bat,
    help: (s: Sim) => {
      s.sys.bat = true;
    },
  },
  {
    t: tr('打開航電'),
    how: tr('{click}右側面板的 MMC。'),
    why: tr('螢幕、抬頭顯示器和電腦都靠它。'),
    id: 'avionics',
    done: (m, s: Sim) => s.sys.avionics,
    help: S('avionics'),
  },
  {
    t: tr('關上座艙罩'),
    how: tr('{click}左邊牆上的 CANOPY 開關，切到 CLOSE。'),
    why: tr('座艙要關緊才能加壓。整片透明罩沒有框，看出去沒有死角。'),
    id: 'doors',
    done: (m, s: Sim) => s.sys.doors < 0.02,
    live: (s: Sim) => (s.sys.doorsWant === 0 ? tr('正在關閉') : ''),
    help: (s: Sim) => (s.sys.doorsWant = 0),
  },
  {
    t: tr('用 JFS 帶動發動機'),
    how: tr('{click}左側面板的 JFS，切到 START 2。'),
    why: tr('JFS 是一具小渦輪，先把發動機轉起來。'),
    id: 'jfs',
    done: (m, s: Sim) => (s.sys.starting[0] && s.f.engines[0].start > 0.47) || s.f.engines[0].run,
    live: (s: Sim) => now(tr`轉速 ${Math.round(s.f.engines[0].start * 43)}%，等到 20%`),
    help: (s: Sim) => {
      if (!s.sys.starting[0]) s.sys.startEngine(0);
    },
  },
  {
    t: tr('油門從 OFF 推到 IDLE'),
    how: tr('{click}油門旁的 OFF，切成 IDLE。'),
    why: tr('轉速夠了才噴油，不然溫度會太高。'),
    id: 'master0',
    done: (m, s: Sim) => s.f.engines[0].run,
    live: (s: Sim) => now(tr`溫度 ${Math.round(s.f.engines[0].egt)} 度`),
    help: (s: Sim) => {
      s.sys.master[0] = true;
      if (!s.f.engines[0].run) s.sys.starting[0] = true;
    },
  },
  {
    t: tr('座椅保險上膛'),
    how: tr('{click}座椅左前方的黃色把手，壓下去。'),
    why: tr('起飛前上膛，彈射座椅才有作用。'),
    id: 'seat',
    done: (m, s: Sim) => s.sys.seat,
    help: S('seat'),
  },
  {
    t: tr('到跑道去'),
    how: tr('按「直接到跑道」。'),
    why: tr('花蓮機場一邊是中央山脈，另一邊就是太平洋。'),
    ok: tr('直接到跑道'),
    go: 'runway',
    done: (m, s: Sim) => s.atc.state === 'lineup',
  },
  {
    t: tr('放開煞車，點燃後燃器'),
    how: tr('{park}放開煞車，然後{thrUp}到底。'),
    why: tr('油門過了 80% 會在排氣裡再噴油燃燒，推力多一半以上，油耗是平常的五倍。'),
    id: (s: Sim) => (s.f.controls.park ? 'park' : 'throttle'),
    done: (m, s: Sim) => !s.f.controls.park && s.f.engines[0].ab > 0.3,
    live: (s: Sim) => now(tr`油門 ${Math.round(s.f.controls.throttle * 100)}%`),
    help: (s: Sim) => {
      s.f.controls.park = false;
      s.f.controls.throttle = 1;
    },
    at: 'runway',
  },
  {
    t: tr('抬起機頭'),
    how: tr('看抬頭顯示器左邊的速度，到 140 節慢慢{pull}。'),
    why: tr('大約 10 秒就能離地。機頭抬到 10 度就好，太高噴嘴會碰到跑道。'),
    done: (m, s: Sim) => !s.f.onGround && s.f.agl > 12,
    live: (s: Sim) => now(tr`${Math.round(kt(s))} 節`),
    help: demo,
  },
  {
    t: tr('馬上收起落架'),
    how: tr('{gear}。'),
    why: tr('加速很快，超過 300 節還沒收好會損壞起落架門。'),
    id: 'gear',
    done: (m, s: Sim) => !s.f.controls.gear,
    help: gearUp,
  },
  {
    t: tr('大角度爬升到 10,000 呎'),
    how: tr('速度超過 350 節後{pull}，讓機頭抬到 40 度以上。'),
    why: tr('推力幾乎和機身一樣重，可以邊爬升邊保持速度。'),
    done: (m, s: Sim) => s.f.altitude / FT > 9500,
    live: (s: Sim) =>
      now(
        tr`${(Math.round(s.f.altitude / FT / 100) * 100).toLocaleString('en')} 呎，機頭 ${Math.round(s.f.pitch / DEG)} 度，${Math.round(kt(s))} 節`,
      ),
    help: (s: Sim) => {
      s.f.controls.throttle = 1;
      fly(s, { hdg: s.f.track, alt: 3200, spd: 190 });
    },
  },
  {
    t: tr('關掉後燃器'),
    how: tr('{thrDown}，讓油門退到 80% 以下。'),
    why: tr('開著後燃器，整箱油大約 7 分鐘就用完。'),
    id: 'throttle',
    done: (m, s: Sim) => s.f.engines[0].ab < 0.02 && s.f.controls.throttle < 0.81,
    live: (s: Sim) => now(tr`油門 ${Math.round(s.f.controls.throttle * 100)}%`),
    help: (s: Sim) => {
      s.ap.off();
      s.ap.thr = false;
      s.f.controls.throttle = 0.75;
    },
  },
  {
    t: tr('滾轉一圈'),
    how: tr('一直{left}，直到天空和海面轉完一圈。'),
    why: tr('它每秒可以轉超過 200 度。側桿幾乎不會動，電腦看的是你用多少力。'),
    begin: (m, s: Sim) => {
      m.r = 0;
      if (s.ap.on) {
        s.ap.off();
        s.ap.thr = false;
      }
    },
    done: (m, s: Sim) => roll(s, m) > 6.0,
    help: (s: Sim) => (s.show = () => [-1, 0]),
  },
  {
    t: tr('拉一個 5G 的急轉彎'),
    how: tr('先傾斜 70 度左右，再用力{pull}，維持 2 秒。'),
    why: tr('5G 時身體像有五倍重。電腦最多只讓你拉到安全的上限，所以可以放心拉到底。'),
    done: (m, s: Sim) => hold(m, 'g', s.f.nz > 4.5, 1.5, s),
    live: (s: Sim) => now(tr`${s.f.nz.toFixed(1)} G，速度 ${Math.round(kt(s))} 節`),
    help: (s: Sim) => {
      s.f.controls.throttle = 1;
      s.show = () => {
        const e = 72 * DEG - s.f.bank;
        return [Math.max(-1, Math.min(1, e * 1.5 - (s.f.w?.[2] ?? 0) * 0)), Math.abs(e) < 0.35 ? 1 : 0];
      };
    },
  },
  { t: tr('回來降落'), how: tr('按「帶我過去」，到跑道前 9 公里。'), why: tr('這裡先跳過返航。'), ok: tr('帶我過去'), go: 'final' },
  {
    t: tr('放起落架'),
    how: tr('{gear}，等三個綠燈亮。'),
    why: tr('襟翼會跟著起落架自動放下，不用自己管。'),
    id: 'gear',
    done: (m, s: Sim) => s.f.gear > 0.95,
    help: (s: Sim) => (s.f.controls.gear = true),
    begin: (m, s: Sim) => {
      s.f.controls.gear = false;
      s.f.gear = 0;
    },
    at: 'final',
  },
  {
    t: tr('用攻角進場'),
    how: tr('保持 150 到 180 節，讓抬頭顯示器上的圓圈（飛行方向）停在跑道頭。'),
    why: tr('圓圈指的就是飛機會到的地方。左邊的括號對準圓圈時，攻角是最好的 13 度。'),
    done: (m, s: Sim) => s.f.agl / FT < 250,
    live: (s: Sim) => now(tr`${Math.round(kt(s))} 節，攻角 ${(s.f.alpha / DEG).toFixed(0)} 度`),
    help: demo,
  },
  {
    t: tr('落地，機頭不要馬上放下'),
    how: tr('離地 20 呎{thrDown}，輕輕拉平。'),
    why: tr('F-16 沒有反推力。主輪著地後先讓機頭抬著幾秒，機身就是一面減速板。'),
    done: (m, s: Sim) => !!s.f.touch,
    live: (s: Sim) => now(tr`離地 ${Math.round(agl(s))} 呎`),
    help: demo,
  },
  {
    t: tr('停下來'),
    how: tr('{thrDown}到底，再{brake}。'),
    why: tr('跑道不到三公里，機頭抬幾秒就要放下來煞車，一直抬著會停不住。'),
    done: (m, s: Sim) => s.f.onGround && s.f.gs < 2,
    live: (s: Sim) => now(tr`${Math.round(s.f.gs / KT)} 節`),
    help: (s: Sim) => {
      s.pilot.full && s.pilot.stop();
      s.ap.off();
      s.ap.thr = false;
      s.f.controls.throttle = 0;
      s.f.controls.spoilers = 1;
      s.f.controls.park = true;
    },
  },
];
/** Fourth course: the helicopter, from a dark cockpit to a hover, a flight, and a landing on one spot. */
const turnTo = (e, f: Flight) => {
  const x = f.p[0] - e.x,
    z = f.p[2] - e.z,
    side = -x * e.f.dz + z * e.f.dx,
    off = Math.atan2(Math.sin(e.h - f.track), Math.cos(e.h - f.track));
  return (off - clamp(side * 0.004, -0.35, 0.35)) * 1.1;
};
const lead = (g) => (s) => {
    const m = s.lesson.m;
    m.guide = g;
    m.at = s.f.p[1];
    m.h = s.f.heading;
    s.f.controls.throttle = 0.5;
  },
  still = (o = {}) => ({ climb: 0, spd: 0, side: 0, bank: 0, own: true, ...o });
const HELI = [
  {
    t: tr('打開電瓶'),
    how: tr('抬頭看頂板，{click} BATT 1。'),
    why: tr('電瓶供電給儀表和 APU。直升機的開關大多在頭頂上。'),
    id: 'bat',
    done: (m, s: Sim) => s.sys.bat,
    help: S('bat'),
  },
  {
    t: tr('打開螢幕'),
    how: tr('{click}中央儀表板的 MFD PWR。'),
    why: tr('四個螢幕分別是姿態、發動機和地圖。機長坐在右邊，這點和客機相反。'),
    id: 'avionics',
    done: (m, s: Sim) => s.sys.avionics,
    help: S('avionics'),
  },
  {
    t: tr('啟動 APU'),
    how: tr('{click}頂板的 APU CONTR，等轉速到 100%。'),
    why: tr('APU 是機背上的小渦輪，它的壓縮空氣用來帶動發動機。'),
    id: 'apuStart',
    done: (m, s: Sim) => s.sys.apu > 0.95,
    live: (s: Sim) => now(`APU ${Math.round(s.sys.apu * 100)}%`),
    help: (s: Sim) => {
      s.sys.apuMaster = s.sys.apuStart = s.sys.apuBleed = true;
    },
  },
  {
    t: tr('按下 1 號起動鈕'),
    how: tr('{click} 1 號動力桿旁的 START。'),
    why: tr('先讓空氣把發動機轉起來，還沒有噴油。'),
    id: 'start0',
    done: (m, s: Sim) => s.sys.starting[0] || s.f.engines[0].run,
    help: (s: Sim) => s.do('starter', 0),
  },
  {
    t: tr('1 號動力桿推到 IDLE'),
    how: tr('{click} 1 號動力桿一次。'),
    why: tr('轉速夠了就噴油點火。旋翼會跟著慢慢轉起來。'),
    id: 'master0',
    done: (m, s: Sim) => s.f.engines[0].run,
    live: (s: Sim) => now(tr`溫度 ${Math.round(s.f.engines[0].egt)} 度`),
    help: (s: Sim) => {
      s.sys.master[0] = true;
      if (!s.f.engines[0].run) s.sys.starting[0] = true;
    },
  },
  {
    t: tr('啟動 2 號發動機'),
    how: tr('一樣先{click} 2 號 START，再{click} 2 號動力桿。'),
    why: tr('兩具發動機一起帶動同一組旋翼。壞了一具，另一具還能飛。'),
    id: (s: Sim) => (s.sys.starting[1] ? 'master1' : 'start1'),
    done: (m, s: Sim) => s.f.engines[1].run,
    live: (s: Sim) => now(tr`溫度 ${Math.round(s.f.engines[1].egt)} 度`),
    help: (s: Sim) => {
      s.do('starter', 1);
      s.sys.master[1] = true;
    },
  },
  {
    t: tr('兩支動力桿都推到 FLY'),
    how: tr('各{click}，等旋翼轉速到 100%。'),
    why: tr('飛行中旋翼永遠維持同樣的轉速。升力大小靠改變葉片角度，不是靠轉快轉慢。'),
    id: (s: Sim) => (s.sys.fly[0] ? 'master1' : 'master0'),
    done: (m, s: Sim) => s.sys.fly.every(Boolean) && s.f.nr > 0.97,
    live: (s: Sim) => now(tr`旋翼 ${Math.round(s.f.nr * 100)}%`),
    help: (s: Sim) => s.sys.fly.fill(true),
  },
  {
    t: tr('提起集體桿，離開地面'),
    how: tr('{thrUp}，輪子離地大約 5 公尺就放開。'),
    why: tr('集體桿讓四片葉片一起變斜，升力就變大。放開以後穩定系統會幫你保持高度。'),
    id: 'throttle',
    done: (m, s: Sim) => !s.f.onGround && s.f.agl > 3.5,
    live: (s: Sim) => now(tr`離地 ${s.f.agl.toFixed(1)} 公尺，扭力 ${Math.round(s.f.torque * 100)}%`),
    help: lead((s, m) => still({ climb: 1.4, hdg: m.h })),
  },
  {
    t: tr('停在空中 6 秒'),
    how: tr('什麼都不要按，讓它停住。'),
    why: tr('離地很近時，吹下來的空氣墊在機身底下，比較省力，這叫地面效應。'),
    done: (m, s: Sim) => hold(m, 'a', !s.f.onGround && s.f.gs < 2.5 && Math.abs(s.f.v[1]) < 0.9 && s.f.agl < 25, 6, s),
    live: (s: Sim) => now(tr`速度 ${Math.round(s.f.gs / KT)} 節，離地 ${s.f.agl.toFixed(1)} 公尺`),
    help: lead((s, m) => still({ climb: clamp((m.at - s.f.p[1]) * 0.6, -1, 1), hdg: m.h })),
  },
  {
    t: tr('原地轉 90 度'),
    how: tr('用 {rud}讓機頭轉向，轉到旁邊就放開。'),
    why: tr('踏板改變尾旋翼的力量。沒有尾旋翼的話，機身會往主旋翼的反方向一直轉。'),
    begin: (m, s: Sim) => {
      m.h0 = s.f.heading;
    },
    done: (m, s: Sim) => Math.abs(Math.atan2(Math.sin(s.f.heading - m.h0), Math.cos(s.f.heading - m.h0))) > 80 * DEG,
    live: (s) => {
      const m = s.lesson.m;
      return now(tr`轉了 ${Math.round(Math.abs(Math.atan2(Math.sin(s.f.heading - m.h0), Math.cos(s.f.heading - m.h0))) / DEG)} 度`);
    },
    help: lead((s, m) => still({ climb: clamp((m.at - s.f.p[1]) * 0.6, -1, 1), hdg: m.h0 + 1.6 })),
  },
  {
    t: tr('往前飛到 60 節'),
    how: tr('持續{push}讓它加速，再{thrUp}爬到離地 120 呎以上。放開就保持目前的速度。'),
    why: tr('旋翼往前傾，就會把機身往前拉。大約 20 節時會抖一下，之後旋翼吃到新鮮的空氣，突然變得很省力。'),
    id: 'throttle',
    done: (m, s: Sim) => kt(s) > 58 && agl(s) > 120,
    live: (s: Sim) => now(tr`${Math.round(kt(s))} 節，離地 ${Math.round(agl(s) / 10) * 10} 呎`),
    help: lead((s) => ({ climb: s.f.gs > 8 ? 4 : 1, spd: 36, bank: 0, own: true })),
  },
  {
    t: tr('轉彎'),
    how: tr('{left}或{right}，傾斜 15 到 30 度，轉過 60 度。'),
    why: tr('有速度以後就和飛機一樣，靠傾斜轉彎。放開以後會自己回到水平。'),
    begin: (m, s: Sim) => {
      m.h0 = s.f.heading;
    },
    done: (m, s: Sim) => Math.abs(Math.atan2(Math.sin(s.f.heading - m.h0), Math.cos(s.f.heading - m.h0))) > 58 * DEG,
    live: (s: Sim) => now(tr`傾斜 ${Math.round(Math.abs(s.f.bank) / DEG)} 度`),
    help: lead((s) => ({ climb: 1, spd: 36, bank: 0.35, own: true })),
  },
  {
    t: tr('試試自動懸停'),
    how: tr('{hover}，等它停下來。'),
    why: tr('黑鷹 M 型的飛行電腦會自己抬頭減速，最後停在空中。'),
    id: 'hover',
    done: (m, s: Sim) => s.f.gs < 3 && !s.f.onGround,
    live: (s: Sim) => now(tr`${Math.round(s.f.gs / KT)} 節`),
    help: (s: Sim) => {
      if (!s.hovering) s.do('hover');
    },
  },
  { t: tr('回機場'), how: tr('按「帶我過去」，到跑道前 4 公里。'), why: tr('這裡先跳過返航。'), ok: tr('帶我過去'), go: 'final' },
  {
    t: tr('一邊下降一邊減速'),
    how: tr('{thrDown}一點往下降，再輕輕{pull}減速。離地 30 公尺時，速度要低於 35 節。'),
    why: tr('不要又慢又快速下沉。旋翼會掉進自己吹下來的氣流，這叫渦環，提桿也沒有用。'),
    id: 'throttle',
    done: (m, s: Sim) => s.f.agl < 32 && s.f.gs < 19,
    live: (s: Sim) => {
      const e = s.landEndAhead?.();
      return now(
        tr`${Math.round(s.f.gs / KT)} 節，離地 ${Math.round(s.f.agl)} 公尺${e ? tr`，離跑道 ${(e.dist / 1000).toFixed(1)} 公里` : ''}`,
      );
    },
    help: lead((s) => {
      const e = s.landEndAhead?.(),
        d = e ? Math.max(0, e.dist + 120) : 0,
        v = Math.min(36, Math.max(6, d * 0.045 + 5)),
        want = Math.max(12, Math.min(d * 0.09, 300));
      return {
        climb: clamp((want - s.f.agl) * 0.25, -4, 2),
        spd: v,
        hdg: e?.end.h,
        bank: e ? clamp(turnTo(e.end, s.f), -0.3, 0.3) : 0,
        own: true,
      };
    }),
    at: 'final',
  },
  {
    t: tr('停住，再輕輕放下'),
    how: tr('先{hover}停在空中，再{thrDown}慢慢放到地面。'),
    why: tr('最後 5 公尺要慢。輪子碰地以後，集體桿要放到底，才不會又浮起來。'),
    id: 'throttle',
    done: (m, s: Sim) => s.f.onGround,
    live: (s: Sim) => now(tr`離地 ${s.f.agl.toFixed(1)} 公尺，每分鐘下降 ${Math.max(0, Math.round((-s.f.v[1] / FT) * 6) * 10)} 呎`),
    help: lead((s) => still({ climb: s.f.gs > 5 ? 0 : -Math.max(0.6, Math.min(2.5, s.f.agl * 0.3)) })),
  },
  {
    t: tr('集體桿放到底，拉上煞車'),
    how: tr('{thrDown}到底，再{park}拉上停機煞車。'),
    why: tr('這樣飛機的重量才會完全落在輪子上。'),
    id: (s: Sim) => (s.f.controls.throttle > 0.05 ? 'throttle' : 'park'),
    done: (m, s: Sim) => s.f.onGround && s.f.controls.throttle < 0.05 && s.f.controls.park,
    help: (s: Sim) => {
      s.f.controls.throttle = 0;
      s.f.controls.park = true;
    },
  },
];

/** What a step keeps doing after the instructor was asked. */
const keep = (s: Sim, m) => {
  const f = s.f,
    c = f.controls,
    V = f.type.flapSpeed;
  if (m.guide) {
    if (s.stick.on || s.hovering) {
      m.guide = null;
      if (!s.hovering) f.guide = null;
    } else f.guide = m.guide(s, m);
  }
  if (m.up && !f.onGround && f.agl > 15) c.gear = m.up = false;
  if (m.tidy && c.flaps && f.ias > f.stallSpeed(c.flaps - 1) * 1.22) c.flaps--;
  if (m.free && f.touch && f.gs < 25 && s.ap.on) s.do('apOff');
  if (m.dress && c.flaps < 4 && f.ias / KT < V[c.flaps + 1] - 2) c.flaps++;
};

export const COURSES = [
  {
    id: 't1',
    name: tr('第一次飛行'),
    type: 'C172',
    at: 'RCFN',
    start: 'runway',
    mins: 8,
    text: tr('完全沒飛過也可以。從打開電源開始，起飛、轉彎，再降落。'),
    steps: FIRST,
    begin: (s: Sim) => {
      const f = s.f;
      s.sys.reset(false);
      for (const e of f.engines) Object.assign(e, { run: false, n1: 0, n2: 0, egt: 30 });
      f.controls.flaps = f.flap = 0;
      f.controls.park = true;
      f.controls.throttle = 0;
    },
  },
  {
    id: 't2',
    name: tr('第一次開客機'),
    type: 'A320',
    at: 'RCTP',
    to: 'RCKH',
    start: 'cold',
    mins: 12,
    text: tr('從漆黑的駕駛艙開始，啟動 A320、起飛、打開自動駕駛，再自動降落。'),
    steps: JET,
  },
  {
    id: 't3',
    name: tr('第一次開戰鬥機'),
    type: 'F16',
    at: 'RCYU',
    start: 'cold',
    mins: 10,
    text: tr('坐進 F-16V，點燃後燃器起飛、滾轉、拉 5G 急轉彎，再回來降落。'),
    steps: FIGHTER,
  },
  {
    id: 't4',
    name: tr('第一次開直升機'),
    type: 'UH60',
    at: 'RCFN',
    start: 'cold',
    mins: 10,
    text: tr('坐進黑鷹的右座，把旋翼轉起來，垂直離地、停在空中、往前飛，再輕輕放回地面。'),
    steps: HELI,
  },
];
/** Extra words for the short lessons: control, reason and what the instructor does, by step. */
export const MORE = {
  l1: [
    ['', tr('小幅度地動，等飛機反應，再動下一次。'), (s: Sim) => fly(s, { hdg: s.f.track, alt: 3000 * FT, spd: 52 })],
    ['', tr('飛機靠傾斜來轉彎。'), (s: Sim) => fly(s, { hdg: s.f.heading + 2.4, alt: s.f.altitude, spd: 52 })],
    ['', tr('提早 10 度左右開始改平，才不會轉過頭。'), (s: Sim) => fly(s, { hdg: Math.PI / 2, alt: s.f.altitude, spd: 52 })],
    ['throttle', tr('爬升需要更多推力。'), (s: Sim) => fly(s, { hdg: s.f.track, alt: 3700 * FT, spd: 40 })],
    [
      'flaps',
      tr('襟翼的上限是 110 節，先減速再放。'),
      (s: Sim) => {
        s.ap.off();
        s.f.controls.throttle = 0.1;
        s.f.controls.flaps = 1;
      },
    ],
  ],
  l2: [
    [
      'flaps',
      tr('襟翼讓飛機用比較慢的速度離地。'),
      (s: Sim) => {
        s.f.controls.flaps = 1;
        s.f.controls.park = false;
      },
      (s: Sim) => (s.f.controls.flaps === 1 ? 'park' : 'flaps'),
    ],
    ['throttle', tr('螺旋槳會讓機頭往左偏，要踩一點右舵。'), demo],
    ['', tr('拉太多會失速，輕輕帶起來就好。'), demo],
    ['', tr('速度太慢就放低機頭。'), (s: Sim) => fly(s, { hdg: s.f.track, alt: s.f.altitude + 500, spd: 39 })],
    ['flaps', tr('離地以後收起來，阻力比較小。'), (s: Sim) => (s.f.controls.flaps = 0)],
  ],
  l3: [
    ['flaps', tr('襟翼全放時能飛得慢，也看得到跑道。'), (s: Sim) => (s.f.controls.flaps = 3)],
    ['', tr('全白是太高，全紅是太低。'), demo],
    ['throttle', tr('拉平讓下降慢下來。'), demo],
    [
      '',
      tr('一邊煞車，一邊用左右舵保持方向。'),
      (s: Sim) => {
        s.f.controls.throttle = 0;
        s.f.controls.park = true;
      },
    ],
  ],
  l4: [
    ['bat', tr('電瓶先喚醒最基本的系統。'), S('bat')],
    ['ext', tr('地面電源讓螢幕亮起來。'), S('ext')],
    ['irs', tr('讓飛機知道自己的位置和方向。'), S('irsOn')],
    [
      'apuMaster',
      tr('APU 供應電和壓縮空氣。'),
      (s: Sim) => (s.sys.apuMaster = s.sys.apuStart = true),
      (s: Sim) => (s.sys.apuMaster ? 'apuStart' : 'apuMaster'),
    ],
    ['apuBleed', tr('壓縮空氣用來帶動發動機。'), S('apuBleed')],
    ['pumps', tr('把油加壓送到發動機。'), (s: Sim) => s.sys.pumps.fill(true)],
    ['mode', tr('讓發動機準備點火。'), S('mode', 1 as any)],
    ['master0', tr('先轉動，再噴油點火。'), (s) => s.sys.startEngine(0, (s.sys.master[0] = true))],
    ['master1', tr('一次只啟動一具。'), (s) => s.sys.startEngine(1, (s.sys.master[1] = true))],
  ],
  l5: [
    [
      'ap',
      tr('自動駕駛會保持高度和方向。'),
      (s: Sim) => {
        if (!s.ap.on) s.do('ap');
      },
    ],
    [
      'appr',
      tr('飛機會跟著跑道發出的電波對準。'),
      (s: Sim) => {
        if (!s.ap.gs && !s.ap.appr) s.do('appr');
      },
    ],
    ['glass:主飛行', tr('最上面一行是自動駕駛目前的模式。'), () => {}],
    [
      'gear',
      tr('低於上限速度才能放襟翼。'),
      (s) => {
        s.f.controls.gear = true;
        s.lesson.m.dress = true;
      },
      (s: Sim) => (s.f.controls.gear ? 'flaps' : 'gear'),
    ],
    ['', tr('自動駕駛會自己拉平。'), (s) => (s.lesson.m.free = true)],
  ],
  l6: [
    ['', tr('踩住比較有力那一側的舵，把機頭拉回來。'), (s: Sim) => fly(s, { hdg: s.f.heading, alt: s.f.altitude })],
    ['master0', tr('切斷燃油，避免起火。'), (s: Sim) => (s.sys.master[0] = false)],
    ['gear', tr('單發阻力大，不要太早放。'), (s: Sim) => (s.f.controls.gear = true)],
    ['', tr('落地後推力只有一側，方向要顧好。'), demo],
  ],
};

/** Runs a lesson: shows each step, checks when it is done, and can do it for the person. */
export class Tutor {
  sim: Sim;
  was: any;
  busy: boolean;
  constructor(sim: Sim) {
    this.sim = sim;
  }
  get L() {
    return this.sim.lesson;
  }
  /** The step being taught, in one shape for courses and lessons alike. */
  get step() {
    const L = this.L,
      q = L?.l.steps[L.i];
    if (!q) return null;
    if (!Array.isArray(q)) return q;
    const x = MORE[L.l.id]?.[L.i] ?? [];
    return { how: q[0], done: q[1], id: x[3] ?? (x[0] || null), why: x[1], help: x[2] };
  }
  id(q = this.step) {
    return typeof q?.id === 'function' ? q.id(this.sim) : (q?.id ?? null);
  }
  /** Called while flying. Returns true when a step was finished. */
  run(dt: number) {
    const s = this.sim,
      L = this.L,
      q = this.step;
    if (!q) return;
    s.dt = dt;
    if (L.at !== L.i) {
      L.at = L.i;
      L.m = {};
      q.begin?.(L.m, s);
      this.point(q);
    }
    keep(s, L.m);
    const id = this.id(q);
    if (id !== this.was) this.point(q);
    if (!q.done || !q.done(L.m, s)) return;
    this.next();
  }
  /** Rings the control of this step, and turns the head to it when it is out of sight. */
  point(q = this.step, turn = false) {
    const s = this.sim,
      id = this.id(q);
    this.was = id;
    (s.target as any) = id ? { id } : null;
    if (id) s.quadrant?.mark(id, true);
    if (id && (turn || (s.f.onGround && s.f.gs < 2 && s.cams.view === 'cockpit'))) s.gazeAt(id);
  }
  next() {
    const s = this.sim,
      L = this.L;
    if (!L) return;
    s.show = null;
    if ((L.m as any).guide) {
      s.f.guide = null;
      s.f.controls.throttle = s.f.onGround ? s.f.controls.throttle : 0.5;
    }
    const old = this.step;
    L.i++;
    L.m = {};
    const q = this.step,
      held = s.pilot.full || L.hand;
    if (held && !(q?.help === demo && old?.help === demo && s.pilot.full)) this.back(old?.help === demo);
    s.sound.beep(880, 0.25, 0.08);
    s.coach.step(L.l.id, q?.say ?? L.i, !q);
    if (!q) {
      s.target = null;
      s.finishLesson();
    }
    s.ui.objective();
  }
  /** The learner has the aircraft again. */
  back(demoed: boolean) {
    const s = this.sim,
      L = this.L;
    if (s.pilot.full) s.pilot.stop();
    if (s.ap.on && (L.hand || demoed)) {
      s.ap.off();
      s.ap.thr = false;
    }
    L.hand = false;
    if (s.f.touch && s.f.onGround) s.f.controls.throttle = 0;
    if (!s.f.onGround) s.note(tr('換你操控'), false, 2200);
  }
  help() {
    const s = this.sim,
      L = this.L,
      q = this.step;
    if (!q?.help) return;
    const on = s.ap.on;
    if (s.paused) s.pause(false);
    q.help(s);
    if (!on && s.ap.on && L.l.id !== 't2' && L.l.id !== 'l5') L.hand = true;
    s.note(q.help === demo || L.hand || (L.m as any)?.guide ? tr('教練示範中，動搖桿就會還給你') : tr('教練幫你做好了'), false, 2200);
    s.ui.sync();
  }
  /** Moves to another part of the flight, with a plan to follow there. */
  async jump(to) {
    const s = this.sim;
    if (!s.dest && to === 'final') {
      s.dest = s.airport.d;
      s.arr ??= s.dep;
    }
    await s.travel(to, 15000);
    if (to === 'final' && !s.plan) s.planDefault('final');
  }
  /** For steps that are only read, or that jump ahead. */
  async ok() {
    const s = this.sim,
      L = this.L,
      q = this.step;
    if (!q?.ok || this.busy) return;
    if (q.go) {
      this.busy = true;
      try {
        L.i++;
        L.m = {};
        await this.jump(q.go);
        if (q.go === 'runway') {
          s.f.controls.auto = 3;
          s.f.controls.armed = !s.f.type.prop;
        }
        s.coach.step(L.l.id, this.step?.say ?? L.i, false);
        s.ui.objective();
      } finally {
        this.busy = false;
      }
      return;
    }
    this.next();
  }
  skip(): void {
    const s = this.sim,
      q = this.step;
    if (!q) return;
    if (q.ok) return this.ok() as any;
    if (q.go || !this.L) return;
    if (q.help && q.help !== demo) {
      q.help(s);
      s.sys.settle();
    }
    this.next();
  }
  /** After a crash: the last point of the course that can be flown again from there. */
  checkpoint() {
    const L = this.L;
    if (!L) return null;
    for (let i = L.i; i >= 0; i--) if (L.l.steps[i]?.at) return { i, at: L.l.steps[i].at };
    return null;
  }
  async again() {
    const s = this.sim,
      L = this.L,
      c = this.checkpoint();
    if (!c) return;
    L.i = c.i;
    L.m = {};
    L.at = null;
    L.hand = false;
    await this.jump(c.at);
    s.live = true;
    s.pause(false);
    s.coach.step(L.l.id, this.step?.say ?? L.i, false);
    s.ui.objective();
  }
}
