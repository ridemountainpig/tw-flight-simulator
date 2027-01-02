// Says in words what is wrong, why it happens and what to do about it, so that nobody is left stuck.
import { DEG, KT, FT } from '../core/core';
import { mapped } from '../world/terrain';
import type { Sim } from '../main';
import type { Flight } from '../flight/physics';
import { tr } from '../core/lang';
const kts = (v: number) => Math.round(v / KT);
/** What stops an engine from starting: [reason, control to look at, how to put it right]. */
export function dead(s: Sim) {
  const f = s.f,
    y = s.sys,
    T = f.type;
  if (f.fuel <= 0) return [tr('油箱已經空了'), 'fuel', () => (f.fuel = T.fuelMax * 0.4), tr('用上方「飛機」的「重量」面板加油')];
  if (T.prop) {
    if (!y.bat)
      return [
        tr('主電源沒有打開，起動機沒有電'),
        'bat',
        () => {
          y.bat = true;
          y.gen[0] = true;
        },
        tr('打開紅色的 MASTER BAT'),
      ];
    if (!y.master[0]) return [tr('燃油選擇閥在 OFF，汽油到不了發動機'), 'fuel', () => (y.master[0] = true), tr('把燃油選擇轉到 BOTH')];
    if (y.mixture < 0.2) return [tr('混合比拉到底，沒有燃油進汽缸'), 'mixture', () => (y.mixture = 1), tr('把紅色的混合比桿推到底')];
    return [tr('點火鑰匙還沒轉到 START'), 'start', () => y.startEngine(0), tr('點一下點火鑰匙')];
  }
  if (T.piston) {
    if (!y.bat) return [tr('主電瓶沒有打開，起動機沒有電'), 'bat', () => (y.bat = true), tr('打開儀表柱上紅色的 MASTER BATTERY')];
    if (f.engines[0].fail) return [tr('發動機故障了'), 'master0', null, tr('到上方「飛機」的「故障」面板可以修好')];
    if (!y.pumps[0]) return [tr('燃油閥關著，汽油到不了發動機'), 'pumps', () => y.pumps.fill(true), tr('打開座椅中間的 FUEL VALVE')];
    if (!y.master[0]) return [tr('混合比拉到底，沒有燃油進汽缸'), 'master0', () => (y.master[0] = true), tr('把 MIXTURE 推到底')];
    if (!y.starting[0]) return [tr('點火鑰匙還沒轉到 START'), 'start0', () => y.startEngine(0), tr('點一下點火鑰匙')];
    return [tr('發動機正在啟動'), 'start0', null, tr('等幾秒')];
  }
  if (T.heli) {
    if (!y.bat) return [tr('電瓶沒有打開，沒有電可以啟動'), 'bat', () => (y.bat = true), tr('到頂板打開 BATT')];
    const i = f.engines.findIndex((e) => !e.run && !e.fail);
    if (i < 0) return [tr('兩具發動機都故障了'), 'master0', null, tr('到上方「飛機」的「故障」面板可以修好')];
    if (!y.air)
      return y.apuStart
        ? [tr('APU 還在啟動，起動機要靠它的壓縮空氣'), 'apuStart', null, tr('等 APU 到 100%，大約 20 秒')]
        : [
            tr('沒有壓縮空氣可以轉動發動機，要先啟動 APU'),
            'apuStart',
            () => (y.apuMaster = y.apuStart = y.apuBleed = true),
            tr('到頂板把 APU CONTROL 打開'),
          ];
    if (!y.starting[i])
      return [
        tr`還沒有按 ${i + 1} 號發動機的起動鈕`,
        'start' + i,
        () => {
          y.apuBleed = true;
          y.startEngine(i);
        },
        tr`按下 ${i + 1} 號動力桿上的起動鈕`,
      ];
    if (!y.master[i]) return [tr`${i + 1} 號動力桿還在 OFF，沒有燃油`, 'master' + i, () => (y.master[i] = true), tr('把動力桿推到 IDLE')];
    return [tr`${i + 1} 號發動機正在啟動`, 'master' + i, null, tr('等轉速穩定，大約 15 秒')];
  }
  if (T.mil) {
    if (!y.bat) return [tr('主電源沒有打開，沒有電可以啟動'), 'bat', () => (y.bat = true), tr('把左側面板的 MAIN PWR 打開')];
    const i = f.engines.findIndex((e) => !e.run && !e.fail),
      n = f.n > 1 ? tr`${i + 1} 號` : '',
      J = T.id === 'M2000' ? 'STARTER' : 'JFS';
    if (i < 0) return [tr('發動機故障了'), 'master0', null, tr('到上方「飛機」的「故障」面板可以修好')];
    if (!y.starting[i])
      return [tr`還沒有用起動機帶動${n}發動機`, i ? 'start' + i : 'jfs', () => y.startEngine(i), tr`按下左側面板的${n} ${J}`];
    if (!y.master[i]) return [tr`${n}油門還在 OFF，沒有燃油`, 'master' + i, () => (y.master[i] = true), tr`把${n}油門推到 IDLE`];
    return [tr`${n}發動機正在啟動`, 'master' + i, null, tr('等轉速穩定，大約 15 秒')];
  }
  if (T.turbo && !T.light) {
    if (!y.dc) return [tr('電瓶沒有打開，起動機是電動的'), 'bat', () => (y.bat = true), tr('到頂板打開 BAT')];
    const i = [1, 0].find((k) => !f.engines[k].run && !f.engines[k].fail);
    if (i === undefined) return [tr('發動機故障了'), 'master0', null, tr('到上方「飛機」的「故障」面板可以修好')];
    if (!y.mode) return [tr('ENG START 旋鈕還在 OFF'), 'mode', () => (y.mode = 1), tr('把頂板的 ENG START 轉到 START A&B')];
    if (!y.starting[i]) return [tr`還沒有按 ${i + 1} 號發動機的起動鈕`, 'start' + i, () => y.startEngine(i), tr`按下頂板的 START ${i + 1}`];
    if (!y.master[i])
      return [tr`${i + 1} 號條件桿還在 FUEL SO，沒有燃油`, 'master' + i, () => (y.master[i] = true), tr`把 ${i + 1} 號條件桿推到 FTR`];
    return [tr`${i + 1} 號發動機正在啟動`, 'master' + i, null, tr('等轉速穩定，大約 15 秒')];
  }
  if (!y.dc) return [tr('電瓶沒有打開，整架飛機都沒有電'), 'bat', () => (y.bat = true), tr('到頂板打開電瓶')];
  if (!y.air) {
    if (y.apu < 0.95)
      return y.apuMaster && y.apuStart
        ? [tr('APU 還在啟動，起動機要靠它的壓縮空氣'), 'apuStart', null, tr('等 APU 到 100%，大約 20 秒')]
        : [
            tr('沒有壓縮空氣可以轉動發動機，要先啟動 APU'),
            y.apuMaster ? 'apuStart' : 'apuMaster',
            () => (y.apuMaster = y.apuStart = true),
            tr('到頂板打開 APU，再按 START'),
          ];
    return [tr('APU 供氣沒有打開，空氣到不了發動機'), 'apuBleed', () => (y.apuBleed = true), tr('到頂板按下 APU BLEED')];
  }
  if (T.light) {
    const i = [1, 0].find((k) => !f.engines[k].run && !f.engines[k].fail);
    if (i === undefined) return [tr('發動機故障了'), 'master0', null, tr('到上方「飛機」的「故障」面板可以修好')];
    if (!y.starting[i]) return [tr`還沒有按 ${i + 1} 號發動機的起動鈕`, 'start' + i, () => y.startEngine(i), tr`按下 ${i + 1} 號的 START`];
    if (!y.master[i])
      return [
        tr`${i + 1} 號發動機還沒有供油`,
        'master' + i,
        () => (y.master[i] = true),
        T.turbo ? tr`把 ${i + 1} 號條件桿推到 LOW IDLE` : tr`把 ${i + 1} 號發動機切到 RUN`,
      ];
    return [tr`${i + 1} 號發動機正在啟動`, 'master' + i, null, tr('等轉速穩定，大約 15 秒')];
  }
  const i = f.engines.findIndex((e) => !e.run && !e.fail);
  if (i < 0) return [tr('發動機故障了'), 'master0', null, tr('到上方「飛機」的「故障」面板可以修好')];
  if (y.starting[i]) return [tr`${i + 1} 號發動機正在啟動`, 'master' + i, null, tr('等轉速穩定，大約 15 秒')];
  if (y.mode !== 1) return [tr('發動機啟動模式還在 NORM'), 'mode', () => (y.mode = 1), tr('把啟動模式轉到啟動位置')];
  return [
    tr`${i + 1} 號發動機的燃油開關沒有打開`,
    'master' + i,
    () => {
      y.master[i] = true;
      y.startEngine(i);
    },
    tr`打開 ${i + 1} 號發動機的燃油開關`,
  ];
}

/** Every rule: key, how serious (3 danger, 2 wrong, 1 hint), seconds it must last, and a test that returns
 *  { t: what, why, fix, id: control, help: [button, action], say: recorded line } or nothing. */
const RULES = [
  [
    'paused',
    1,
    1.5,
    (s: Sim) =>
      s.paused &&
      !s.ui.sheetOpen && {
        t: tr('現在是暫停'),
        why: tr('時間停住了，所以飛機不會動。視角和開關仍然可以操作。'),
        fix: tr('按 {pause} 繼續。'),
        help: [tr('繼續飛行'), () => s.pause(false)],
      },
  ],
  [
    'terrain',
    3,
    0.1,
    (s: Sim) =>
      s.warn === 'PULL UP' && {
        t: tr('拉起機頭！前面是地面'),
        why: tr('照現在的方向，再過幾秒就會撞到地形。'),
        fix: tr('{thrUp}到底，同時{pull}，先爬高再說。'),
      },
  ],
  [
    'fire',
    3,
    0.5,
    (s: Sim, f: Flight) => {
      const i = f.engines.findIndex((e) => e.fire);
      return (
        i >= 0 && {
          t: f.n > 1 ? tr`${i + 1} 號發動機起火` : tr('發動機起火'),
          why: tr('發動機溫度過高，火勢會沿著油路蔓延。'),
          fix: f.type.mil
            ? tr('把油門拉到 OFF 切斷燃油，然後滑翔到最近的機場。')
            : f.type.piston
              ? f.onGround
                ? tr('停下飛機，切斷燃油。')
                : tr('切斷燃油，然後滑翔到最近的平地或機場。')
              : tr('收油門、關掉它的燃油開關，再按滅火手柄。'),
          id: 'master' + i,
          help: [
            tr('幫我滅火'),
            () => {
              s.sys.master[i] = false;
              s.sys.fired[i] = true;
            },
          ],
          say: f.type.mil ? 'b.warning' : f.type.piston ? '' : 'w.fire',
        }
      );
    },
  ],
  [
    'stall',
    3,
    0.2,
    (s: Sim, f: Flight) =>
      s.warn === 'STALL' && {
        t: tr('快要失速了'),
        why: tr`現在 ${kts(f.ias)} 節，低於 ${kts(f.stallSpeed() * 1.05)} 節機翼就撐不住飛機。`,
        fix: tr('先{push}，再{thrUp}。速度回來之前不要拉。'),
        id: 'throttle',
      },
  ],
  [
    'bank',
    3,
    0.6,
    (s: Sim, f: Flight) =>
      !f.onGround &&
      !f.type.mil &&
      f.agl > 20 &&
      Math.abs(f.bank) > (f.type.prop ? 55 : 45) * DEG && {
        t: tr`坡度太大，${Math.round(Math.abs(f.bank / DEG))} 度`,
        why: tr('傾斜太多時升力不夠，機頭會往下掉。'),
        fix: f.bank > 0 ? tr('{left}，把機翼轉回水平。') : tr('{right}，把機翼轉回水平。'),
      },
  ],
  [
    'flapfast',
    3,
    0.8,
    (s: Sim, f: Flight) => {
      const T = f.type,
        n = Math.round(f.flap),
        lim = T.flapSpeed[n];
      return (
        !f.onGround &&
        n > 0 &&
        f.ias / KT > lim + 4 && {
          t: tr('襟翼放著，速度太快'),
          why: tr`襟翼 ${T.flapName[n]} 最多只能飛 ${lim} 節，現在 ${kts(f.ias)} 節，會折斷襟翼。`,
          fix: tr('{thrDown}減速，或{flapUp}收一段襟翼。'),
          id: 'flaps',
          help: [tr('收一段襟翼'), () => s.do('flapsUp')],
          say: 'w.fast',
        }
      );
    },
  ],
  [
    'fast',
    3,
    0.8,
    (s: Sim, f: Flight) =>
      f.ias / KT > f.type.vmo + 3 && {
        t: tr('超過最高速度'),
        why: tr`這架飛機的上限是 ${f.type.vmo} 節，再快機體會解體。`,
        fix: tr('{thrDown}，並{pull}讓機頭抬高一點。'),
        id: 'throttle',
        help: [
          tr('收油門'),
          () => {
            s.ap.thr = false;
            f.controls.throttle = 0.15;
          },
        ],
        say: 'w.fast',
      },
  ],
  [
    'gear',
    3,
    0.3,
    (s: Sim) =>
      s.warn === 'GEAR' && {
        t: tr('起落架還沒放下'),
        why: tr('已經很低了，這樣會用機腹著地。'),
        fix: tr('{gear}放下起落架，要等大約 10 秒。'),
        id: 'gear',
        help: [tr('放下起落架'), () => (s.f.controls.gear = true)],
      },
  ],
  [
    'noflap',
    2,
    2,
    (s, f, c) => {
      const T = f.type,
        n = T.flapName.length - 1;
      if (
        T.mil ||
        f.onGround ||
        s.ap.appr ||
        f.v[1] > -1 ||
        c.throttle > 0.8 ||
        f.agl > (T.prop ? 90 : 230) ||
        c.flaps >= (T.prop ? 1 : n - 1) ||
        f.engines.some((e) => !e.run)
      )
        return;
      const e = s.landEndAhead();
      return (
        e &&
        e.dist > 400 &&
        e.dist < 8000 && {
          t: tr('襟翼還沒放好'),
          why: tr`現在是 ${T.flapName[c.flaps]}，沒有襟翼就得用很快的速度落地，跑道會不夠長。`,
          fix: tr`{flapDown}放到 ${T.flapName[n]}，再慢慢減速。`,
          id: 'flaps',
          help: [
            tr('放襟翼'),
            () => {
              c.flaps = n;
            },
          ],
        }
      );
    },
  ],
  [
    'sink',
    3,
    0.6,
    (s: Sim, f: Flight) =>
      s.warn === 'SINK RATE' && {
        t: tr('下降太快'),
        why: tr`每分鐘下降 ${Math.round((-f.v[1] / FT) * 6) * 10} 呎，這樣著陸會摔壞。`,
        fix: tr('輕輕{pull}，再{thrUp}一點，讓下降慢下來。'),
        id: 'throttle',
      },
  ],
  [
    'cut',
    3,
    1,
    (s: Sim, f: Flight) => {
      if (f.onGround || f.engines.some((e) => e.run)) return;
      const [why, id, fix, how] = dead(s),
        T = f.type;
      return {
        t: f.engines.length > 1 ? tr('所有發動機都停了') : tr('發動機停了'),
        why: T.heli ? tr`${why}。旋翼要靠往下掉的氣流繼續轉，這叫自旋下降。` : tr`${why}。沒有推力，只能滑翔。`,
        fix: T.heli
          ? tr('集體桿放到底保住旋翼轉速，保持 80 節往下滑，離地 30 公尺{pull}減速，最後提集體桿緩衝。')
          : tr`放低機頭，保持 ${kts(f.speeds().clean)} 節以上。${how}。`,
        id,
        help: fix
          ? [
              tr('幫我重新啟動'),
              () => {
                (fix as any)();
                f.engines.forEach((e, i: number) => {
                  if (e.fail) return;
                  s.sys.master[i] = true;
                  if (T.prop) {
                    s.sys.bat = true;
                    s.sys.mixture = 1;
                  }
                  s.sys.startEngine(i);
                });
              },
            ]
          : null,
        say: 'w.engine',
      };
    },
  ],
  [
    'engine',
    2,
    1.5,
    (s: Sim, f: Flight) => {
      const i = f.engines.findIndex((e) => !e.run);
      return (
        !f.onGround &&
        i >= 0 &&
        f.engines.some((e) => e.run) &&
        !s.lesson && {
          t: tr`${i + 1} 號發動機停了`,
          why: tr`${f.engines[i].fail ? tr('它故障了') : tr('燃油開關被關掉了')}，${f.type.heli ? tr('剩下一具還能平飛，但是出力不夠懸停') : tr('兩邊推力不一樣，機頭會往停掉的那一側偏')}。`,
          fix: f.type.heli
            ? tr('保持 60 節以上，扭力不要超過紅線，找機場用滑跑的方式落地。')
            : tr`${i < f.engines.length / 2 ? '{rudR}' : '{rudL}'}把機頭修正回來，保持速度，找最近的機場降落。`,
          id: 'master' + i,
          say: 'w.engine',
        }
      );
    },
  ],
  [
    'vrs',
    3,
    0.5,
    (s: Sim, f: Flight) =>
      f.type.heli &&
      f.vrs > 0.35 && {
        t: tr('正在掉進自己的下洗氣流'),
        why: tr`下降 ${Math.round((-f.v[1] / FT) * 6) * 10} 呎／分，又幾乎沒有前進速度。旋翼把自己吹下來的氣流又吸回去，提集體桿只會掉得更快。`,
        fix: tr('{push}讓直升機往前飛，離開這團氣流，再提集體桿。'),
        help: [
          tr('幫我離開'),
          () => {
            s.do('apOff');
            f.guide = { climb: -2, spd: 22, bank: 0, own: true };
            setTimeout(() => {
              if (f.guide?.own && !s.pilot.full) f.guide = null;
            }, 6000);
          },
        ],
      },
  ],
  [
    'lownr',
    3,
    0.4,
    (s: Sim, f: Flight) =>
      f.type.heli &&
      !f.onGround &&
      f.nr < 0.94 && {
        t: tr('主旋翼轉速太低'),
        why: tr`旋翼只剩 ${Math.round(f.nr * 100)}%。${f.engines.some((e) => e.run) ? tr('集體桿提太高，發動機推不動了') : tr('發動機停了，只能靠氣流帶動')}。轉速掉到 80% 以下就救不回來。`,
        fix: tr('馬上{thrDown}，把集體桿放低，讓轉速回來。'),
        id: 'throttle',
      },
  ],
  [
    'torque',
    2,
    2.5,
    (s: Sim, f: Flight) =>
      f.type.heli &&
      !f.onGround &&
      f.torque > 1.06 && {
        t: tr('扭力超過上限'),
        why: tr`現在 ${Math.round(f.torque * 100)}%，齒輪箱最多承受 100%。`,
        fix: tr('{thrDown}一點，或讓爬升慢下來。'),
        id: 'throttle',
      },
  ],
  [
    'idle',
    2,
    1.2,
    (s, f: Flight, c) =>
      f.type.heli &&
      f.onGround &&
      c.throttle > 0.45 &&
      f.engines.some((e) => e.run) &&
      f.nr < 0.95 && {
        t: tr('旋翼轉速不夠，飛不起來'),
        why:
          f.type.piston && !s.sys.clutch
            ? tr('離合器還沒接上，發動機帶不動旋翼。')
            : s.sys.fly.some(Boolean)
              ? tr`旋翼正在加速，現在 ${Math.round(f.nr * 100)}%。`
              : f.type.piston
                ? tr('調速器還沒打開，旋翼只有七成的轉速。')
                : tr('動力桿還在 IDLE，旋翼只有七成的轉速。'),
        fix: f.type.piston
          ? s.sys.fly[0]
            ? tr('{thrDown}，等到 100% 再提集體桿。')
            : tr('{thrDown}，接上離合器，再打開集體桿上的 GOVERNOR，等到 100% 再起飛。')
          : s.sys.fly.some(Boolean)
            ? tr('{thrDown}，等到 100% 再提集體桿。')
            : tr('{thrDown}，把兩支動力桿推到 FLY，等到 100% 再起飛。'),
        id: f.type.piston ? (s.sys.clutch ? 'gov' : 'clutch') : 'master0',
        help: [
          f.type.piston ? tr('幫我接上') : tr('推到 FLY'),
          () => {
            c.throttle = 0;
            s.sys.clutch = true;
            s.sys.fly.fill(true);
          },
        ],
      },
  ],
  [
    'cabin',
    2,
    2,
    (s: Sim) =>
      !s.f.type.small &&
      s.sys.cabinAlt > 3000 && {
        t: tr('客艙氣壓太低'),
        why: tr('空調沒有開，或沒有發動機供氣，高空的空氣稀薄到無法呼吸。'),
        fix: tr('到頂板打開 PACK，並下降到 10,000 呎以下。'),
        id: 'packs',
        help: [tr('打開空調'), () => s.sys.packs.fill(true)],
      },
  ],
  [
    'ice',
    2,
    3,
    (s: Sim, f: Flight) =>
      f.ice > 0.15 &&
      !f.antiIce && {
        t: tr('機翼開始結冰'),
        why: tr('雲裡又濕又冷，冰會讓升力變小、速度變慢。'),
        fix: tr('打開防冰，並離開這片雲。'),
        id: f.type.prop ? 'pitot' : 'engIce',
        help: [
          tr('打開防冰'),
          () => {
            s.sys.engIce.fill(true);
            s.sys.wingIce = s.sys.probe = true;
          },
        ],
      },
  ],
  [
    'hyd',
    2,
    2,
    (s) =>
      s.sys.fail.hyd &&
      !s.f.onGround && {
        t: tr('液壓系統失壓'),
        why: tr('控制面和起落架靠液壓推動，現在反應會變慢。'),
        fix: tr('動作放輕、提早準備，找最近的機場降落。'),
      },
  ],
  [
    'edge',
    2,
    1,
    (s: Sim, f: Flight) =>
      !mapped(f.p[0], f.p[2], 8000) && {
        t: tr('快飛出地形範圍了'),
        why: tr('這裡只有台灣和周圍海面，再過去沒有地形。'),
        fix: tr('轉回台灣的方向。'),
        id: 'map',
        help: [
          tr('幫我轉回去'),
          () => {
            const h = Math.atan2(-f.p[0], f.p[2]);
            if (!s.ap.on) s.do('ap');
            s.ap.lat = 'HDG';
            s.ap.kept = true;
            s.ap.sel.hdg = h;
          },
        ],
      },
  ],
  [
    'fuel',
    2,
    3,
    (s: Sim, f: Flight) =>
      !f.onGround &&
      f.fuel > 0 &&
      f.fuel < f.type.fuelMax * 0.04 && {
        t: tr('燃油快用完了'),
        why: tr('剩下的油只夠再飛一小段。'),
        fix: tr('馬上飛往最近的機場降落。'),
        id: 'fuel',
      },
  ],
  // ---- on the ground
  [
    'parked',
    2,
    1.2,
    (s, f, c) =>
      f.onGround &&
      !f.type.skids &&
      c.park &&
      !s.ground.push &&
      c.throttle > 0.25 &&
      f.gs < 1 &&
      f.engines.some((e) => e.run) && {
        t: tr('推了油門，飛機卻不動'),
        why: tr('停機煞車還拉著，輪子被鎖住了。'),
        fix: tr('{park}放開停機煞車。'),
        id: 'park',
        help: [tr('放開煞車'), () => (c.park = false)],
        say: 'w.park',
      },
  ],
  [
    'off',
    2,
    1.6,
    (s: Sim, f: Flight, c) => {
      if (!f.onGround || f.engines.some((e) => e.run) || c.throttle < 0.25) return;
      const [why, id, fix, how] = dead(s);
      return {
        t: tr('發動機沒有運轉，推油門沒有用'),
        why: tr`${why}。`,
        fix: tr`${how}。`,
        id,
        help: fix ? [tr('幫我做這一步'), fix] : null,
        say: 'w.off',
      };
    },
  ],
  [
    'noair',
    2,
    5,
    (s: Sim, f: Flight) => {
      const T = f.type,
        i = s.sys.starting.findIndex(Boolean);
      if (!f.onGround || i < 0 || f.engines[i].run || (T.turbo && !T.light ? s.sys.dc && s.sys.mode : !T.prop && s.sys.air)) return;
      const [why, id, fix, how] = dead(s);
      return {
        t: tr('發動機轉不起來'),
        why: tr`${why}。`,
        fix: tr`${how}。`,
        id,
        help: fix ? [tr('幫我做這一步'), fix] : null,
        say: 'w.off',
      };
    },
  ],
  [
    'push',
    2,
    1.5,
    (s, f, c) =>
      f.onGround &&
      !s.rollsOut &&
      s.atc.state === 'parked' &&
      s.stand &&
      !s.ground.push &&
      f.gs < 1.5 &&
      !c.park &&
      c.throttle > 0.2 &&
      f.engines.some((e) => e.run) && {
        t: tr('前面就是航廈，不能往前開'),
        why: tr('客機是機頭朝內停的，要先請拖車把飛機往後推出去。'),
        fix: tr('收回油門，再到上方「飛機」的「地勤」按「直接後推」。'),
        help: [
          tr('請拖車後推'),
          () => {
            c.throttle = 0;
            s.ground.startPush(0);
            c.park = false;
          },
        ],
        say: 'w.push',
      },
  ],
  [
    'tug',
    1,
    4,
    (s, f, c) =>
      s.ground.push &&
      c.park &&
      s.ground.ready('tug') && {
        t: tr('拖車在等你'),
        why: tr('拖車接好了，但停機煞車還拉著，推不動。'),
        fix: tr('{park}放開停機煞車。'),
        id: 'park',
        help: [tr('放開煞車'), () => (c.park = false)],
        say: 'w.park',
      },
  ],
  [
    'grass',
    2,
    1.6,
    (s: Sim, f: Flight) => {
      if (!f.onGround || s.ground.push || !s.airport || (s.stand && s.atc.state === 'parked')) return;
      if (s.airport.paved(f.p[0], f.p[2])) return;
      return {
        t: tr('飛機跑到草地上了'),
        why: tr('草地很軟，阻力大，輪子會陷住，推力再大也走不快。'),
        fix: tr('小心加推力轉回鋪面。轉不回去就直接回跑道頭。'),
        help: [tr('送我回跑道頭'), () => s.travel('runway')],
        say: 'w.grass',
      };
    },
  ],
  [
    'config',
    2,
    0.6,
    (s, f, c) => {
      const T = f.type;
      if (!f.onGround || f.touch || c.throttle < 0.6 || c.park || !s.airport?.d.onRunway(f.p[0], f.p[2], 4)) return;
      if (c.spoilers > 0)
        return {
          t: tr('減速板還立著'),
          why: tr('它會把升力吃掉，飛機會離不了地。'),
          fix: tr('收起減速板，再起飛。'),
          id: 'spoilers',
          help: [tr('收起減速板'), () => (c.spoilers = 0)],
          say: 'w.config',
        };
      if (!T.prop && T.flapName.length > 1 && c.flaps === 0)
        return {
          t: tr('襟翼沒有放，跑道會不夠長'),
          why: tr`沒有襟翼要跑到很快才飛得起來。起飛要放到 ${T.flapName[T.flapTake]}。`,
          fix: tr`{flapDown}，直到右邊顯示 ${T.flapName[T.flapTake]}。`,
          id: 'flaps',
          help: [tr('放好襟翼'), () => (c.flaps = T.flapTake)],
          say: 'w.config',
        };
      if (f.mass > T.maxTake)
        return {
          t: tr('飛機太重了'),
          why: tr('超過最大起飛重量，跑道不夠長。'),
          fix: tr('到上方「飛機」的「重量」減少燃油或貨物。'),
          help: [
            tr('減到限制以內'),
            () => {
              const over = f.mass - T.maxTake;
              const a = Math.min(over, f.payload);
              f.payload -= a;
              f.fuel -= Math.max(0, over - a);
            },
          ],
        };
    },
  ],
  [
    'rotate',
    2,
    2.5,
    (s, f, c) =>
      f.onGround &&
      !f.touch &&
      !s.pilot.full &&
      !s.lesson &&
      f.ias > f.speeds().vr * 1.1 &&
      c.throttle > 0.5 &&
      c.pitch < 0.1 && {
        t: tr('速度夠了，可以離地'),
        why: tr`已經 ${kts(f.ias)} 節，再不抬頭跑道會用完。`,
        fix: tr('{pull}，慢慢抬起機頭。'),
      },
  ],
  [
    'dark',
    1,
    9,
    (s: Sim) =>
      !s.sys.displays &&
      s.cams.view === 'cockpit' &&
      !s.lesson &&
      !s.pilot.list && {
        t: tr('螢幕是黑的'),
        why: s.sys.dc
          ? s.f.type.small
            ? tr('主電源開了，但航電總開關還沒開。')
            : tr('電瓶只供應最基本的電，螢幕要靠外部電源、APU 或發動機。')
          : tr('飛機還沒有通電。'),
        fix: s.sys.dc
          ? s.f.type.piston
            ? tr('打開儀表柱上的 AVIONICS。')
            : s.f.type.heli
              ? tr('打開儀表板下方的 MFD 電源。')
              : s.f.type.mil
                ? tr('打開右側面板的 MMC。')
                : s.f.type.prop
                  ? tr('打開 AVIONICS。')
                  : tr('到頂板按下 EXT PWR。')
          : tr('打開主電源，再照「檢查表」往下做。'),
        id: s.sys.dc ? (s.f.type.small ? 'avionics' : 'ext') : 'bat',
        help: [tr('自動幫我啟動'), () => s.pilot.startUp()],
        say: 'w.dark',
      },
  ],
  [
    'wait',
    1,
    45,
    (s: Sim, f: Flight, c) =>
      f.onGround &&
      f.gs < 0.3 &&
      !s.lesson &&
      !s.pilot.full &&
      !s.pilot.list &&
      !s.ground.push &&
      !s.ui.open &&
      ['parked', 'pushed', 'lineup'].includes(s.atc.state) &&
      c.throttle < 0.1 &&
      !f.touch &&
      f.engines.some((e) => e.run) && {
        t: s.atc.state === 'lineup' ? tr('準備好就可以起飛') : tr('不知道下一步要做什麼嗎'),
        why:
          s.atc.state === 'lineup'
            ? tr('你在跑道頭，已經對準方向。')
            : f.type.pods && s.atc.state === 'parked'
              ? tr('客機要先後推，再滑行到跑道。')
              : tr('接下來要滑行到跑道頭。'),
        fix:
          s.atc.state === 'lineup'
            ? f.type.heli
              ? tr('{thrUp}慢慢提起集體桿，離地後放開就會停在空中。{push}往前飛。')
              : tr`{park}放開煞車，{thrUp}到底，${kts(f.speeds().vr)} 節時{pull}。`
            : tr('打開上方「飛行」的「塔台」，照選項一個一個按。想省時間可以直接到跑道頭。'),
        help: s.atc.state === 'lineup' ? null : [tr('直接到跑道頭'), () => s.travel('runway')],
      },
  ],
  // ---- in the air, less urgent
  [
    'brakeout',
    1,
    3,
    (s, f, c) =>
      !f.onGround &&
      c.spoilers > 0.1 &&
      c.throttle > 0.6 &&
      !s.ap.appr && {
        t: tr('減速板還放著'),
        why: tr('一邊減速一邊加推力，只是在浪費燃油。'),
        fix: tr('收起減速板。'),
        id: 'spoilers',
        help: [tr('收起減速板'), () => (c.spoilers = 0)],
      },
  ],
  [
    'gearup',
    1,
    12,
    (s, f, c) =>
      !f.type.fixedGear &&
      !f.onGround &&
      c.gear &&
      f.v[1] > 2 &&
      f.agl > 250 &&
      c.throttle > 0.5 &&
      !s.lesson && {
        t: tr('起落架還放著'),
        why: tr('輪子露在外面阻力很大，爬不快。'),
        fix: tr('{gear}收起起落架。'),
        id: 'gear',
        help: [tr('收起起落架'), () => (c.gear = false)],
      },
  ],
  [
    'slow',
    2,
    1.5,
    (s: Sim, f: Flight, c) =>
      !f.onGround &&
      f.agl > 60 &&
      !s.ap.on &&
      s.warn !== 'STALL' &&
      f.ias < f.stallSpeed() * 1.18 &&
      c.throttle < 0.5 &&
      !s.landEndAhead() && {
        t: tr('速度越來越慢'),
        why: tr`現在 ${kts(f.ias)} 節，再慢就會失速。`,
        fix: tr('{thrUp}，或{push}。'),
        id: 'throttle',
      },
  ],
  [
    'high',
    1,
    3,
    (s: Sim, f: Flight) => {
      if (f.onGround || s.ap.on || f.v[1] > 1) return;
      const e = s.landEndAhead();
      return (
        e &&
        e.dist < 6500 &&
        e.dist > 900 &&
        e.slope > 4.4 && {
          t: tr('太高了，會落在跑道很後面'),
          why: tr`離跑道 ${(e.dist / 1852).toFixed(1)} 浬，下滑角 ${e.slope.toFixed(1)} 度，正常是 3 度。四個燈會全白。`,
          fix: tr('{thrDown}，輕輕{push}。真的太高就推滿油門重飛。'),
          id: 'throttle',
        }
      );
    },
  ],
  [
    'low',
    2,
    2,
    (s: Sim, f: Flight) => {
      if (f.onGround || s.ap.on || f.agl < 25) return;
      const e = s.landEndAhead();
      return (
        e &&
        e.dist < 6500 &&
        e.dist > 700 &&
        e.slope < 2 &&
        f.v[1] < 0 && {
          t: tr('太低了，會落在跑道前面'),
          why: tr`下滑角只有 ${e.slope.toFixed(1)} 度，正常是 3 度。四個燈會全紅。`,
          fix: tr('{thrUp}，{pull}先平飛，等看到兩白兩紅再下降。'),
          id: 'throttle',
          say: 'w.low',
        }
      );
    },
  ],
  [
    'nofuel',
    1,
    6,
    (s: Sim, f: Flight) =>
      f.onGround &&
      f.fuel < f.type.fuelMax * 0.03 && {
        t: tr('油箱幾乎是空的'),
        why: tr('這樣起飛後很快就會熄火。'),
        fix: tr('到上方「飛機」的「重量」面板加油。'),
        help: [tr('加到四成'), () => (f.fuel = f.type.fuelMax * 0.4)],
      },
  ],
  [
    'walk',
    1,
    14,
    (s: Sim) =>
      s.cams.view === 'walk' && {
        t: tr('你在機外走動'),
        why: tr('這個模式只能走路檢查飛機，不能操作駕駛艙。'),
        fix: tr('{view}回到駕駛艙。'),
        help: [tr('回駕駛艙'), () => s.view('cockpit')],
      },
  ],
];
/** Longer words for how a flight ended: why, and how to do better. */
const CRASH = {
  [tr('機鼻觸地')]: [
    tr('機頭比主輪先碰到地面，前輪承受不了整架飛機的重量。'),
    tr('離地大約 10 公尺時收油門，輕輕拉起機頭，讓後面的主輪先著地。'),
  ],
  [tr('機尾觸地')]: [
    tr('機頭抬得太高，機尾擦到跑道。'),
    tr('起飛時慢慢抬到 10 度左右就停住。降落時如果速度太慢，補一點油門，不要一直拉。'),
  ],
  [tr('機腹觸地')]: [
    tr('機腹直接碰到地面，通常是起落架沒有放好，或下降太快。'),
    tr('落地前確認三個起落架燈都是綠的，並把下降率控制在每分鐘 700 呎以內。'),
  ],
  [tr('翼尖觸地')]: [tr('離地面很近的時候還帶著坡度，翼尖先碰到地。'), tr('最後 100 呎保持機翼水平，用方向舵對準跑道，不要用大坡度修正。')],
  [tr('著陸過重')]: [
    tr('碰到地面時下降太快，起落架斷了。'),
    tr('下降率保持在每分鐘 700 呎左右。離地 30 呎時收油門並輕輕拉平，讓飛機慢慢沉下去。'),
  ],
  [tr('起落架沒有放下')]: [tr('輪子還收在機身裡就碰到跑道。'), tr('離跑道 5 浬以前放下起落架，並確認顯示「已放下」。')],
  [tr('落入水中')]: [tr('高度降到海面以下，飛機落水了。'), tr('進場時看右邊的高度與下滑燈。四個燈全紅代表太低，馬上加油門平飛。')],
  [tr('撞擊地形')]: [
    tr('前方地面比飛機高，來不及爬過去。'),
    tr('聽到「PULL UP」要立刻推滿油門並拉起機頭。中央山脈最高接近 13,000 呎，飛越前先爬高。'),
  ],
  [tr('撞上障礙物')]: [tr('碰到建築、航廈或其他飛機。'), tr('滑行速度保持在 15 節以內，沿著黃線走。空中請避開高樓。')],
  [tr('超過速度限制，機體解體')]: [tr('速度超過機體能承受的上限。'), tr('下降時先收油門。速度表接近紅色區域時抬高機頭，或放出減速板。')],
  [tr('負載過大，機體解體')]: [tr('高速時拉得太猛，機翼承受的力量超過極限。'), tr('動作放輕。高速俯衝時先收油門，再慢慢拉起。')],
};
export const crashText = (why) => CRASH[why] ?? ['', ''];

/** Picks the most urgent problem and shows one piece of advice at a time. */
export class Advisor {
  sim: Sim;
  el: HTMLElement;
  held: Map<any, any>;
  mute: Map<any, any>;
  now: any;
  key: any;
  until: number;
  spoke: Map<any, any>;
  w: any;
  constructor(sim: Sim, el: HTMLElement) {
    this.sim = sim;
    this.el = el;
    this.reset();
  }
  reset() {
    this.held = new Map();
    this.mute = new Map();
    this.now = null;
    this.key = null;
    this.until = 0;
    this.spoke = new Map();
  }
  /** The most urgent thing wrong right now. */
  find(dt: number) {
    const s = this.sim,
      f = s.f,
      c = f.controls,
      t = performance.now() / 1000;
    let best = null;
    for (const [key, level, need, test] of RULES) {
      let q = null;
      if (!f.crashed && !(this.mute.get(key) > t)) {
        if ((level as any) < 3 && s.lesson && ['wait', 'dark', 'high', 'low'].includes(key as any)) q = null;
        else if (
          (f.type.heli &&
            ['config', 'rotate', 'slow', 'noflap', 'flapfast', 'parked', 'grass', 'push', 'sink', 'high'].includes(key as any)) ||
          (s.drill.on && f.type.heli && ['lownr', 'vrs'].includes(key as any) && !f.engines.some((e) => e.run))
        )
          q = null;
        else if (s.quiet || (s.pilot.full && !['paused', 'edge'].includes(key as any))) q = null;
        else if (s.drill.on && ['off', 'wait', 'dark'].includes(key as any)) q = null;
        else if (s.drill.trouble && ['fire', 'cut', 'engine', 'cabin', 'hyd', 'slow'].includes(key as any)) q = null;
        else q = (test as any)(s, f, c) || null;
      }
      const h = q ? (this.held.get(key) ?? 0) + dt : 0;
      this.held.set(key, h);
      if (q && h >= need && (!best || level > best.level)) best = { key, level, ...q };
    }
    return best;
  }
  update(dt: number) {
    const s = this.sim,
      el = this.el,
      t = performance.now() / 1000;
    if (s.mode !== 'fly' || s.ui.replaying || s.ui.photoOpen || s.f.crashed || s.ui.sheetOpen) {
      if (!el.hidden) el.hidden = true;
      this.now = null;
      this.key = null;
      return;
    }
    if ((this.w = (this.w ?? 0) + dt) < 0.2) return;
    const step = this.w;
    this.w = 0;
    const q = this.find(step);
    if (q) {
      this.now = q;
      this.until = t + 1.6;
      if (this.key !== q.key) {
        this.key = q.key;
        this.show(q);
        this.speak(q);
      } else this.text(q);
    } else if (this.now && t > this.until) {
      this.now = null;
      this.key = null;
      el.hidden = true;
    }
  }
  text(q) {
    const [h, a, b] = this.el.firstElementChild.children;
    if (h.textContent !== q.t) h.textContent = q.t;
    const y = this.sim.ui.say(q.why),
      z = this.sim.ui.say(q.fix);
    if ((a as any).dataset.t !== y) {
      (a as any).dataset.t = y;
      a.innerHTML = tr`<b>原因</b>${y}`;
    }
    if ((b as any).dataset.t !== z) {
      (b as any).dataset.t = z;
      b.innerHTML = tr`<b>做法</b>${z}`;
    }
  }
  show(q) {
    const el = this.el;
    el.hidden = false;
    el.className = `lv${q.level}`;
    el.innerHTML = tr`<div><h2></h2><p></p><p></p></div><div class="row">${q.help ? `<button class="main" data-ui="adviceHelp">${q.help[0]}</button>` : ''}${q.id && q.id !== 'map' && q.id !== 'wind' ? tr('<button data-ui="adviceWhere">在哪裡</button>') : ''}<button data-ui="adviceHide">先不管</button></div>`;
    this.text(q);
  }
  speak(q) {
    const t = performance.now();
    if (!q.say || t - (this.spoke.get(q.say) ?? -1e9) < 25000) return;
    this.spoke.set(q.say, t);
    this.sim.coach.tell(q.say, { now: true, pri: 1 });
  }
  help() {
    const q = this.now;
    if (!q?.help) return;
    q.help[1]();
    this.held.set(q.key, 0);
    this.until = 0;
    this.sim.sound.click();
    this.sim.ui.sync();
  }
  clear() {
    this.now = null;
    this.key = null;
    this.until = 0;
    this.el.hidden = true;
  }
  hide() {
    const q = this.now;
    if (!q) return;
    this.mute.set(q.key, performance.now() / 1000 + (q.level === 3 ? 12 : 90));
    this.until = 0;
  }
}
