// The phone as a window: its own motion turns the view. Where the phone points is measured against gravity and a heading, and only the change since the last frame
// is handed on. So nothing jumps when it is switched on, and a thumb can still turn the view further.
import { clamp, mod } from './r2-gl.js';
const PI = Math.PI, D = PI / 180, wrap = a => mod(a + PI, 2 * PI) - PI;
export class Gyro {
  constructor() { this.on = false; this.raw = this.f = null; this.quarter = 0; this.odd = 0; this.hear = e => this.read(e); this.turned = () => { this.quarter = this.asked(); this.odd = 0; }; }
  get can() { return typeof DeviceOrientationEvent !== 'undefined' && isSecureContext && matchMedia('(pointer: coarse)').matches; }
  asked() { return mod(Math.round((window.orientation ?? screen.orientation?.angle ?? 0) / 90), 4); } // quarter turns of the screen against the phone
  // to be called straight from a tap: an iPhone asks once whether the page may read its motion. gives back on, denied or none
  async start() {
    const E = DeviceOrientationEvent; if (E.requestPermission) { let r = ''; try { r = await E.requestPermission(); } catch { } if (r !== 'granted') return r === 'denied' ? 'denied' : 'none'; }
    this.raw = this.f = null; this.turned(); addEventListener('deviceorientation', this.hear); addEventListener('orientationchange', this.turned); screen.orientation?.addEventListener?.('change', this.turned);
    const t0 = performance.now(); while (!this.raw && performance.now() - t0 < 1500) await new Promise(r => setTimeout(r, 40)); if (!this.raw) { this.stop(); return 'none'; } this.on = true; return 'on';
  }
  stop() { this.on = false; this.raw = this.f = null; removeEventListener('deviceorientation', this.hear); removeEventListener('orientationchange', this.turned); screen.orientation?.removeEventListener?.('change', this.turned); }
  read(e) {
    if (e.alpha === null || e.beta === null || e.gamma === null) return; const a = e.alpha * D, b = e.beta * D, c = e.gamma * D, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
    // the phone's own axes in the room: x to the right of the screen, y to its top, z out of it. up is z of the room
    const X = [ca * cc - sa * sb * sc, cc * sa + ca * sb * sc, -cb * sc], Y = [-cb * sa, ca * cb, sb], Z = [cc * sa * sb + ca * sc, sa * sc - ca * cc * sb, cb * cc];
    // which edge of the screen is up. the browser says so, gravity has the last word (folding phones, odd tablets)
    const top = [Y[2], X[2], -Y[2], -X[2]], best = top.indexOf(Math.max(...top)), now = performance.now(); if (best !== this.quarter && top[best] - top[this.quarter] > .55) { this.odd ||= now; if (now - this.odd > 450) { this.quarter = best; this.odd = 0; } } else this.odd = 0;
    const q = this.quarter, k = [1, 0, -1, 0][q], s = [0, 1, 0, -1][q], r = X.map((v, i) => k * v - s * Y[i]), f = Z.map(v => -v), h = Math.hypot(r[0], r[1]); if (h < .2) return;
    // straight ahead on the level: from the line of sight, and from the side axis when the phone looks nearly straight up or down. then up as seen by a level head
    let ex = -r[1] / h, ey = r[0] / h; const fh = Math.hypot(f[0], f[1]), t = clamp((fh - .2) / .35), w = t * t * (3 - 2 * t) * Math.sign(f[0] * ex + f[1] * ey) / (fh || 1); ex = ex * (1 - Math.abs(w) * fh) + f[0] * w; ey = ey * (1 - Math.abs(w) * fh) + f[1] * w; const l = Math.hypot(ex, ey) || 1; ex /= l; ey /= l;
    const u = [-ex * f[2], -ey * f[2], ey * f[1] + ex * f[0]];
    this.raw = { y: Math.atan2(ey, ex), p: Math.atan2(f[2], f[0] * ex + f[1] * ey), r: Math.atan2(r[0] * u[0] + r[1] * u[1] + r[2] * u[2], r[0] * ey - r[1] * ex), q };
  }
  // change of heading and tilt since the last frame, and how far the head leans. calm when the hand is calm, quick when it moves
  step(dt) {
    const R = this.raw; if (!R) return [0, 0, 0]; let f = this.f; if (!f || f.q !== R.q) { this.f = { q: R.q, y: R.y, p: R.p, r: R.r, ly: R.y, lp: R.p, lr: R.r, vy: 0, vp: 0, vr: 0, g: f ? f.g : 0 }; return [0, 0, clamp(R.r, -.9, .9) * this.f.g]; }
    const go = k => { const v = wrap(R[k] - f['l' + k]) / dt; f['l' + k] = R[k]; f['v' + k] += (v - f['v' + k]) * (1 - Math.exp(-dt / .05)); let d = wrap(R[k] - f[k]); d -= clamp(d, -.0008, .0008); d *= 1 - Math.exp(-2 * PI * (2.4 + 15 * Math.abs(f['v' + k])) * dt); f[k] = wrap(f[k] + d); return d; };
    const y = go('y'), p = go('p'); go('r'); f.g = Math.min(1, f.g + dt / .7); const g = f.g * f.g * (3 - 2 * f.g); return [y, p, clamp(f.r, -.9, .9) * g];
  }
}
