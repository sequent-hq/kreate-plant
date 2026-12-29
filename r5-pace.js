// Holds an even beat at the best picture a device can carry. Nothing here knows about the plant: it hears how long each frame took and answers with a step and a scale.
// It gives way in this order: single frames get smaller, a fast display is served at every other beat, then a lighter step is drawn, and thirty pictures a second come last.
// Chips with a clock are steered by how busy they are. Phones mostly have none, there only the beat tells: the picture grows while every frame is in time, goes one
// notch back as soon as some come late, and tries again later, after a longer wait each time that did not last.
import { clamp } from './r5-gl.js';
export class Pace {
  // steps: number of steps, 0 is the best. full(t): sharpest scale at a step. low: smallest share of it. usable(t): step can be drawn here. apply(t, scale): draw like this from now on. phone: a display at a hundred and twenty is always served at sixty
  constructor({ steps, full, low, usable = () => true, apply, phone = false, top = 0 }) { Object.assign(this, { steps, full, low, usable, apply, phone, top }); this.beat = 1000 / 60; this.every = 1; this.t = 0; this.scale = 1; this.gaps = new Float32Array(480); this.gi = 0; this.recent = []; this.rest = 0; this.calm(); this.wait = 8; this.hold = 0; this.deaf = 0; this.trial = null; this.even = 0; this.pause = 30; this.n = 0; this.cool = 0; this.tested = this.rose = -99; this.time = 0; }
  calm() { this.late = this.slip = this.drip = 0; this.load = .7; this.worn = 0; this.room = 0; }
  begin(t, scale, every, cool = 30) { this.even = every > 1 && this.beat < 11 ? 1e9 : 0; this.t = t; this.scale = scale; this.every = every; this.cool = cool; this.trial = null; this.hold = 0; this.wait = 8; this.calm(); this.put(); }
  put() { this.apply(this.t, this.scale); }
  down() { let t = this.t + 1; while (t < this.steps && !this.usable(t)) t++; return t < this.steps ? t : -1; }
  up() { let t = this.t - 1; while (t >= 0 && !this.usable(t)) t--; return t >= this.top ? t : -1; }
  mid(n = 40) { const s = this.recent.slice(-n).sort((a, b) => a - b); return s[s.length >> 1] || 16.7; }
  // the display runs on a fixed beat. gaps are snapped to it, so motion advances in equal steps even when a timer wobbles. gives back the time to move on by
  step(ms, gpu = 0, cpu = 0) {
    this.gaps[this.gi++ % this.gaps.length] = ms; const r = this.recent; r.push(ms / this.every); // counted in beats, so a change of rhythm does not confuse the measure
    if (r.length > 61) r.shift();
    if (this.gi % 30 === 0 && r.length > 40) { const s = r.slice().sort((a, b) => a - b), lo = s[6], mid = s[s.length >> 1]; if (lo < this.beat * .8 && lo > 3) { this.beat = lo; if (this.phone && lo < 11 && this.every < 2) this.every = 2; } else if (mid > this.beat * 1.6 && gpu && gpu < this.beat * this.every * .5 && cpu < this.beat * .5) this.beat = mid; }
    const b = this.beat, n = Math.max(1, Math.round(ms / b)); return Math.abs(ms - n * b) < b * .34 ? n * b : ms;
  }
  // after every frame: how long since the last one, and how long the chip worked on it if it can tell. 'quiet' asks for a few beats without drawing, 'time' for a few pictures timed to their end
  frame(ms, g) {
    const { beat, every } = this, span = beat * every, bad = ms > span + beat * .35 ? 1 : 0, s = Math.min(ms, 100) / 1000; this.time += s; this.late += (bad - this.late) * .05; this.slip += (bad - this.slip) * .008; this.drip += (bad - this.drip) * .0017; this.hold -= s; this.deaf -= s; if (g > 0) return this.clocked(g, span); if (g < 0) { if (this.cool > 0) this.cool--; return ''; } // there is a clock, it just has not answered yet
    this.worn = this.slip > .018 ? this.worn + 1 : 0; const T = this.trial;
    if (T && (this.late > .14 || this.slip > .03)) { this.trial = null; if (T.half) { this.hold = 4; this.even = this.time + (this.pause = Math.min(480, this.pause * 2)); } else { this.hold = this.wait; this.wait = Math.min(300, this.wait * 2); } this.t = T.t; this.scale = Math.max(this.full(this.t) * this.low, T.scale * .985); this.every = T.every; this.settle(); return ''; } // the last step up did not last
    if (this.cool > 0) { this.cool--; return ''; } if (T && this.time - T.at > 5) this.trial = null; const hard = this.late > .3, soft = (this.worn > 90 || this.drip > .0085) && this.deaf <= 0;
    if (hard && this.mid() > beat * 1.6 && this.time - this.tested > 6) { this.tested = this.time; this.rest = 6; this.blank = []; return 'quiet'; } // is it the picture, or has the display itself slowed down?
    if (hard) { this.back(true); return ''; } if (soft) { this.gentle = this.worn <= 90; this.worn = 0; this.cool = 5; return 'time'; }
    if (this.late < .01 && this.slip < .008 && this.hold <= 0) this.climb(); return '';
  }
  // now and then a frame comes late: only if the pictures themselves take too long does a lighter one help
  timed(ms) { if (ms < this.beat * this.every * .75) { this.deaf = 60; return; } this.back(false); this.gentle = false; }
  settle(cool = 24) { this.calm(); this.cool = cool; this.put(); }
  back(hard) {
    const lo = this.full(this.t) * this.low; if (this.scale > lo * 1.01) this.scale = Math.max(lo, this.scale * (hard ? .82 : this.gentle ? .97 : .94)); else if (this.beat < 11 && this.every < 2) this.every = 2; else if (this.down() > 0) { this.t = this.down(); this.scale = this.full(this.t) * Math.max(.56, this.low); } else if (this.every < 2 && this.beat < 25) { this.every = 2; this.even = this.time + (this.pause = Math.min(480, (this.pause || 30) * 2)); } else { this.cool = 60; this.calm(); return; } this.hold = Math.max(this.hold, 4); this.settle();
  }
  climb() {
    const o = this.full(this.t), keep = { t: this.t, scale: this.scale, every: this.every, at: this.time }; if (this.every > 1 && this.beat >= 11 && this.time > this.even) { this.every = 1; this.t = this.steps - 1; while (!this.usable(this.t)) this.t--; this.scale = this.full(this.t) * this.low; keep.half = true; } // from every other beat back to every beat
    else if (this.scale < o * .995) this.scale = Math.min(o, this.scale * 1.045); else if (this.up() >= 0) { this.t = this.up(); this.scale = this.full(this.t) * .62; } else { if (this.hold < -60 && this.wait > 8) { this.wait /= 2; this.hold = 0; } return; } this.trial = keep; this.settle(48);
  }
  // a few beats without any drawing show the pace of the display alone
  quiet(ms) { this.blank.push(ms); if (--this.rest) return; const s = this.blank.slice(2).sort((a, b) => a - b), m = s[s.length >> 1]; if (m > this.beat * 1.6) { this.beat = Math.min(m, 50); this.every = 1; this.recent.length = 0; this.calm(); this.cool = 30; this.hold = 0; } else { this.back(true); } }
  clocked(g, span) {
    if (this.was && this.time - this.rose < 5 && (g > span * .96 || this.late > .14)) { [this.t, this.scale] = this.was; this.was = null; this.hold = this.wait; this.wait = Math.min(300, this.wait * 2); this.calm(); this.cool = 30; this.put(); return ''; } // the better step was too much: straight back, and a longer wait before the next try
    const { beat, every } = this, o = this.full(this.t), lo = o * this.low, swift = beat < 5.6 && !this.phone; this.load += (Math.max(g / span, this.late > .3 && g > span * .55 ? 1 : 0) - this.load) * .10;
    if (every > 1 && g < beat * .60 && this.late < .03 && !(this.phone && beat < 11)) { if (++this.room > 120) { this.every = 1; this.room = 0; this.load = g / beat; this.cool = 60; return ''; } } else this.room = 0; if (this.cool > 0) { this.cool--; return ''; }
    if (every < 2 && beat < 11 && this.t > this.top && this.up() >= 0) { this.every = 2; this.even = this.time + this.pause; this.cool = 20; return ''; } // the full rhythm of a fast display is only for those who draw the best step
    if (every > 1 && beat < 11 && !swift && !this.phone && this.time > this.even && this.load < .8 && this.up() < 0 && this.scale > o * .97) { this.every = 1; this.scale = lo * 1.08; this.calm(); this.cool = 40; this.put(); return ''; } // a fast display was given up once, perhaps it can be had back
    if (this.load > .92) {
      if (swift && every < 2) { this.every = 2; this.scale = Math.min(o, this.scale * Math.sqrt(1.64 / this.load)); } // past a hundred and eighty pictures a second nobody sees one more, but everybody sees a sharper one
      else if (this.phone && beat < 11 && every < 2) this.every = 2; else if (this.scale > lo * 1.01) this.scale = Math.max(lo, this.scale * clamp(Math.sqrt(.74 / this.load), .7, .95)); else if (beat < 11 && every < 2) { this.every = 2; this.even = this.time + (this.pause = Math.min(600, this.pause * 2)); } else if (this.down() > 0) { this.t = this.down(); this.scale = this.full(this.t) * .7; if (this.time - this.rose < 20) { this.hold = this.wait; this.wait = Math.min(300, this.wait * 2); } else this.hold = 5; } else if (every < 2 && beat < 25) this.every = 2; else { this.cool = 20; return ''; } this.calm(); this.cool = 20; this.put();
    } else if (this.load < .80 && this.late < .03) {
      if (this.up() >= 0 && this.hold <= 0 && this.scale > o * .85) { this.was = [this.t, this.scale]; this.t = this.up(); this.scale = this.full(this.t) * Math.max(.62, this.low); this.rose = this.time; this.load = .7; this.cool = 60; this.put(); } // a better step with smaller single frames looks better than the other way round
      else if (this.load < .72 && this.scale < o * .995) { this.scale = Math.min(o, this.scale * clamp(Math.sqrt(.82 / this.load), 1.02, 1.08)); this.load = .66; this.cool = 50; this.put(); }
    } return '';
  }
}
