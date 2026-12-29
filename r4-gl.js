// Small math and WebGL2 helpers. Matrices are column major, the world is metres with Z up.
export const m4 = {
  perspective(o, fovy, aspect, near, far) { const f = 1 / Math.tan(fovy / 2); o.fill(0); o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1; o[14] = 2 * far * near / (near - far); return o; },
  look(o, e, d, lean = 0) { // eye, unit direction and how far the head leans to the side
    let sx = d[1], sy = -d[0], sz = 0; const l = Math.hypot(sx, sy) || 1; sx /= l; sy /= l; let ux = sy * d[2], uy = -sx * d[2], uz = sx * d[1] - sy * d[0]; if (lean) { const c = Math.cos(lean), s = Math.sin(lean), a = sx, b = sy; sx = c * a + s * ux; sy = c * b + s * uy; sz = s * uz; ux = c * ux - s * a; uy = c * uy - s * b; uz = c * uz; }
    o[0] = sx; o[4] = sy; o[8] = sz; o[1] = ux; o[5] = uy; o[9] = uz; o[2] = -d[0]; o[6] = -d[1]; o[10] = -d[2]; o[3] = o[7] = o[11] = 0; o[15] = 1;
    o[12] = -(sx * e[0] + sy * e[1] + sz * e[2]); o[13] = -(ux * e[0] + uy * e[1] + uz * e[2]); o[14] = d[0] * e[0] + d[1] * e[1] + d[2] * e[2]; return o;
  },
  mul(o, a, b) { for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
  inv(o, m) { const a = m, b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6], b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14], d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d; o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d; o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d; o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d; return o; },
  flipZ(o, a) { for (let i = 0; i < 16; i++) o[i] = i >= 8 && i < 12 ? -a[i] : a[i]; return o; },
  planes(o, m) { // six frustum planes, normalised, as 24 floats
    for (let i = 0; i < 6; i++) { const r = i >> 1, s = i & 1 ? -1 : 1; let x = m[3] + s * m[r], y = m[7] + s * m[4 + r], z = m[11] + s * m[8 + r], w = m[15] + s * m[12 + r]; const l = Math.hypot(x, y, z); o[i * 4] = x / l; o[i * 4 + 1] = y / l; o[i * 4 + 2] = z / l; o[i * 4 + 3] = w / l; } return o;
  }
};
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mod = (a, n) => ((a % n) + n) % n;
export function program(gl, vs, fs, label = '', def = '') {
  const p = gl.createProgram(), md = /uVis/.test(vs) && gl.getExtension('WEBGL_multi_draw') ? '#extension GL_ANGLE_multi_draw : require\n#define MD\n' : '';
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, '#version 300 es\n' + (t === gl.VERTEX_SHADER ? md : '') + def + s); gl.compileShader(h); gl.attachShader(p, h); }
  gl.linkProgram(p); p.label = label; return p;
}
export function finish(gl, p) { // called once the driver had time to compile
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const l = gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p); throw new Error('Shader ' + p.label + ': ' + l.slice(0, 1200)); }
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i).name; u[a.replace('[0]', '')] = gl.getUniformLocation(p, a); } const k = gl.getUniformBlockIndex(p, 'Mats'); if (k !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, k, 0); p.u = u; return p;
}
export const made = { n: 0 }; // counts new textures: each of them disturbs what was bound before
export function tex(gl, target, { min = gl.LINEAR, mag = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, aniso = 0 } = {}) {
  made.n++; const t = gl.createTexture(); gl.bindTexture(target, t); gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap); if (target === gl.TEXTURE_3D) gl.texParameteri(target, gl.TEXTURE_WRAP_R, wrap);
  const e = aniso && gl.getExtension('EXT_texture_filter_anisotropic'); if (e) gl.texParameterf(target, e.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(aniso, gl.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return t;
}
