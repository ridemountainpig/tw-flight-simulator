// The shapes that many modules share. Lengths in metres, angles in radians, speeds in m/s, masses in kg unless a name says otherwise.

/** A list of numbers used as a point, a direction, a colour or a quaternion. */
export type Vec = number[];

// ---------- airports ----------
/** A place with a heading, and that heading as a unit vector on the ground. */
export interface Frame {
  x: number;
  z: number;
  h: number;
  dx: number;
  dz: number;
}
export interface AirportInfo {
  icao: string;
  iata: string;
  code: string;
  short: string;
  name: string;
  x: number;
  z: number;
}
export interface Runway {
  names: string[];
  a: Vec;
  b: Vec;
  w: number;
  len: number;
  h: number;
  f: Frame;
  hold: number;
  endA: number;
  endB: number;
  /** How far in from each pavement end its landing threshold lies, where that is not the end itself. */
  off?: [number, number];
  papi?: any;
}
/** One direction of a runway. */
export interface RunwayEnd {
  airport: string;
  runway: Runway;
  name: string;
  x: number;
  z: number;
  elevation: number;
  far: number;
  h: number;
  len: number;
  /** Metres from the pavement end to the landing threshold. Take-offs use the whole length. */
  off: number;
  /** Metres from the pavement end to the point that the glide path leads to. */
  aim: number;
  w: number;
  f: Frame;
  freq: string;
}
export interface Taxiway {
  ref: string;
  w: number;
  p: Vec[];
  closed?: boolean;
}
export interface TaxiEdge {
  to: number;
  l: number;
  ref: string;
  w: number;
  kind: 'taxi' | 'runway' | 'stand';
}
export interface TaxiNode {
  p: Vec;
  e: TaxiEdge[];
}
export interface Stand {
  ref: string;
  p: Vec;
  h: number;
  jet?: number;
  f: Frame;
  id: number;
  node: number;
  back: number;
  join?: number;
  gap?: number;
  room: number;
  [more: string]: any;
}
export interface Apron {
  p: Vec[];
  h?: Vec[][];
}
export interface Building {
  p: number[];
  h?: number;
  [more: string]: any;
}
export interface AirportData {
  icao: string;
  iata: string;
  name: string;
  short: string;
  city: string;
  en: string;
  english: string;
  c: Vec;
  elev: number;
  runways: Runway[];
  taxiways: Taxiway[];
  aprons: Apron[];
  stands: Stand[];
  gates: { ref: string; p: Vec }[];
  helipads: Vec[];
  terminals: Vec[][];
  area?: Vec[][];
  roads?: number[][];
  b?: Building[];
  ends: RunwayEnd[];
  nodes: TaxiNode[];
  route(from: number, to: number, dir?: any): (number[] & { cost?: number }) | null;
  closest(x: number, z: number, ok?: (n: TaxiNode, i: number) => boolean): number;
  names(path: number[]): string[];
  end(name: string): RunwayEnd | undefined;
  start(end: RunwayEnd): number;
  onRunway(x: number, z: number, pad?: number): { r: Runway; s: number; t: number } | null;
  [more: string]: any;
}

// ---------- aircraft ----------
export type AircraftId =
  | 'A320'
  | 'A321'
  | 'B737'
  | 'B777'
  | 'A350'
  | 'B787'
  | 'A380'
  | 'C172'
  | 'ATR72'
  | 'F16'
  | 'FCK1'
  | 'M2000'
  | 'UH60'
  | 'G650'
  | 'CJ4'
  | 'B350'
  | 'R44'
  | 'AH64'
  | 'CH47';
export interface Wheel {
  at: Vec;
  k: number;
  c: number;
  nose?: boolean;
}
export interface Rotor {
  r: number;
  up: number;
  speed: number;
  solidity: number;
  discs?: number;
  inertia: number;
  tail: number;
}
/** What each aircraft weighs, lifts, burns and stands on. Body frame: x left, y up, z nose. */
export interface AircraftType {
  light?: boolean;
  piston?: boolean;
  tandem?: boolean;
  twin?: boolean;
  skids?: boolean;
  flat?: number[];
  blades?: number; /* light business aircraft: starts on its batteries, without APU, inertial alignment or autobrake */
  biz?: boolean; /* business jet: engines on the tail, parks on the open apron, no bridge or slats */
  id: string;
  base?: string;
  /* the type whose flight deck, cabin and sounds it shares */ name: string;
  short: string;
  icao: string;
  maker: string;
  note: string;
  law: string;
  seats: number;
  prop?: boolean;
  turbo?: boolean;
  mil?: boolean;
  heli?: boolean;
  wide?: boolean;
  small?: boolean;
  remote?: boolean;
  fixedGear?: boolean;
  load?: number;
  empty: number;
  maxTake: number;
  maxLand: number;
  fuelMax: number;
  wing: number;
  span: number;
  thrust: number;
  burner?: number;
  power?: number;
  gearbox?: number;
  inertia: Vec;
  cl0: number;
  cla: number;
  cd0: number;
  ind: number;
  rotor?: Rotor;
  mast?: number;
  flapLift: number[];
  flapDrag: number[];
  flapMax: number[];
  flapSpeed: number[];
  flapName: string[];
  flapAngle: number[];
  flapTake: number;
  vmo: number;
  mmo: number;
  ceiling: number;
  give?: number;
  cg: number;
  groundY: number;
  mains: Vec[];
  noseZ: number;
  bogie: number;
  tyre?: Vec;
  noseTyre?: Vec;
  legTop?: number;
  noseTip: number;
  tailZ: number;
  tailAngle: number;
  belly: number;
  tip: Vec;
  pods?: Vec[];
  propR?: number;
  eye: Vec;
  door: Vec;
  apu?: boolean;
  idle: number;
  burn: number;
  burnMax?: number;
  climb: number;
  cruise: number;
  reach?: number;
  steerMost?: number;
  home?: string;
  gearTime?: number;
  slowTail?: boolean;
  gMax?: number;
  gMin?: number;
  gBreak?: number;
  rollRate?: number;
  pace?: { vr: number; v2: number; ref: number; clean: number };
  noRev?: boolean;
  noSpoil?: boolean;
  autoFlap?: boolean;
  /** Worked out from the figures above. */
  wheelBase?: number;
  wheels?: Wheel[];
  hard?: { at: Vec; why: string }[];
}
/** Its name, and the main colour when it is not the maker's own paint. */
export type Livery = [name: string, colour: Vec | null];

// ---------- a flight ----------
export type StartPlace = 'stand' | 'runway' | 'final' | 'ils' | 'air' | 'cruise';
/** What the start screen, a lesson, a challenge or a job asks the simulator to set up. */
export interface FlightOptions {
  type: string;
  livery?: number;
  from: string;
  to?: string | null;
  runway?: string;
  arrive?: string;
  stand?: string;
  start: string;
  state?: string;
  dist?: number;
  weather?: number;
  wind?: number;
  from_?: number;
  gust?: number;
  hour?: number;
  fuel?: number;
  payload?: number;
  traffic?: boolean;
  auto?: boolean;
  callsign?: string;
  fail?: string[];
  challenge?: any;
  event?: any;
  lesson?: any;
  job?: any;
  home?: boolean;
  /** Waypoints chosen by the player. */ via?: { x: number; z: number; n?: number }[];
  /** Set while the flight goes on from where this aircraft was left. */
  kept?: string;
  /** From a shared link: the season of that flight, in place of the one in the settings. */
  season?: number;
  /** From a shared link, for start 'spot': the exact place. Height above the sea in metres, speed through the air in m/s. */
  spot?: {
    air: boolean;
    x: number;
    z: number;
    alt: number;
    heading: number;
    speed: number;
    flaps: number;
    gear: boolean;
    view: string;
  };
}
/** `i` is an index into WEATHER; wind in knots, from in degrees. */
export interface Weather {
  i: number;
  wind: number;
  from: number;
  gust: number;
  auto?: boolean;
  /** Wind before the weather began to change by itself, and the wind and gusts it is moving to. */ calm?: number;
  aim?: [number, number];
}
/** Reads a setting that the page keeps in this browser. */
export interface Settings {
  [name: string]: any;
}

// ---------- the aircraft in motion ----------
/** One engine: spool speeds from 0 to 1, exhaust temperature in degrees, fuel flow in kg/s. */
export interface EngineState {
  run: boolean;
  n1: number;
  n2: number;
  egt: number;
  flow: number;
  fire: boolean;
  fail: boolean;
  start: number;
  lever: any;
  /** Turboprop and helicopter. */
  np?: number;
  torque?: number;
  feather?: number;
  pitchAt?: number;
  /** Afterburner. */
  ab?: number;
  thrust?: number;
  spin?: number;
  held?: any;
  p?: number;
}
export interface Controls {
  pitch: number;
  roll: number;
  yaw: number;
  throttle: number;
  lever: any;
  brake: number;
  park: boolean;
  auto: number;
  reverse: boolean;
  flaps: number;
  gear: boolean;
  spoilers: number;
  armed: boolean;
  trim: number;
  steer: number;
  [more: string]: any;
}
/** What the ground and the air are like at a place; handed to the flight model by the simulator. */
export interface World {
  ground(x: number, z: number): number;
  wet(x: number, z: number): boolean;
  paved(x: number, z: number): boolean;
  wind(p: Vec): Vec;
  cloud(p: Vec): number;
  hits(p: Vec, t: AircraftType): any;
  slick: number;
  warm: number;
  [more: string]: any;
}
