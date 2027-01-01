// What every switch is called, in plain words: the glossary, the tags drawn over the cockpit, and the ring that shows where a control is.
import { THREE, V, clamp } from '../core/core';
import { gap, under } from '../render/cameras';
import type { Sim } from '../main';
import type { AircraftType } from '../core/domain';
import type { Cockpit } from '../cockpit/cockpit';
import { SANS, label, tr } from '../core/lang';
const $ = (id: string): any => document.getElementById(id),
  FONT = SANS + ',sans-serif',
  INK = '#ffcf1a';

/** By control: name, and what it is for. */
const BY_ID = {
  bat: ['主電源（電瓶）', '供電給整個駕駛艙，開機的第一步'],
  ext: ['外部電源', '接上地面電源車的電，不必耗電瓶'],
  irs: ['慣性導航', '轉到 NAV，讓飛機知道自己的位置和方向'],
  pumps: ['燃油泵', '把油箱的油送到發動機'],
  packs: ['空調', '客艙的冷暖氣和加壓'],
  apuMaster: ['APU 主開關', '機尾小發動機的電源，先開它才能按 START'],
  apuStart: ['APU 啟動', '發動機尾的小發動機，提供電和空氣'],
  apuBleed: ['APU 供氣', '把 APU 的壓縮空氣送去轉動發動機'],
  belts: ['安全帶指示燈', '請乘客繫好安全帶'],
  beacon: ['防撞燈', '紅色閃燈，提醒旁人發動機要啟動了'],
  nav: ['航行燈', '翼尖左紅右綠的燈'],
  strobe: ['頻閃燈', '白色強閃燈，上跑道前打開'],
  taxi: ['滑行燈', '滑行時照亮前方'],
  landing: ['落地燈', '起降時照亮跑道，也讓別人看見你'],
  wing: ['機翼照明', '檢查機翼有沒有結冰'],
  logo: ['尾翼標誌燈', '照亮垂直尾翼的標誌'],
  engIce: ['發動機防冰', '在雲裡又冷又濕時打開'],
  pitot: ['空速管加溫', '防止空速管結冰，不然速度表會失準'],
  gen: ['發電機', '由發動機帶動，供電給全機'],
  mode: ['發動機啟動模式', '啟動前轉到啟動位置，完成後轉回'],
  master0: ['1 號發動機燃油', '打開供油並啟動，關掉就熄火'],
  master1: ['2 號發動機燃油', '打開供油並啟動，關掉就熄火'],
  master2: ['3 號發動機燃油', '打開供油並啟動，關掉就熄火'],
  master3: ['4 號發動機燃油', '打開供油並啟動，關掉就熄火'],
  park: ['停機煞車', '停好時拉上；要走之前放開'],
  flaps: ['襟翼', '起降時放出，讓飛機能飛得更慢'],
  spoilers: ['減速板', '落地前預位，著陸時自動升起'],
  gear: ['起落架', '離地後收起，落地前放下'],
  gearAlt: ['重力放輪', '起落架放不下來時，鬆開上鎖讓輪子自己落下'],
  autobrake: ['自動煞車', '落地後自動煞車的力道'],
  baro: ['氣壓撥定', '調整高度表的基準'],
  fd: ['飛行導引', '在主儀表上畫出該往哪裡飛'],
  ap: ['自動駕駛', '離地 200 呎以上可開啟'],
  athr: ['自動推力', '自動保持選定的速度'],
  appr: ['進場', '自動對準跑道並下降'],
  lnav: ['沿航路飛', '自動駕駛依飛行計畫轉彎'],
  jfs: ['起動機', '小渦輪，帶動發動機轉起來'],
  start1: ['2 號起動機', '帶動右邊的發動機轉起來'],
  epu: ['緊急動力裝置', '發動機停了，靠它供電和液壓'],
  seat: ['座椅保險', '起飛前上膛，落地後鎖回安全'],
  doors: ['座艙罩', '打開或關上透明罩'],
  wiper: ['雨刷', '下雨時打開'],
  trim: ['配平', '讓飛機不用一直拉桿也能保持姿態'],
  flood: ['泛光燈', '晚上照亮儀表板'],
  throttle: ['油門', '往前推加速，往後拉減速'],
  mixture: ['混合比', '往前推到底是富油；拉到底會熄火'],
  start: ['點火鑰匙', '點一下啟動發動機'],
  fuel: ['燃油選擇', '轉到 BOTH 同時用兩邊油箱；OFF 會斷油'],
  avionics: ['航電總開關', '打開螢幕、無線電和導航'],
};
/** Where a helicopter's control does something else. */
const HELI = {
  throttle: ['集體桿', '提起上升、放下下降；放在中間保持高度'],
  master0: ['1 號動力桿', 'OFF 停車、IDLE 慢車、FLY 飛行轉速，點一下換一格'],
  master1: ['2 號動力桿', 'OFF 停車、IDLE 慢車、FLY 飛行轉速，點一下換一格'],
  start0: ['1 號起動鈕', '先有 APU 的空氣，再按它帶動發動機'],
  start1: ['2 號起動鈕', '先有 APU 的空氣，再按它帶動發動機'],
  fire0: ['1 號發動機滅火手柄', '起火時拉出，切斷燃油並噴滅火劑'],
  fire1: ['2 號發動機滅火手柄', '起火時拉出，切斷燃油並噴滅火劑'],
  apuStart: ['APU 控制', '打開後自動啟動，提供電和空氣'],
  stab: ['平尾自動控制', '讓機尾的平尾依速度自動改變角度'],
  pumps: ['燃油增壓泵', '把油箱的油送到發動機'],
  taxi: ['探照燈', '照亮正下方與前方'],
  landing: ['落地燈', '懸停與著地時照亮地面'],
  nav: ['航行燈', '左紅右綠的燈'],
  athr: ['速度保持', '自動調整機頭，維持選定的速度'],
  hover: ['自動懸停', '減速並停在空中'],
  hdg: ['照航向飛', '跟著航向設定轉彎'],
  level: ['保持高度', '停在目前高度'],
  wingIce: ['旋翼除冰', '在雲裡又冷又濕時打開'],
  irs: ['慣性導航', '讓直升機知道自己的位置和方向'],
  ap: ['自動駕駛', '離地 200 呎以上可開啟'],
  bat: ['電瓶', '供電給整個駕駛艙，開機的第一步'],
  engIce2: ['發動機防冰', '在雲裡又冷又濕時打開'],
  apuGen: ['APU 發電機', 'APU 供電'],
};
/** Light piston helicopter. */
const PISTON = {
  bat: ['主電瓶', '供電給儀表和起動機'],
  gen: ['發電機', '由發動機帶動，供電給全機'],
  pumps: ['燃油閥', '油箱到發動機的總開關'],
  master0: ['混合比', '推到底才有燃油；拉出來就熄火'],
  start0: ['點火鑰匙', '轉到 START 帶動發動機'],
  clutch: ['離合器', '發動機點著以後才接上，慢慢把旋翼帶起來'],
  gov: ['調速器', '自動調整油門，讓旋翼保持在 102%'],
  avionics: ['航電總開關', '供電給無線電與導航'],
  park: ['旋翼煞車', '停機以後讓旋翼停下來'],
  beacon: ['頻閃燈', '尾桁上的紅燈，發動機運轉時打開'],
  nav: ['航行燈', '左紅右綠的燈'],
  landing: ['落地燈', '懸停與著地時照亮地面'],
  pitot: ['空速管加溫', '防止空速表結冰'],
  throttle: ['集體桿', '提起上升、放下下降；放在中間保持高度'],
};
/** Where a turboprop's control does something else. */
const TURBO = {
  throttle: ['推力桿', '往前推加大扭力；落地後拉到底是反槳煞車'],
  master0: ['1 號條件桿', 'FUEL SO 斷油、FTR 順槳、AUTO 正常飛行，點一下移一格'],
  master1: ['2 號條件桿', 'FUEL SO 斷油、FTR 順槳、AUTO 正常飛行，點一下移一格'],
  start0: ['1 號起動鈕', '電動起動機，轉速過 10% 再把條件桿推到 FTR'],
  start1: ['2 號起動鈕', '電動起動機，轉速過 10% 再把條件桿推到 FTR'],
  mode: ['發動機啟動旋鈕', '啟動前轉到 START A&B，兩具都轉起來後轉回 OFF'],
  propBrake: ['螺旋槳煞車', '夾住 2 號螺旋槳，讓發動機在停機坪只供電供氣，代替 APU'],
  pwr: ['功率管理旋鈕', 'TO 起飛、MCT 單發、CLB 爬升、CRZ 巡航，決定螺旋槳轉速和扭力上限'],
  packs: ['空調', '客艙的冷暖氣和加壓'],
  engIce: ['螺旋槳防冰', '在雲裡又冷又濕時加熱槳葉'],
  wingIce: ['機身除冰', '機翼前緣的橡膠套充氣，把冰震碎'],
  athr: ['自動油門', '真機沒有這個功能，這裡提供方便操作'],
};
/** By the words on or about the control. First match wins. */
const BY_TEXT = [
  [/^側桿|^操縱盤/, '操縱桿', '左右帶坡度，前後推拉機頭'],
  [/^推力桿 (\d)/, '推力桿 $1', '上下拖曳加減推力'],
  [/^主警告/, '主警告', '紅燈亮時按一下可取消警示聲'],
  [/^主注意/, '主注意', '黃燈亮時按一下可取消'],
  [/^計時/, '計時器', '開始或停止計時'],
  [/TERR|顯示地形/, '地形顯示', '在導航圖上畫出高山'],
  [/^速度：/, '速度設定', '轉動選擇自動駕駛的速度'],
  [/^航向：|^航向設定/, '航向設定', '轉動選擇自動駕駛的方向'],
  [/^高度：|^高度設定/, '高度設定', '轉動選擇要爬升或下降到的高度'],
  [/^升降率：/, '升降率設定', '轉動選擇每分鐘上升或下降多少'],
  [/^LOC$|VOR LOC/, '對準跑道方向', '只攔截左右定位台'],
  [/EXPED/, '快速爬升', '用最大的爬升率'],
  [/LVL CHG|FLC/, '改變高度', '爬升或下降到設定高度'],
  [/ALT HLD|自動駕駛 ALT/, '保持高度', '停在目前高度'],
  [/HDG SEL|自動駕駛 HDG/, '照航向飛', '跟著航向設定轉彎'],
  [/^VNAV/, '垂直航路', '依飛行計畫爬升與下降'],
  [/自動駕駛 VS/, '定率升降', '保持固定的升降率'],
  [/自動駕駛 UP/, '升降率加', ''],
  [/自動駕駛 DN/, '升降率減', ''],
  [/^N1$/, '爬升推力', '推力保持在爬升設定'],
  [/^SPEED$/, '速度模式', '自動推力保持設定速度'],
  [/^LS$|：LS/, 'ILS 指標', '在主儀表顯示左右與下滑指標'],
  [/^自動駕駛$/, '第二套自動駕駛', '備用的自動駕駛'],
  [/解除自動駕駛/, '解除自動駕駛', '立刻改回手動'],
  [/^飛行導引/, '飛行導引', '在主儀表上畫出該往哪裡飛'],
  [/氣壓撥定/, '氣壓撥定', '調整高度表的基準'],
  [/^備用高度表/, '備用高度表撥定', ''],
  [/導航顯示模式/, '導航圖樣式', '切換弧形或整圈'],
  [/導航顯示範圍|地圖範圍/, '導航圖範圍', '放大或縮小導航圖'],
  [/導航顯示器：(\S+)/, '導航圖 $1', '在導航圖上開關這一層資料'],
  [/^系統頁：(\S+)/, '系統頁 $1', '在系統螢幕上看這一頁'],
  [/下一頁系統頁/, '下一頁系統', ''],
  [/交換.*頻率/, '交換頻率', '把備用頻率換成使用中'],
  [/備用頻率/, '備用頻率', '轉動選擇頻率'],
  [/^IDENT/, '識別', '塔台要求時按下'],
  [/^TCAS/, '防撞系統', '其他飛機靠近時提出警告'],
  [/氣象雷達/, '氣象雷達', '在導航圖上顯示雨區'],
  [/APU 滅火/, 'APU 滅火手柄', '起火時拉起'],
  [/(?:發動機|ENG) (\d) 滅火/, '$1 號發動機滅火手柄', '起火時按下，會切斷燃油'],
  [/^AGENT/, '滅火瓶', '拉起滅火手柄後再按'],
  [/^燃油泵|^輔助燃油泵/, '燃油泵', '把油箱的油送到發動機'],
  [/^電瓶|BAT/, '電瓶', '供電給駕駛艙'],
  [/^地面電源/, '外部電源', '接上地面電源車的電'],
  [/APU GEN/, 'APU 發電機', 'APU 供電'],
  [/^GEN|^[LR] GEN|MASTER ALT|發電機/, '發電機', '由發動機帶動，供電給全機'],
  [/PACK/, '空調', '客艙的冷暖氣和加壓'],
  [/APU BLEED/, 'APU 供氣', ''],
  [/BLEED/, '發動機供氣', '把發動機的壓縮空氣送去空調'],
  [/RAM AIR TURBINE|RAT MAN/, '衝壓渦輪', '全機失去動力時放出的小風車'],
  [/PUMP|液壓泵/, '液壓泵', '提供控制面、起落架與煞車的壓力'],
  [/^IR ?\d|^慣性導航/, '慣性導航', '讓飛機知道自己的位置和方向'],
  [/加溫/, '風擋與探頭加溫', '防止結冰與起霧'],
  [/^(WING|WING ANTI ICE|機翼防冰)$/, '機翼防冰', '在雲裡又冷又濕時打開'],
  [/防冰|^(?:L |R )?ENG(?: \d)?$/, '發動機防冰', '在雲裡又冷又濕時打開'],
  [/落地燈|^LAND/, '落地燈', '起降時照亮跑道'],
  [/脫離燈|TURN ?OFF/, '跑道脫離燈', '照亮兩側，轉彎時用'],
  [/WHEEL WELL/, '輪艙燈', ''],
  [/雨刷/, '雨刷', '下雨時打開'],
  [/艙頂燈/, '艙頂燈', '照亮整個駕駛艙'],
  [/背光|面板亮度|OVHD PANEL/, '面板背光', '調整按鈕文字的亮度'],
  [/泛光燈/, '泛光燈', '晚上照亮儀表板'],
  [/NO SMOK/, '禁菸指示燈', ''],
  [/NO MOBILE/, '禁用手機指示燈', ''],
  [/呼叫客艙|ATTEND|CABIN COMM/, '呼叫客艙', '通知空服員'],
  [/GRD CALL|MECH/, '呼叫地勤', ''],
  [/^EMER/, '緊急呼叫', ''],
  [/^COMMAND/, '撤離警報', '通知客艙緊急撤離'],
  [/MAN ON/, '手動開啟', ''],
  [/起動/, '發動機起動', '轉到 GND 開始轉動發動機'],
  [/^RTO/, '中止起飛煞車', '起飛中止時自動全力煞車'],
  [/^自動煞車/, '自動煞車', '落地後自動煞車的力道'],
  [/^TEST/, '測試', ''],
  [/^CDU/, '切換管理頁', ''],
  [/飛行管理頁面/, '切換管理頁', ''],
  [/^螢幕軟鍵/, '螢幕軟鍵', ''],
  [/直飛/, '沿航路飛', '自動駕駛依飛行計畫轉彎'],
];
/** Rows of these are one keyboard, and share one tag. */
const KEYS =
  /^飛行管理電腦：|^選擇$|^清除$|^確認$|^.$|^(INIT REF|INIT|RTE|DEP ARR|ALTN|FIX|LEGS|HOLD|FMC COMM|PROG|FUEL|NAV RAD|NAV AID|EXEC|DEL|SP|ESC|CLR INFO|MAIL BOX|SEC INDEX|PERF|ND|F-PLN|DIR|DEST|ATC COM|SURV)$/;
const clean = (t: number) =>
  String(t ?? '')
    .replace(/\n/g, ' ')
    .trim();
/** [name, purpose] of a control, or null when it only repeats a keyboard or does nothing worth naming. */
export function nameOf(o, T: AircraftType) {
  if (T?.piston && PISTON[o.id]) return PISTON[o.id];
  if (T?.heli) {
    if (HELI[o.id]) return HELI[o.id];
    if (/迴旋桿/.test(o.tip ?? '')) return ['迴旋桿', '往哪邊推，旋翼就把直升機往哪邊拉'];
  }
  if (T?.turbo && !T.light && TURBO[o.id]) return TURBO[o.id];
  if (o.id && BY_ID[o.id]) return BY_ID[o.id];
  const t = clean(o.tip ?? o.label);
  if (!t || KEYS.test(t)) return null;
  for (const [re, n, d] of BY_TEXT) {
    const m = (re as any).exec(t);
    if (m) return [(n as any).replace(/\$(\d)/g, (_, i: number) => m[i] ?? ''), d];
  }
  return [t.split('：')[0], t.split('：')[1] ?? ''];
}
export const usable = (o) => !!(o.act || o.turn || o.drag);

const PFD = ['主飛行顯示', '姿態、速度、高度、航向都在這裡'],
  ND = ['導航圖', '從上往下看的航路與方向'],
  ENG = ['發動機與警告', '轉速、溫度、油量和警告文字'],
  SYS = ['系統頁', '電力、燃油、液壓等系統的狀態'],
  STB = ['備用儀表', '其他螢幕壞掉時看這個'],
  FMS = ['飛行管理電腦', '輸入與查看飛行計畫'],
  RAD = ['無線電面板', '看和改通訊頻率'],
  EFB = ['平板電腦', '點一下靠近，再點頁籤：航程、性能、地勤、載重、故障'],
  two = (a: string[], b: string[]) => [`${a[0]}｜${b[0]}`, tr`左半：${label(a[1])}。右半：${label(b[1])}`],
  CLK = ['時鐘與資料', '時間、機號與航班資料'];
const two2 = (n: string, d: string) => [n, d];
/** Displays by type and by the order in which the cockpit builds them. */
const GLASS = {
  ATR72: {
    0: two2('主飛行顯示與航向盤', '上半是姿態、速度與高度，下半是航向與導航資料'),
    1: two2('導航圖與系統頁', '上半是航路，下半是發動機、電力、液壓等系統，按下排按鈕換頁'),
    2: ['發動機與警告', '扭力、螺旋槳轉速、溫度、油量和警告文字'],
    3: two2('導航圖與系統頁', '上半是航路，下半是系統狀態'),
    4: two2('主飛行顯示與航向盤', '副駕駛的姿態、速度與高度'),
    5: STB,
    6: ['時鐘', '時間與計時'],
    7: FMS,
    8: FMS,
    9: ['訊息顯示', '航班與塔台訊息'],
  },
  F16: {
    0: ['抬頭顯示器', '不用低頭就能看到速度、高度、航向和飛行方向'],
    1: ['資料顯示器', '頻率、航路點、時間和 ILS'],
    2: STB,
    3: ['左多功能螢幕', '地圖、發動機、操縱面、空中交通，按下排按鈕換頁'],
    4: ['右多功能螢幕', '地圖、發動機、操縱面、空中交通，按下排按鈕換頁'],
    5: ['中央大螢幕', '上半是姿態、速度與高度，下半是移動地圖'],
    6: ['滑油壓力表', ''],
    7: ['噴嘴開度表', '後燃器點燃時會張開'],
    8: ['轉速表', '發動機轉速'],
    9: ['渦輪溫度表', ''],
  },
  FCK1: {
    0: ['抬頭顯示器', '不用低頭就能看到速度、高度、航向和飛行方向'],
    1: ['資料顯示器', '頻率、航路點、時間和 ILS'],
    2: STB,
    3: ['左多功能螢幕', '地圖、發動機、操縱面、空中交通，按下排按鈕換頁'],
    4: ['右多功能螢幕', '地圖、發動機、操縱面、空中交通，按下排按鈕換頁'],
    5: ['中央大螢幕', '上半是姿態、速度與高度，下半是移動地圖'],
    6: ['1 號轉速表', '左發動機'],
    7: ['2 號轉速表', '右發動機'],
    8: ['1 號溫度表', '左發動機'],
    9: ['2 號溫度表', '右發動機'],
  },
  M2000: {
    0: ['抬頭顯示器', '不用低頭就能看到速度、高度、航向和飛行方向'],
    1: ['資料顯示器', '頻率、航路點、時間和 ILS'],
    2: STB,
    3: ['左多功能螢幕', '地圖、發動機、操縱面、空中交通，按下排按鈕換頁'],
    4: ['右多功能螢幕', '地圖、發動機、操縱面、空中交通，按下排按鈕換頁'],
    5: ['中央大螢幕', '上半是姿態、速度與高度，下半是移動地圖'],
    6: ['滑油壓力表', ''],
    7: ['噴嘴開度表', '後燃器點燃時會張開'],
    8: ['轉速表', '發動機轉速'],
    9: ['渦輪溫度表', ''],
    10: ['平視顯示器下方螢幕', '不用低頭就能看到前方的空中交通'],
  },
  UH60: {
    0: ['副駕駛姿態顯示', '副駕駛看的姿態、速度與高度'],
    1: ['發動機與警告', '扭力、溫度、旋翼轉速、油量和警告文字，按上排按鈕換頁'],
    2: ['導航圖', '從上往下看的航路與方向，按上排按鈕換頁'],
    3: ['主飛行顯示', '姿態、速度、高度、航向、扭力都在這裡'],
    4: STB,
    5: ['導航電腦', '航路點與飛行計畫'],
    6: ['無線電', '目前與備用頻率'],
  },
  A320: { 0: PFD, 1: ND, 2: PFD, 3: ND, 4: ENG, 5: SYS, 6: STB, 11: FMS, 12: FMS, 14: EFB, 15: EFB },
  B737: { 0: PFD, 1: ND, 3: PFD, 4: ND, 6: ENG, 7: STB, 11: FMS, 12: FMS, 13: SYS, 23: EFB, 24: EFB },
  A350: { 0: two(PFD, ND), 1: EFB, 2: two(PFD, ND), 3: EFB, 4: two(ENG, SYS), 5: STB, 6: FMS, 7: RAD, 8: RAD },
  B787: { 0: two(CLK, PFD), 1: two(ND, ENG), 2: two(CLK, PFD), 3: two(SYS, ND), 4: STB, 5: two(FMS, SYS), 6: RAD, 7: RAD, 8: RAD },
  CH47: {
    0: ['副駕駛地平儀', '看機身有沒有傾斜'],
    1: ['副駕駛空速表', '單位是節，綠線是正常範圍'],
    2: ['副駕駛無線電高度表', '離地面的高度，單位是呎'],
    3: ['副駕駛高度表', '海拔高度，單位是呎'],
    4: ['副駕駛時鐘', '現在時間與飛行時間'],
    5: ['副駕駛扭力表', '兩支針是兩具發動機，不要超過紅線'],
    6: ['副駕駛旋翼轉速表', '保持在 100% 附近'],
    7: ['副駕駛升降率表', '上升或下降有多快'],
    8: ['副駕駛轉彎側滑儀', '黑球在中間表示沒有側滑'],
    9: ['副駕駛巡航指引表', '指針進黃色就慢一點'],
    10: ['副駕駛螢幕', '按上排按鈕切換飛行、地圖、發動機和系統'],
    11: ['地平儀', '看機身有沒有傾斜'],
    12: ['空速表', '單位是節，綠線是正常範圍'],
    13: ['無線電高度表', '離地面的高度，單位是呎'],
    14: ['高度表', '海拔高度，單位是呎'],
    15: ['時鐘', '現在時間與飛行時間'],
    16: ['扭力表', '兩支針是兩具發動機，不要超過紅線'],
    17: ['旋翼轉速表', '保持在 100% 附近'],
    18: ['升降率表', '上升或下降有多快'],
    19: ['轉彎側滑儀', '黑球在中間表示沒有側滑'],
    20: ['巡航指引表', '指針進黃色就慢一點'],
    21: ['螢幕', '按上排按鈕切換飛行、地圖、發動機和系統'],
    22: ['1 號發動機轉速', '燃氣渦輪的轉速百分比'],
    23: ['2 號發動機轉速', '燃氣渦輪的轉速百分比'],
    24: ['變速箱滑油壓力', '在綠線內就正常'],
    25: ['變速箱滑油溫度', '在綠線內就正常'],
    26: ['1 號渦輪溫度', '起動時特別注意，不要超過紅線'],
    27: ['2 號渦輪溫度', '起動時特別注意，不要超過紅線'],
    28: ['1 號液壓壓力', '正常大約 3000'],
    29: ['2 號液壓壓力', '正常大約 3000'],
    30: ['1 號滑油溫度', '在綠線內就正常'],
    31: ['2 號滑油溫度', '在綠線內就正常'],
    32: ['燃油流量', '兩支針是兩具發動機'],
    33: ['前旋翼配平', '依速度自動調整前旋翼的傾斜'],
    34: ['1 號滑油壓力', '在綠線內就正常'],
    35: ['2 號滑油壓力', '在綠線內就正常'],
    36: ['燃油量', '兩側油箱加起來，單位是千磅'],
    37: ['後旋翼配平', '依速度自動調整後旋翼的傾斜'],
    38: ['飛行計畫螢幕', '接下來的航路點與距離'],
  },
  AH64: {
    0: ['左螢幕', '按上排按鈕切換飛行、地圖、發動機和系統'],
    1: ['右螢幕', '按上排按鈕切換飛行、地圖、發動機和系統'],
    2: ['前方顯示器', '警告文字、無線電頻率與油量'],
    3: ['備用儀表', '姿態、速度與高度，螢幕故障時使用'],
    4: ['備用空速表', '單位是節'],
    5: ['備用高度表', '單位是呎'],
    6: ['時鐘', '現在時間與飛行時間'],
  },
  R44: { 0: ['地平儀', '藍色是天空，棕色是地面，看機身有沒有傾斜'] },
  B350: {
    0: two2('主飛行顯示', '姿態、速度與高度，下面是航向盤'),
    1: two2('發動機與地圖', '上面是扭力和溫度，下面是航路'),
    2: STB,
    3: two2('主飛行顯示', '副駕駛的姿態、速度與高度'),
    4: FMS,
  },
  CJ4: {
    0: two2('主飛行顯示', '姿態、速度與高度，下面是航向盤'),
    1: two2('發動機與地圖', '上面是發動機，下面是航路'),
    2: two2('訊息與系統', '上面是警告和提示，下面是系統圖'),
    3: two2('主飛行顯示', '副駕駛的姿態、速度與高度'),
    4: STB,
    5: FMS,
    6: FMS,
  },
  G650: {
    0: two2('主飛行顯示', '姿態、速度、高度和前方地形，下面是航向盤'),
    1: two2('地圖與發動機', '左邊是航路和地形剖面，右邊是發動機、起落架和襟翼'),
    2: two2('訊息與系統圖', '左邊是警告和提示，右邊是電力、液壓、燃油等系統圖'),
    3: two2('主飛行顯示', '副駕駛的姿態、速度與高度'),
    4: STB,
    5: ['無線電頁', '目前與備用頻率'],
    6: FMS,
    7: FMS,
  },
  B777: { 0: PFD, 1: ND, 2: CLK, 3: PFD, 4: ND, 5: CLK, 6: ENG, 7: STB, 8: FMS, 9: FMS, 10: SYS, 11: RAD, 12: RAD, 13: RAD },
  A380: { 0: PFD, 1: ND, 2: EFB, 3: PFD, 4: ND, 5: EFB, 6: STB, 8: ENG, 11: FMS, 12: SYS, 13: FMS, 14: RAD, 15: RAD },
  C172: { 1: PFD, 2: ['地圖與發動機', '地圖、轉速、燃油和油壓'], 3: ['備用高度表', ''], 4: ['備用姿態儀', ''], 5: ['備用空速表', ''] },
};
/** Where to look for each area, by the key that turns the head there. */
const VIEW = [
  [/抬頭|前上方|警告燈/, 2],
  [/多功能/, 3],
  [/中央大螢幕/, 4],
  [/頂板/, 4],
  [/FCU|MCP|AFS|EFIS/, 3],
  [/中央台後段|電子設備/, 5],
  [/^中央台/, 5],
  [/飛行管理|鍵盤|下顯示器/, 6],
];

/** Every named control of a cockpit, in its own frame: { id, n, s (the name as shown), d, at, w, h, o, area, nz }. */
export function index(pit) {
  if (pit.named) return pit.named;
  const out = [],
    seen = new Map(),
    v = V();
  for (const p of pit.panels) {
    const e = p.m.elements,
      nz = [e[8], e[9], e[10]],
      keys = [];
    for (const o of p.items) {
      if (!usable(o)) continue;
      const q = nameOf(o, pit.type),
        at = V((o.x - p.w / 2) / 1000, (p.h / 2 - o.y) / 1000, 0.004).applyMatrix4(p.m);
      if (!q) {
        if (KEYS.test(clean(o.tip ?? o.label))) keys.push([o, at]);
        continue;
      }
      out.push({
        id: o.id,
        n: q[0],
        s: label(q[0]),
        d: label(q[1]),
        at,
        w: o.w / 1000,
        h: o.h / 1000,
        o,
        area: p.name,
        nz,
        pri: o.id ? 2 : 1,
      });
    }
    for (const side of [1, -1]) {
      const k = keys.filter(([, a]) => Math.sign(a.x || 1) === side);
      if (k.length < 8) continue;
      v.set(0, 0, 0);
      for (const [, a] of k) v.add(a);
      out.push({
        n: '飛行管理電腦鍵盤',
        s: tr('飛行管理電腦鍵盤'),
        d: tr('按鍵和螢幕旁的選擇鍵都能按'),
        at: v.clone().divideScalar(k.length),
        w: 0.1,
        h: 0.08,
        area: p.name,
        nz,
        pri: 1,
        wide: true,
      });
    }
  }
  for (const l of pit.levers) {
    if (!usable(l) && !/^側桿|^操縱盤|^操縱桿/.test(l.tip ?? '')) continue;
    const q = nameOf(l, pit.type);
    if (q)
      out.push({
        id: l.id,
        n: q[0],
        s: label(q[0]),
        d: label(q[1]),
        at: l.at,
        w: l.r * 1.4,
        h: l.r * 1.4,
        l,
        o: l,
        area: /^側桿|^操縱盤/.test(l.tip)
          ? '操縱'
          : /^抬頭/.test(l.tip)
            ? '儀表板'
            : pit.type.heli
              ? l.at.y > 0
                ? '頂板'
                : '操縱'
              : pit.type.prop
                ? '開關與發動機控制'
                : pit.type.mil
                  ? '左右側面板'
                  : '中央台',
        pri: 2,
      });
  }
  const G = GLASS[pit.type.base ?? pit.type.id] ?? {};
  pit.screens.forEach((s, i) => {
    if (!s.m || !G[i]) return;
    const e = s.m.elements;
    out.push({
      n: G[i][0],
      s: label(G[i][0]),
      d: tr`${label(G[i][1])}。點一下可靠近看`,
      at: V(e[12], e[13], e[14]),
      w: s.w,
      h: s.h,
      glass: s,
      area: '螢幕',
      pri: 3,
    });
  });
  void seen;
  return (pit.named = out);
}
export const viewKey = (area) => VIEW.find(([re]) => (re as any).test(area ?? ''))?.[1];
/** A control by its id, or a display by "glass:name". The captain's own comes first. */
export function locate(pit: Cockpit, id: string) {
  if (!pit || !id) return null;
  const L = index(pit);
  if (id.startsWith('each:')) {
    const [, n, i] = id.split(':');
    return L.filter((q) => q.n === n)[+i] ?? null;
  }
  if (id.startsWith('name:')) return L.find((q) => q.n === id.slice(5)) ?? null;
  if (id.startsWith('glass:')) return L.find((q) => q.glass && q.n.includes(id.slice(6))) ?? null;
  const [k, face] = id.split('#'),
    own = L.find((q) => q.id === k && (!face || clean(q.o?.label) === face)) ?? L.find((q) => q.id === k);
  id = k;
  if (own) return own;
  const f = pit.find(id);
  return f ? { id, n: BY_ID[id]?.[0] ?? '', s: label(BY_ID[id]?.[0]), d: '', at: f.at, w: 0.03, h: 0.03 } : null;
}

/** Draws the name tags and the ring that points a control out. */
export class Names {
  v: THREE.Vector3;
  sim: Sim;
  cv: HTMLElement;
  m: THREE.Matrix4;
  q: THREE.Quaternion;
  n: number;
  seen: any;
  W: number;
  H: number;
  near: THREE.PerspectiveCamera;
  boxesAt: number;
  count: number[];
  key: any;
  still: number;
  done: (
    | { dot: boolean; q: any; x: any; y: any; w: number; h: number }
    | { lx: any; ly: any; lw: any; lh: number; q: any; x: any; y: any; w: number; h: number }
    | { lx: any; ly: any; line: boolean; q: any; x: any; y: any; w: number; h: number }
  )[];
  constructor(sim: Sim, cv: HTMLElement) {
    this.sim = sim;
    this.cv = cv;
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.n = 0;
  }
  get on() {
    return !!this.sim.set.names;
  }
  /** Screen place of a point of the cockpit: [x, y, distance], behind = true when it is at the pilot's back. */
  put(at, o) {
    const v = (this.v ??= V());
    v.copy(at).sub(o);
    const d = v.length();
    v.applyMatrix4(this.m);
    if (v.z > -0.02) return { x: v.x, y: v.y, d, behind: true };
    const P = this.near.projectionMatrix.elements,
      w = -v.z;
    return { x: (((P[0] * v.x) / w + 1) / 2) * this.W, y: ((1 - (P[5] * v.y) / w) / 2) * this.H, d, behind: false };
  }
  update() {
    const s = this.sim,
      cv = this.cv,
      pit = s.pit,
      want = s.target,
      live =
        s.mode === 'fly' &&
        s.cams.view === 'cockpit' &&
        pit &&
        !s.ui.replaying &&
        !s.ui.photoOpen &&
        !document.body.classList.contains('bare'),
      T = live && want ? (want.q ?? locate(pit, want.id)) : null;
    this.seen = T ? this.seen : false;
    if (!live || (!this.on && !T)) {
      if (!cv.hidden) cv.hidden = true;
      return;
    }
    cv.hidden = false;
    this.n++;
    const r = Math.min(2.5, devicePixelRatio || 1),
      W = (this.W = innerWidth),
      H = (this.H = innerHeight);
    if ((cv as any).width !== Math.round(W * r) || (cv as any).height !== Math.round(H * r)) {
      (cv as any).width = Math.round(W * r);
      (cv as any).height = Math.round(H * r);
    }
    const g = (cv as any).getContext('2d');
    g.setTransform(r, 0, 0, r, 0, 0);
    g.clearRect(0, 0, W, H);
    this.near = s.E.near;
    this.q.set(...(s.f.q as [any, any, any, any]));
    this.m.makeRotationFromQuaternion(this.q).premultiply(new THREE.Matrix4().extractRotation(this.near.matrixWorldInverse));
    const o = pit.eye.clone().add(s.cams.off),
      px = (this.near.projectionMatrix.elements[5] * H) / 2;
    if (this.on) this.tags(g, index(pit), o, px, T);
    if (T) this.ring(g, T, o, px, want);
  }
  /** Finds a place for every name, first right beside its control, then further out on a thin line. Done again only when the view has moved. */
  layout(g, L, o, px: number, T, z: number) {
    const W = this.W,
      H = this.H,
      used = this.sim.ui.boxes(),
      show = [],
      left = [],
      out = [];
    this.boxesAt = used.length;
    for (const q of L) {
      if (q === T) continue;
      if (q.nz && (o.x - q.at.x) * q.nz[0] + (o.y - q.at.y) * q.nz[1] + (o.z - q.at.z) * q.nz[2] < 0.02) continue;
      const p = this.put(q.at, o);
      if (p.behind || p.x < -10 || p.x > W + 10 || p.y < -10 || p.y > H + 10) continue;
      if (used.some((u) => p.x > u[0] && p.x < u[2] && p.y > u[1] && p.y < u[3])) continue;
      const k = px / p.d;
      show.push({ q, x: p.x, y: p.y, w: Math.max(6, q.w * k), h: Math.max(6, q.h * k) });
    }
    const hit = (b, l) => {
        for (const u of l) if (b[0] < u[2] && b[2] > u[0] && b[1] < u[3] && b[3] > u[1]) return true;
        return false;
      },
      core = [];
    for (const a of show)
      if (!a.q.glass && !a.q.wide) {
        const u = Math.min(a.w, 26) * 0.34,
          v = Math.min(a.h, 26) * 0.34;
        core.push([a.x - u, a.y - v, a.x + u, a.y + v]);
      }
    show.sort((a, b) => b.q.pri - a.q.pri || a.y - b.y || a.x - b.x);
    const said = [],
      box = (x: number, y: number, w: number, h: number) => [x - w / 2 - 2, y - h / 2 - 1, x + w / 2 + 2, y + h / 2 + 1],
      fits = (b) => b[0] > 2 && b[2] < W - 2 && b[1] > 2 && b[3] < H - 2 && !hit(b, used);
    for (const a of show) {
      if (!a.q.glass && said.some((u) => u[0] === a.q.n && Math.hypot(u[1] - a.x, u[2] - a.y) < 90)) {
        out.push({ ...a, dot: true });
        continue;
      }
      const w = g.measureText(a.q.s).width + 10,
        h = z + 7,
        Y = a.h / 2 + h / 2 + 3,
        X = a.w / 2 + w / 2 + 4,
        big = a.q.glass || a.q.wide,
        spots = big
          ? [
              [0, -a.h / 2 + h / 2 + 3],
              [0, 0],
              [0, a.h / 2 - h / 2 - 3],
            ]
          : [
              [0, Y],
              [0, -Y],
              [X, 0],
              [-X, 0],
            ];
      let ok = false;
      for (const [dx, dy] of spots) {
        const x = a.x + dx,
          y = a.y + dy,
          b = box(x, y, w, h);
        if (!fits(b) || (!big && hit(b, core))) continue;
        used.push(b);
        said.push([a.q.n, a.x, a.y]);
        out.push({ ...a, lx: x, ly: y, lw: w, lh: h });
        ok = true;
        break;
      }
      if (!ok) {
        if (big) continue;
        a.lw = w;
        a.lh = h;
        left.push(a);
      }
    }
    for (const a of left) {
      if (said.some((u) => u[0] === a.q.n && Math.hypot(u[1] - a.x, u[2] - a.y) < 90)) {
        out.push({ ...a, dot: true });
        continue;
      }
      let best = null;
      for (let r = 34; r < (this.sim.coarse ? 96 : 330) && !best; r += 20)
        for (let i = 0; i < 20; i++) {
          const t = (i / 20) * 6.283,
            x = a.x + Math.cos(t) * r * 1.25,
            y = a.y + Math.sin(t) * r,
            b = box(x, y, a.lw, a.lh);
          if (!fits(b) || hit(b, core)) continue;
          const c = Math.abs(Math.cos(t));
          if (!best || c < best.c) best = { x, y, b, c };
        }
      if (!best) {
        out.push({ ...a, dot: true });
        continue;
      }
      used.push(best.b);
      said.push([a.q.n, a.x, a.y]);
      out.push({ ...a, lx: best.x, ly: best.y, line: true });
    }
    this.count = [show.length, said.length, out.filter((a) => a.line).length];
    return out;
  }
  tags(g: CanvasRenderingContext2D, L, o, px: number, T) {
    const s = this.sim,
      z = s.coarse ? 11.5 : 13,
      c = s.cams,
      key = [
        c.yaw.toFixed(1),
        c.tilt.toFixed(1),
        c.fov.toFixed(1),
        o.x.toFixed(2),
        o.y.toFixed(2),
        this.W,
        this.H,
        s.pit.type.id,
        T?.n ?? '',
        s.ui.open ?? '',
        $('goal').offsetHeight,
        $('advice').offsetHeight,
      ].join();
    g.font = `700 ${z}px ${FONT}`;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    if (key !== this.key) {
      this.key = key;
      this.still = 0;
    } else this.still++;
    if (this.still === 2 || !this.done) this.done = this.layout(g, L, o, px, T, z);
    const moving = this.still < 2;
    g.globalAlpha = moving ? 0.35 : 1;
    const live = this.done
      .map((a) => {
        if (!moving) return a;
        const p = this.put(a.q.at, o);
        return p.behind ? null : { ...a, x: p.x, y: p.y, lx: (a as any).lx + p.x - a.x, ly: (a as any).ly + p.y - a.y };
      })
      .filter(Boolean);
    g.lineWidth = 1.2;
    g.strokeStyle = 'rgba(255,255,255,.75)';
    for (const a of live)
      if ((a as any).line) {
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo((a as any).lx, (a as any).ly);
        g.stroke();
      }
    for (const a of live)
      if ((a as any).dot || (a as any).line) {
        g.beginPath();
        g.arc(a.x, a.y, 3, 0, 7);
        g.fillStyle = a.q.id ? INK : '#fff';
        g.fill();
        g.strokeStyle = 'rgba(0,0,0,.8)';
        g.stroke();
      }
    for (const a of live)
      if (!(a as any).dot) {
        g.fillStyle = a.q.glass ? 'rgba(14,52,74,.94)' : 'rgba(12,16,19,.93)';
        g.beginPath();
        g.roundRect((a as any).lx - (a as any).lw / 2, (a as any).ly - (a as any).lh / 2, (a as any).lw, (a as any).lh, 3);
        g.fill();
        g.fillStyle = a.q.id ? INK : '#fff';
        g.fillText(a.q.s, (a as any).lx, (a as any).ly + 0.5);
      }
    g.globalAlpha = 1;
  }
  /** A ring around the control, or an arrow at the edge of the screen when it is out of sight. */
  ring(g, T, o, px: number, want) {
    const W = this.W,
      H = this.H,
      p = this.put(T.at, o),
      low = this.sim.coarse,
      tall = low && H > W,
      free = tall ? gap() : null,
      over = free && under('goal') ? $('goal').getBoundingClientRect() : null,
      card = low && !tall && !$('goal').hidden ? $('goal').getBoundingClientRect().right + 6 : 4,
      edge = [
        low ? Math.max(60, card + 40) : 210,
        tall ? Math.min(H * 0.5, free[0] + 44) : low ? 96 : 170,
        W - (low ? 60 : 210),
        tall ? Math.max(free[1] - 38, free[0] + 50) : H - (low ? 70 : 60),
      ],
      k = px / p.d,
      inn =
        !p.behind &&
        p.x > 24 &&
        p.x < W - 24 &&
        p.y > 40 &&
        p.y < H - 24 &&
        !(over && p.x > over.left && p.x < over.right && p.y > over.top && p.y < over.bottom),
      t = ((performance.now() / 1000) % 1.4) / 1.4,
      name = label(want.n) || T.s;
    this.seen = inn;
    g.font = `700 ${low ? 13 : 15}px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const tag = (x: number, y: number, s: string) => {
      const w = g.measureText(s).width + 18,
        h = low ? 24 : 28;
      x = clamp(x, w / 2 + (y < H * 0.62 ? card : 4), W - w / 2 - 4);
      g.fillStyle = INK;
      g.beginPath();
      g.roundRect(x - w / 2, y - h / 2, w, h, 4);
      g.fill();
      g.fillStyle = '#15110a';
      g.fillText(s, x, y + 0.5);
    };
    if (inn) {
      const w = Math.max(30, T.w * k + 14),
        h = Math.max(30, T.h * k + 14),
        box = (m: number, a: number) => {
          g.globalAlpha = a;
          g.beginPath();
          g.roundRect(p.x - w / 2 - m, p.y - h / 2 - m, w + m * 2, h + m * 2, 7 + m * 0.4);
          g.stroke();
          g.globalAlpha = 1;
        };
      g.strokeStyle = 'rgba(0,0,0,.6)';
      g.lineWidth = 6;
      box(0, 1);
      g.strokeStyle = INK;
      g.lineWidth = 3;
      box(0, 1);
      g.lineWidth = 2.4;
      box(t * 20, 1 - t);
      const under = p.y + h / 2 + 24;
      if (name) tag(p.x, under < H - 30 ? under : p.y - h / 2 - 24, name);
      return;
    }
    const cx = W / 2,
      cy = tall ? (edge[1] + edge[3]) / 2 : H / 2;
    let dx, dy;
    if (p.behind) {
      dx = p.x;
      dy = -p.y;
    } else {
      dx = p.x - cx;
      dy = p.y - cy;
    }
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const m = Math.min(
        Math.abs(((dx > 0 ? edge[2] : edge[0]) - cx) / (dx || 1e-6)),
        Math.abs(((dy > 0 ? edge[3] : edge[1]) - cy) / (dy || 1e-6)),
      ),
      b = 6 * Math.sin(t * 6.28),
      x = cx + dx * (m + b),
      y = cy + dy * (m + b);
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(dy, dx));
    g.fillStyle = INK;
    g.strokeStyle = 'rgba(0,0,0,.7)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(24, 0);
    g.lineTo(-6, -17);
    g.lineTo(0, 0);
    g.lineTo(-6, 17);
    g.closePath();
    g.stroke();
    g.fill();
    g.restore();
    if (name) tag(x - dx * 34, y - dy * 34 + (Math.abs(dy) < 0.4 ? 34 : 0), tr`往這邊看：${name}`);
  }
}
