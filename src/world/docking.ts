// The electronic display on the post ahead of a stand: type, which way to steer, and how far there is to go.
import { Shape, canvas, clamp, texture } from '../core/core';
import { Prop } from './traffic';
import { at } from './airport';
import type { Stand } from '../core/domain';
import type { Terrain } from './terrain';
import type * as THREE from 'three';

const W = 200,
  H = 192,
  AMBER = '#ffb020',
  GREEN = '#3dff6e',
  RED = '#ff3b28';
/** Size of the display and its place on the post, metres. */
export const BOARD = { w: 2.3, h: 2.2, y: 3.6, z: 0.36 };

export interface Docking {
  type: string;
  /** Metres still to roll. */
  left: number;
  /** Metres to the right of the line. */
  side: number;
  speed: number;
  parked: boolean;
}

export class DockingDisplay {
  prop: Prop;
  cv = canvas(W * 2, H * 2);
  tex: THREE.Texture;
  was = '';
  constructor(terrain: Terrain) {
    const a = BOARD.w / 2,
      { y, h, z } = BOARD;
    this.tex = texture(this.cv);
    this.prop = new Prop(
      terrain,
      new Shape().look('#ffffff', 7).quad([-a, y, z], [a, y, z], [a, y + h, z], [-a, y + h, z], [0, 1, 1, 1, 1, 0, 0, 0]),
      false,
    );
    this.prop.u.uSkin.value = this.tex;
    this.prop.u.uCabin.value = 1.5; // it is lit by itself, by day as well
  }
  show(eye: THREE.Vector3, terrain: Terrain, s: Stand, d: Docking) {
    const [x, z] = at(s.f, s.jet ? 12.5 : 11.5, 0);
    this.prop.show(true);
    this.prop.put(eye, x, terrain.ground(x, z), z, s.f.h);
    this.draw(d);
  }
  hide() {
    this.prop.show(false);
  }
  draw(d: Docking) {
    const near = d.left < 60,
      step = d.left < 10 ? 0.2 : d.left < 20 ? 0.5 : 1,
      m = Math.max(0, Math.round(d.left / step) * step),
      off = clamp(Math.round(d.side / 0.25) * 0.25, -4, 4),
      say = d.parked
        ? 'OK'
        : d.left < -1.2
          ? 'TOO FAR'
          : d.left < 0.6
            ? 'STOP'
            : d.speed > (d.left < 12 ? 1.8 : 4.2) && d.left < 32
              ? 'SLOW'
              : '',
      now = [d.type, near ? m : 'far', off, say].join();
    if (now === this.was) return;
    this.was = now;
    const g = this.cv.getContext('2d');
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.fillStyle = '#050607';
    g.fillRect(0, 0, W, H);
    const T = (t: string, x: number, y: number, s: number, c: string) => {
      g.font = `700 ${s}px "Courier New", monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = c;
      g.fillText(t, x, y);
    };
    T(d.type, 100, 24, 40, AMBER);
    if (say === 'OK' || say === 'STOP' || say === 'TOO FAR') {
      const c = say === 'OK' ? GREEN : RED;
      T(say, 100, 112, say === 'TOO FAR' ? 44 : 72, c);
      if (say === 'STOP') {
        g.fillStyle = RED;
        for (const x of [8, 164]) g.fillRect(x, 60, 28, 104);
      }
    } else {
      // the lead-in line, the aircraft beside it and an arrow for the way to steer
      const x0 = 62;
      g.fillStyle = AMBER;
      const k = near ? clamp(m / 30, 0, 1) : 1;
      g.fillRect(x0 - 4, 56, 8, 104 * k);
      g.fillRect(x0 - 22, 52, 44, 6);
      const x = x0 + off * 9;
      g.fillStyle = Math.abs(off) < 0.5 ? GREEN : AMBER;
      g.beginPath();
      g.moveTo(x, 150);
      g.lineTo(x + 16, 176);
      g.lineTo(x - 16, 176);
      g.fill();
      if (Math.abs(off) >= 0.5) {
        const s = off > 0 ? -1 : 1,
          a = x0 + s * 34;
        g.fillStyle = RED;
        g.beginPath();
        g.moveTo(a + s * 18, 108);
        g.lineTo(a, 90);
        g.lineTo(a, 126);
        g.fill();
      }
      T(near ? (m < 20 ? m.toFixed(1) : String(m)) : '> 60', 146, 96, near ? 40 : 30, AMBER);
      T('M', 146, 128, 22, AMBER);
      if (say) T(say, 146, 160, 32, RED);
    }
    // single lamps with dark gaps between them
    g.fillStyle = 'rgba(0,0,0,0.45)';
    for (let i = 0; i < W; i += 4) g.fillRect(i, 0, 1, H);
    for (let i = 0; i < H; i += 4) g.fillRect(0, i, W, 1);
    this.tex.needsUpdate = true;
  }
  dispose() {
    this.prop.dispose();
    this.tex.dispose();
  }
}
