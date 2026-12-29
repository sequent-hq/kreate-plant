// Photo mode. The clock stands still and the studio works out what the visitor sees ray by ray. None of this is loaded before the first picture is asked for.
import * as shaders from './r2-shaders.js';
import * as gl from './r2-gl.js';
import * as humanoid from './r2-humanoid.js';
import { fetchGeo, fetchJson } from './r2-plant.js';
import { Studio } from './r2-studio.js';
import { decode } from './r2-rt.js';
const rest = (ms = 30) => new Promise(r => setTimeout(r, ms));
// a touch away from the moving picture, the way the finished photo series is developed
const LOOK = [{ film: [1, 1, 1.008, 1.01], wb: [1.054, 1.072, 1.107] }, { film: [1, 1, 1.008, 1.01], wb: [.978, .987, .939], ev: .3 }];
let geo = null, room = null, dark = null, pace = 0; // pace: milliseconds for a million points with one sample each
// the best pace this device has shown, by day and with the lights out
const known = k => { try { return +localStorage.getItem('kr-pace-' + k) || 0; } catch { return 0; } }, note = (k, v) => { try { const w = known(k); if (!w || v < w) localStorage.setItem('kr-pace-' + k, v.toFixed(1)); } catch { } };
async function open(AF, night, say) {
  if (room && dark === night) return room; const P = AF.plant; say('ready'); AF.mark?.('shapes'); const [g, l] = await Promise.all([geo || fetchGeo(P.M), fetchJson(`data/lights-${night ? 'night' : 'day'}.json`)]); if (!geo) { geo = decode(g, P.M); await rest(); }
  if (room) { room.free(true); room = null; } const S = new Studio(AF, { shaders, gl, humanoid }, geo, new Float32Array(l), night); await rest(); AF.mark?.('programs'); await S.open(night); S.T.mark = AF.mark; room = S; dark = night; return S;
}
const even = v => Math.max(2, Math.round(v / 2) * 2), sizes = (a, L) => a >= 1 ? [L, even(L / a)] : [even(L * a), L];
// view: eye, dir, fov, t, a (width by height). crew: with the humanoids or without. long: length of the long side. peek gets a quick first look
export async function take(AF, view, { long = 3840, first = 1440, night = false, crew = true, care = false, say = () => { }, peek = null, stop = () => false }) {
  const S = await open(AF, night, say), rest_ = care ? 25 : 12, time = (w, h, n) => (pace * w * h * 1.1 / 1e6 + rest_ * Math.ceil(w * h / 2.3e6)) * n / 1e3; if (stop()) { AF.mark?.(null); return null; } const tile = care ? 192 : 512; if (care) S.rest = 25; const { a, fov } = view, mm = 18 / Math.tan(fov / 2) / Math.max(a, 1), spec = { ...LOOK[+night], eye: view.eye, at: view.eye.map((v, i) => v + view.dir[i]), mm, t: view.t, sun: .7, grain: .15 };
  const all = AF.crew.bots; if (!crew) AF.crew.bots = [];
  try {
    let quick; { const [W, H] = sizes(a, first), n = night ? 32 : 20; AF.mark?.('stage'); if (!await S.take(spec, { W, H, n, tile, stop })) return null; pace = Math.max(.5, (S.per || S.ms / n) - rest_) / (W * H / 1e6); quick = { blob: await S.blob('image/jpeg', .92), W, H, n, ms: S.ms }; if (peek) await peek(quick.blob); }
    // graphics drivers work with a quick draft of new code at first and put the finished one in half a minute later, up to twenty times as fast. a photo that would come out smaller because of that is worth the wait
    { const key = night ? 'n' : 'd', [w, h] = sizes(a, Math.min(long, 3840)), t0 = performance.now(); while (time(w, h, night ? 160 : 100) > 75 && pace > known(key) * 1.6 && performance.now() - t0 < 5e4) { say('ready'); await rest(1500); if (stop() || !await S.take(spec, { W: quick.W, H: quick.H, n: 5, tile, stop })) return null; pace = Math.max(.5, S.per - rest_) / (quick.W * quick.H / 1e6); } note(key, pace); }
    if (time(...sizes(a, 1920), 56) > 240) return quick; // a card that needs minutes for the smallest good picture is spared it, the first look is the photo then
    // as many samples as fit into a good minute, a slow card gets a smaller picture before it gets a rough one
    let L = long, n = night ? 208 : 128, W, H; const cost = () => { [W, H] = sizes(a, L); return time(W, H, n); }; const most = long > 4000 ? 420 : 75; while (cost() > most && n > 56) n = Math.round(n * .8); while (cost() > most && L > 1920) L = Math.round(L * .8 / 2) * 2; cost();
    const px = 2.3e6, k = Math.ceil(W * H / px), nx = a >= 1 ? Math.ceil(Math.sqrt(k)) : Math.max(1, Math.floor(Math.sqrt(k))), ny = Math.ceil(k / nx); if (!await S.take(spec, { W, H, n, tile, part: [nx, ny], stop, say: (u, s) => say('taking', u, u > .02 ? s / u - s : cost()) })) return null;
    say('develop', 1); await rest(); return { blob: await S.blob('image/jpeg', .95), W, H, n, ms: S.ms };
  } finally { AF.crew.bots = all; if (!AF.plant.gl.isContextLost()) AF.mark?.(null); S.free(); }
}
