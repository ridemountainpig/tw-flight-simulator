// The faults that can be called up from the menu and from the tablet on the flight deck.
import type { Flight } from '../flight/physics';
import { tr } from '../core/lang';

/** [id in Systems.fail, name] for each fault this aircraft can have. */
export function faults(f: Flight): [string, string][] {
  const T = f.type,
    L: [string, string][] = [];
  f.engines.forEach((e, i) => {
    L.push(['engine' + (i + 1), T.prop ? tr('發動機停車') : tr`${i + 1} 號發動機停車`]);
    if (!T.prop) L.push(['fire' + (i + 1), tr`${i + 1} 號發動機起火`]);
  });
  if (!T.prop) L.push(['hyd', tr('液壓系統失壓')], ['elec', tr('發電機故障')]);
  if (!T.small && !T.heli) L.push(['press', tr('客艙失壓')]);
  if (!T.fixedGear) L.push(['gear', tr('起落架放不下來')]);
  return L;
}
