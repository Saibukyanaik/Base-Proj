// 3D fly-over film. Every frame is a pure function of t: window.seek(t) draws it.
'use strict';
const W = 1440, HS = 1152, CX = 720, CY = 576, FOC = 1880, DUR = 14.5;
const DEG = Math.PI / 180;
const params = new URLSearchParams(location.search);
let SUB = +(params.get('sub') || 16);         // motion-blur subframes
const SHUTTER = 0.7 / 60;                      // 0.7 of a frame

// ---------- math helpers ----------
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const v3 = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

let D, PH, HERO_H, LY0, V, LY_TABLE, DT = 1 / 2000;

// ---------- speed curve (share of cruise) ----------
function speed(t) {
  if (t < 0) return 0;
  if (t < 0.6) return 0.5 * sss(0, 0.6, t);           // eases in from rest
  if (t < 1.25) return 0.5;
  if (t < 1.6) return 0.5 + 0.5 * sss(1.25, 1.6, t);  // doubles to cruise
  if (t < 7.3) return 1.0;                            // one steady speed
  if (t < 8.3) return 1.0 - 0.88 * sss(7.3, 8.3, t);  // eases off to 0.12
  return 0.12;
}
function buildTable() { // integral of speed, seconds-at-cruise
  const n = Math.ceil(DUR / DT) + 2; LY_TABLE = new Float64Array(n);
  let acc = 0;
  for (let i = 1; i < n; i++) { const t = (i - 0.5) * DT; acc += speed(t) * DT; LY_TABLE[i] = acc; }
}
function integ(t) { const f = clamp(t, 0, DUR) / DT, i = Math.floor(f); return lerp(LY_TABLE[i], LY_TABLE[i + 1], f - i); }
const lyGlide = t => LY0 + V * integ(t);

// ---------- camera ----------
const D0 = 1360, D1 = 1700, TILT = 56 * DEG;
const dFlight = t => D0 + (D1 - D0) * (1 - Math.pow(1 - clamp(t / 7.75, 0, 1), 3)); // eases out, never back in
let D_OVER, D_CARD, RISE_NORM, TOP0, LOGD_947;
const CARD_TOP = 283, CARD_W = 1018;
// smooth trapezoid speed for the rise: up 7.75-8.35, even 8.35-8.95, down to 0 at 9.25
function riseV(t) {
  if (t < 7.75 || t > 9.25) return 0;
  if (t < 8.35) return Math.sin(Math.PI / 2 * (t - 7.75) / 0.6) ** 2;
  if (t < 8.95) return 1;
  return Math.cos(Math.PI / 2 * (t - 8.95) / 0.3) ** 2;
}
let RISE_TAB;
function buildRise() {
  const n = Math.ceil(1.5 / DT) + 2; RISE_TAB = new Float64Array(n); let acc = 0;
  for (let i = 1; i < n; i++) { acc += riseV(7.75 + (i - 0.5) * DT) * DT; RISE_TAB[i] = acc; }
  RISE_NORM = acc;
}
function riseFrac(t) { const f = clamp(t - 7.75, 0, 1.5) / DT, i = Math.floor(f); return lerp(RISE_TAB[i], RISE_TAB[Math.min(i + 1, RISE_TAB.length - 1)], f - i) / RISE_NORM; }

const CREEP = Math.log(1.035) / 0.22; // log-distance per second during the overhead creep
function camera(t) {
  let theta, d, ly;
  if (t < 9.25) {
    theta = TILT * (1 - sss(8.15, 8.95, t));
    const lf = Math.log(dFlight(t));
    d = Math.exp(lf + (Math.log(D_OVER) - Math.log(D1)) * riseFrac(t));
    const lg = lyGlide(t);
    const k = (HS - 42 - CY) / FOC;
    const a = k * d / (Math.cos(theta) + k * Math.sin(theta));
    const lyPin = PH - a;                       // page bottom held on the 42px line
    ly = lerp(lg, lyPin, sss(8.3, 8.65, t));
  } else if (t < 9.47) {
    theta = 0; d = Math.exp(Math.log(D_OVER) - CREEP * (t - 9.25)); ly = PH / 2;
  } else if (t < 9.97) {
    theta = 0;
    const p = (t - 9.47) / 0.5;
    const q = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;   // quadratic in-out
    const total = LOGD_947 - Math.log(D_CARD), creepPart = CREEP * 0.5 * p;
    d = Math.exp(LOGD_947 - creepPart - (total - CREEP * 0.5) * q);
    const top = lerp(TOP0, CARD_TOP, sss(0.55, 1.0, p));
    ly = (CY - top) * d / FOC;                   // page top pinned at `top`
  } else {
    theta = 0;
    d = D_CARD * Math.exp(-Math.log(1.02) * (0.5 - 0.5 * Math.cos(Math.PI * clamp((t - 9.97) / 4.53, 0, 1))));
    ly = (CY - CARD_TOP) * d / FOC;
  }
  const L = v3(CX, ly, 0);
  const st = Math.sin(theta), ct = Math.cos(theta);
  const C = add(L, v3(0, d * st, d * ct));
  return { t, theta, d, ly, C, r: v3(1, 0, 0), u: v3(0, -ct, st), f: v3(0, -st, -ct), focus: d };
}
function project(cam, P) {
  const v = sub(P, cam.C), z = dot(v, cam.f);
  return [CX + FOC * dot(v, cam.r) / z, CY - FOC * dot(v, cam.u) / z, z];
}
function unprojectZ(cam, sx, sy, z) { // screen point at world height z
  const dz = cam.f[2] + cam.u[2] * (CY - sy) / FOC + cam.r[2] * (sx - CX) / FOC;
  return unproject(cam, sx, sy, (z - cam.C[2]) / dz);
}
function unproject(cam, sx, sy, depth) {
  return add(cam.C, add(mul(cam.f, depth), add(mul(cam.r, (sx - CX) * depth / FOC), mul(cam.u, (CY - sy) * depth / FOC))));
}

// ---------- WebGL ----------
const gl = document.getElementById('gl').getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, premultipliedAlpha: false });
const out = document.getElementById('out'), octx = out.getContext('2d');
gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_float_blend');
const ANISO = gl.getExtension('EXT_texture_filter_anisotropic');

function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + src); return s; }
function prog(vs, fs) {
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}
const HAZE = `vec3 haze(vec2 fc){ vec2 q=(fc-vec2(720.,576.))/vec2(720.,576.); float t=clamp(length(q)/1.4142,0.,1.);
  return mix(vec3(0.976,0.984,0.984),vec3(0.949,0.953,0.965),smoothstep(0.,1.,t)); }`;
const SCENE_VS = `#version 300 es
in vec2 c; uniform vec3 P0,Ex,Ey,C,R,U,Fw; uniform vec4 uvr; uniform float foc;
out vec2 uv; out vec3 wp; out float dep;
void main(){ vec3 w=P0+c.x*Ex+c.y*Ey; wp=w; uv=uvr.xy+c*uvr.zw; vec3 v=w-C; float z=dot(v,Fw); dep=z;
  gl_Position=vec4(dot(v,R)*foc/720.,dot(v,U)*foc/576.,0.,z); }`;
const SCENE_FS = `#version 300 es
precision highp float; in vec2 uv; in vec3 wp; in float dep;
uniform sampler2D tex; uniform int mode; uniform float alpha, fadeY, fadeAmt, lod, opac; uniform vec3 color;
uniform vec4 mrect; uniform float mrad; uniform vec2 texSize; uniform float sblur, focusD;
layout(location=0) out vec4 o; layout(location=1) out vec4 od;
${HAZE}
float rrect(vec2 p, vec4 r, float rad){ vec2 c=(r.xy+r.zw)*.5, h=(r.zw-r.xy)*.5; vec2 q=abs(p-c)-h+rad; return length(max(q,0.))+min(max(q.x,q.y),0.)-rad; }
void main(){
  vec3 hz=haze(gl_FragCoord.xy);
  if(mode==0){ o=vec4(hz,1.); od=vec4(dep*0.001,0,0,1); return; }
  float m=clamp(0.5-rrect(wp.xy,mrect,mrad)*2.,0.,1.);
  if(mode==1){ // textured page chunk / piece / tile
    vec4 c=texture(tex,uv);
    float f=fadeAmt*smoothstep(fadeY-10.,fadeY+50.,wp.y);
    c.rgb=mix(c.rgb,hz*c.a,f);
    c*=alpha*m; o=c; od=vec4(dep*0.001*c.a,0,0,c.a); return; }
  if(mode==2){ // soft drop shadow of a piece: flat colour, blurred alpha
    float a=0.; const int N=12;
    for(int i=0;i<N;i++){ float an=float(i)*2.39996; float rr=sqrt((float(i)+.5)/float(N));
      vec2 off=vec2(cos(an),sin(an))*rr*sblur/texSize; vec2 q=uv+off; vec2 ins=step(vec2(0.),q)*step(q,vec2(1.));
      a+=textureLod(tex,q,lod).a*ins.x*ins.y; }
    a=a/float(N)*opac*alpha*m; o=vec4(color*a,a); od=vec4(0); return; }
  if(mode==3){ // page shadow on the floor
    float s=rrect(wp.xy-vec2(0.,mrad*0.5+18.),mrect,mrad);
    float a=opac*exp(-max(s,0.)/sblur)*(1.-m)+0.10*exp(-max(rrect(wp.xy-vec2(0,3.),mrect,mrad),0.)/6.)*(1.-m);
    a*=alpha; o=vec4(vec3(0.102,0.129,0.2)*a,a); od=vec4(0); return; }
  if(mode==5){ // a tile near the lens, blurred as a whole (its own CoC), written at focus depth so DOF leaves it
    vec4 a=vec4(0.); const int N=32;
    for(int i=0;i<N;i++){ float an=float(i)*2.39996; float rr=sqrt((float(i)+.5)/float(N));
      vec2 q=uv+vec2(cos(an),sin(an))*rr*sblur/texSize; vec2 ins=step(vec2(0.),q)*step(q,vec2(1.));
      a+=textureLod(tex,q,lod)*ins.x*ins.y; }
    a=a/float(N)*alpha; o=a; od=vec4(focusD*0.001*a.a,0,0,a.a); return; }
  if(mode==4){ float a=alpha*m; o=vec4(color*a,a); od=vec4(dep*0.001*a,0,0,a); return; }
}`;
const FS_VS = `#version 300 es
const vec2 P[3]=vec2[3](vec2(-1,-1),vec2(3,-1),vec2(-1,3)); void main(){ gl_Position=vec4(P[gl_VertexID],0,1); }`;
const ACC_FS = `#version 300 es
precision highp float; uniform sampler2D sc, sd, pc, pd; uniform float k, first;
layout(location=0) out vec4 o; layout(location=1) out vec4 od;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 d=texelFetch(sd,p,0);
  o=texelFetch(sc,p,0)*k + first*texelFetch(pc,p,0); od=vec4(d.r*k,0,0,k) + first*texelFetch(pd,p,0); }`;
const DOF_FS = `#version 300 es
precision highp float; uniform sampler2D ac, ad; uniform float focus;
out vec4 o;
float coc(float d){ float c = d<focus ? 75.*(focus-d)/d : 6.*(d-focus)/d; return min(c,120.); }
void main(){
  vec2 res=vec2(1440.,1152.); vec2 uv=gl_FragCoord.xy/res;
  float dc=texelFetch(ad,ivec2(gl_FragCoord.xy),0).r*1000.; float r=coc(dc);
  if(r<0.6){ o=vec4(texelFetch(ac,ivec2(gl_FragCoord.xy),0).rgb,1.); return; }
  float lod=log2(max(1.,r*0.28));
  vec3 acc=vec3(0.); float wsum=0.;
  for(int i=0;i<40;i++){
    float an=float(i)*2.39996323; float rr=r*sqrt((float(i)+.5)/40.);
    vec2 off=vec2(cos(an),sin(an))*rr;
    vec2 tu=uv+off/res;
    float td=textureLod(ad,tu,0.).r*1000.; float tc=coc(td);
    // a sharper sample sitting behind us shouldn't spill onto a blurred foreground edge
    float w = td>dc+1. ? clamp(tc/max(rr,1.)+0.25,0.,1.) : 1.;
    acc+=textureLod(ac,tu,lod).rgb*w; wsum+=w; }
  o=vec4(acc/max(wsum,1e-4),1.);
}`;
const OUT_FS = `#version 300 es
precision highp float; uniform sampler2D src; out vec4 o;
void main(){ o=texelFetch(src,ivec2(gl_FragCoord.xy),0); }`;

let PS, PA, PD;
const quadVBO = gl.createBuffer(), vao = gl.createVertexArray();
function initGL() {
  PS = prog(SCENE_VS, SCENE_FS); PA = prog(FS_VS, ACC_FS); PD = prog(FS_VS, DOF_FS);
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, quadVBO);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(PS.p, 'c'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
}
function makeFBO(mips) {
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const ts = [0, 1].map(i => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    const levels = (mips && i === 0) ? 1 + Math.floor(Math.log2(Math.max(W, HS))) : 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA16F, W, HS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t;
  });
  return { fb, color: ts[0], depth: ts[1] };
}
function texFrom(src, mips = true) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  if (mips) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (ANISO) gl.texParameterf(gl.TEXTURE_2D, ANISO.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(ANISO.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  return t;
}
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

// ---------- scene objects ----------
let pageChunks = [], pieces = [], tiles = [], tileTex, SCN, ACC, ACC2, logoImg;

function crossTime(y) { // when the look-at point passes page y
  for (let t = 0; t < 8.3; t += 0.005) if (lyGlide(t) >= y) return t;
  return 8.3;
}
function setupPieces() {
  const S = D.sections.filter(s => s.tag === 'h2');
  const heroChips = [], viewPhotos = [], viewChips = [];
  for (const L of D.layers) {
    if (L.role === 'tile') continue;
    const p = { L, cx: L.x + L.w / 2, cy: L.y + L.h / 2, tex: null };
    const tc = crossTime(p.cy);
    // defaults: float a little, lift a little as the camera passes
    Object.assign(p, { z0: 10, z1: 30, a1: 8 * DEG, tA: tc - 0.9, tB: tc - 0.05, thick: 0 });
    if (L.role === 'photo') Object.assign(p, { z0: 6, z1: 40, a1: 22 * DEG });
    if (L.role === 'chip') Object.assign(p, { z0: 8, z1: 60, a1: 30 * DEG });
    if (L.section === 'hero') {
      if (L.role === 'phone') Object.assign(p, { z0: 24, z1: 40, a1: 6 * DEG, tA: 0.1, tB: 1.35 });
      if (L.role === 'button') Object.assign(p, { z0: 6, z1: 22, a1: 10 * DEG, tA: 0.1, tB: 1.35 });
      if (L.role === 'chip') heroChips.push(p);
    }
    if (L.section === S[1]?.id || L.section === 'view') {
      if (L.role === 'photo') viewPhotos.push(p);
      if (L.role === 'chip') viewChips.push(p);
    }
    if (L.role === 'testimonial') Object.assign(p, { z0: 22, z1: 112, a1: 30 * DEG, tA: 5.45, tB: 6.3, thick: 64 });
    pieces.push(p);
  }
  heroChips.forEach((p, i) => Object.assign(p, { z1: 60 + 10 * i, a1: 30 * DEG, tA: 0.1 + 0.08 * i, tB: 1.35 }));
  viewPhotos.forEach((p, i) => Object.assign(p, { z1: [100, 130, 115][i % 3], a1: 46 * DEG, tA: 1.35, tB: 2.7 }));
  viewChips.forEach(p => Object.assign(p, { z1: 200, a1: 54 * DEG, tA: 1.35, tB: 2.45 }));
}
function pieceState(p, t) {
  const k = sss(p.tA, p.tB, t);
  let z = lerp(p.z0, p.z1, k), a = p.a1 * k;
  const settle = sss(7.85, 9.0, t);  // everything lies back down for the overhead and the card
  z = lerp(z, 2, settle); a = lerp(a, 0, settle);
  return { z, a };
}

// tiles: keyframes (t, x, y, z, size) in page space
function setupTiles() {
  const T = D.layers.filter(l => l.role === 'tile');
  const key = (i, ...k) => k;
  const base = T.map(l => [l.x + l.w / 2, l.y + l.h / 2]);
  const c135 = camera(1.35);
  const hang = [[70, 95, 90, 170], [215, 165, 140, 140], [1225, 150, 120, 150], [1370, 85, 80, 200]]
    .map(([sx, sy, z, sz]) => { const P = unprojectZ(c135, sx, sy, z); return [P[0], P[1], z, sz]; });
  tiles = base.map((b, i) => ({
    keys: [[0, b[0], b[1], 1, 32], [0.1 + 0.08 * i, b[0], b[1], 1, 32], [1.35, ...hang[i]],
      [2.4, hang[i][0] - 20 * Math.sign(hang[i][0] - 720), hang[i][1] + 300, hang[i][2] + 60, hang[i][3]],
      [9.3, hang[i][0] - 40 * Math.sign(hang[i][0] - 720), hang[i][1] + 330, hang[i][2] + 80, hang[i][3]]],
    end: null, vis: [0, 99], seed: i,
  }));
  // end-card placement, from the camera as it lands
  const ce = camera(9.97);
  const atScreen = (sx, sy, depth) => unproject(ce, sx, sy, depth);
  tiles[0].end = { p: v3(8, 6, 60), s: 150, w: [9.3, 9.97] };
  tiles[1].end = { p: v3(1432, 6, 60), s: 130, w: [9.3, 9.97] };
  // bottom-right huge soft blur: tied to the lens, drifts in from outside the corner
  tiles[2] = { lens: [[9.55, 1760, 1480], [10.45, 1370, 1140], [14.5, 1362, 1134]], depth: 720, s: 220, vis: [9.55, 99], seed: 2,
    keys: tiles[2].keys, until: 7.6 };
  tiles[3].end = { p: atScreen(1345, 520, ce.d - 24), s: 150, w: [9.3, 9.97] };  // crisp at the right edge
  // the one that drifts past the left edge, close and blurred, at 5.4
  const c54 = camera(5.4);
  const p54 = unproject(c54, 30, 640, 520);
  tiles.push({ fixed: p54, vel: v3(-160, 40, 0), t0: 5.4, s: 150, vis: [4.5, 7.4], seed: 4 });
  // the second huge blur, bottom left, also tied to the lens
  tiles.push({ lens: [[9.55, -420, 1520], [10.45, 60, 1130], [14.5, 70, 1124]], depth: 760, s: 220, vis: [9.55, 99], seed: 5 });
}
function catmull(keys, t) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1].slice(1);
  let i = 0; while (keys[i + 1][0] < t) i++;
  const k0 = keys[Math.max(i - 1, 0)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(i + 2, keys.length - 1)];
  const u = (t - k1[0]) / (k2[0] - k1[0]);
  const out = [];
  for (let j = 1; j < k1.length; j++) {
    // non-uniform Catmull-Rom tangents (scaled by segment length)
    const m1 = (k2[j] - k0[j]) / (k2[0] - k0[0] || 1) * (k2[0] - k1[0]);
    const m2 = (k3[j] - k1[j]) / (k3[0] - k1[0] || 1) * (k2[0] - k1[0]);
    const u2 = u * u, u3 = u2 * u;
    out.push((2 * u3 - 3 * u2 + 1) * k1[j] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * k2[j] + (u3 - u2) * m2);
  }
  return out;
}
function tileState(T, t) {
  if (T.until && t < T.until) { const k = catmull(T.keys, t); return { p: [k[0], k[1], k[2]], s: k[3] }; }
  if (t < T.vis[0] || t > T.vis[1]) return null;
  let p, s;
  if (T.lens) { // screen path at a fixed distance from the lens
    const k = catmull(T.lens.map(([tt, x, y]) => [tt, x, y]), t), e = sss(T.lens[0][0], T.lens[1][0], t);
    const sx = lerp(T.lens[0][1], T.lens[1][1], e), sy = lerp(T.lens[0][2], T.lens[1][2], e);
    const late = sss(T.lens[1][0], T.lens[2][0], t);
    return { p: unproject(camera(t), lerp(sx, T.lens[2][1], late), lerp(sy, T.lens[2][2], late), T.depth), s: T.s };
  }
  if (T.fixed) { p = add(T.fixed, mul(T.vel, t - T.t0)); s = T.s; }
  else {
    const k = catmull(T.keys, t); p = [k[0], k[1], k[2]]; s = k[3];
    if (T.end) {
      const [a, b] = T.end.w;
      if (T.preEnd) { // jump outside the frame corner while hidden during the rise, then drift in
        if (t > 7.6 && t < a) return null;
        if (t >= a) p = T.preEnd;
      }
      const w = sss(a, b, t);
      p = [lerp(p[0], T.end.p[0], w), lerp(p[1], T.end.p[1], w), lerp(p[2], T.end.p[2], w)]; s = lerp(s, T.end.s, w);
    }
  }
  // tiny drift in the hold
  const h = sss(9.97, 10.6, t), ph = T.seed * 1.7;
  p = add(p, mul(v3(Math.sin(t * 0.9 + ph) * 5, Math.cos(t * 0.7 + ph) * 4, 0), h));
  return { p, s };
}

// ---------- draw ----------
function setCam(cam) {
  gl.uniform3fv(PS.u.C, cam.C); gl.uniform3fv(PS.u.R, cam.r); gl.uniform3fv(PS.u.U, cam.u); gl.uniform3fv(PS.u.Fw, cam.f);
  gl.uniform1f(PS.u.foc, FOC);
}
function quad(P0, Ex, Ey, uvr = [0, 0, 1, 1]) {
  gl.uniform3fv(PS.u.P0, P0); gl.uniform3fv(PS.u.Ex, Ex); gl.uniform3fv(PS.u.Ey, Ey); gl.uniform4fv(PS.u.uvr, uvr);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function bufs(depthToo) { gl.drawBuffers(depthToo ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0, gl.NONE]); }

function maskAt(t) {
  const k = sss(9.6, 9.97, t);
  const bottom = lerp(PH, HERO_H, k);
  const rad = lerp(24, 38 * D_CARD / FOC, sss(9.47, 9.97, t));
  return { rect: [0, 0, W, bottom], rad, fade: sss(9.47, 9.75, t) };
}

// a flat-or-standing piece: centre (cx,cy), size (w,h) incl. padding, height z, stand-up angle a
function pieceGeom(cx, cy, w, h, z, a) {
  const ca = Math.cos(a), sa = Math.sin(a);
  return { P0: v3(cx - w / 2, cy - h / 2 * ca, z + h / 2 * sa), Ex: v3(w, 0, 0), Ey: v3(0, h * ca, -h * sa) };
}
function drawShadow(tex, texW, texH, cx, cy, w, h, z, a) {
  const blur = 7 + 0.5 * z, ox = 0.10 * z, oy = 4 + 0.36 * z;
  const hh = h * Math.cos(a), m = blur * 1.6;
  gl.uniform1i(PS.u.mode, 2); bufs(false);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform3fv(PS.u.color, [0x1a / 255, 0x21 / 255, 0x33 / 255]); gl.uniform1f(PS.u.opac, 0.26);
  gl.uniform2fv(PS.u.texSize, [w, hh]); gl.uniform1f(PS.u.sblur, blur);
  gl.uniform1f(PS.u.lod, Math.min(Math.log2(Math.max(1, blur * (texW / w) * 0.45)), Math.log2(Math.min(texW, texH)) - 4));
  const x0 = cx - w / 2 + ox - m, y0 = cy - hh / 2 + oy - m;
  quad(v3(x0, y0, 0.3), v3(w + 2 * m, 0, 0), v3(0, hh + 2 * m, 0), [-m / w, -m / hh, (w + 2 * m) / w, (hh + 2 * m) / hh]);
}

function renderScene(t) {
  const cam = camera(t), mk = maskAt(t);
  gl.bindFramebuffer(gl.FRAMEBUFFER, SCN.fb); bufs(true);
  gl.viewport(0, 0, W, HS); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  for (let u = 3; u >= 0; u--) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, tileTex); } // no feedback loops
  gl.useProgram(PS.p); gl.bindVertexArray(vao); setCam(cam);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform4fv(PS.u.mrect, mk.rect); gl.uniform1f(PS.u.mrad, mk.rad);
  gl.uniform1f(PS.u.fadeY, HERO_H); gl.uniform1f(PS.u.fadeAmt, mk.fade); gl.uniform1f(PS.u.alpha, 1);
  // floor
  gl.uniform1i(PS.u.mode, 0); quad(v3(-60000, -60000, -1), v3(120000, 0, 0), v3(0, 140000, 0));
  // page shadow: soft and wide
  gl.uniform1i(PS.u.mode, 3); bufs(false); gl.uniform1f(PS.u.opac, 0.11); gl.uniform1f(PS.u.sblur, 70);
  quad(v3(-600, -600, -0.5), v3(W + 1200, 0, 0), v3(0, PH + 1200, 0));
  // page
  bufs(true); gl.uniform1i(PS.u.mode, 1); gl.uniform1i(PS.u.tex, 0); gl.activeTexture(gl.TEXTURE0);
  for (const c of pageChunks) { gl.bindTexture(gl.TEXTURE_2D, c.tex); quad(v3(0, c.y, 0), v3(W, 0, 0), v3(0, c.h, 0)); }
  // pieces + tiles, lowest first
  const items = [];
  for (const p of pieces) { const s = pieceState(p, t); items.push({ z: s.z, kind: 'p', p, s }); }
  for (const T of tiles) { const s = tileState(T, t); if (s) items.push({ z: s.p[2], kind: 't', T, s }); }
  items.sort((a, b) => a.z - b.z);
  const lift = sss(9.47, 9.97, t); // the hero pieces stay with the card
  for (const it of items) {
    if (it.kind === 'p') {
      const { L } = it.p, pad = D.pad, w = L.w + 2 * pad, h = L.h + 2 * pad, { z, a } = it.s;
      drawShadow(it.p.tex, it.p.texW, it.p.texH, it.p.cx, it.p.cy, w, h, z, a);
      gl.uniform1i(PS.u.mode, 1); bufs(true); gl.uniform1f(PS.u.alpha, 1);
      if (it.p.thick > 0 && a > 0.001) { // white edge of a thick card
        const ca = Math.cos(a), sa = Math.sin(a), n = v3(0, sa, ca);
        const bot = v3(it.p.cx - L.w / 2 + 6, it.p.cy + L.h / 2 * ca, z - L.h / 2 * sa);
        gl.uniform1i(PS.u.mode, 4); gl.uniform3fv(PS.u.color, [0.965, 0.965, 0.972]);
        quad(bot, v3(L.w - 12, 0, 0), mul(n, -it.p.thick * sss(it.p.tA, it.p.tB, t) * (1 - sss(7.85, 9.0, t))));
        gl.uniform1i(PS.u.mode, 1);
      }
      gl.bindTexture(gl.TEXTURE_2D, it.p.tex);
      const g = pieceGeom(it.p.cx, it.p.cy, w, h, z, a); quad(g.P0, g.Ex, g.Ey);
    } else {
      const { p, s } = it.s, a = camera(t).theta;
      gl.uniform4fv(PS.u.mrect, [-1e5, -1e5, 1e5, 1e5]); // tiles are never masked
      if (p[2] < 700) drawShadow(tileTex, 512, 512, p[0], p[1], s * 1.25, s * 1.25, p[2], a);
      gl.uniform1i(PS.u.mode, 1); bufs(true); gl.uniform1f(PS.u.fadeAmt, 0);
      gl.bindTexture(gl.TEXTURE_2D, tileTex);
      const depth = dot(sub(p, cam.C), cam.f), sz = s * 1.25;
      const coc = depth < cam.focus ? Math.min(120, 75 * (cam.focus - depth) / depth) : 0;
      if (coc > 2.5) {
        const bw = coc * depth / FOC, m = bw * 1.05;   // blur radius in world px
        gl.uniform1i(PS.u.mode, 5); gl.uniform1f(PS.u.focusD, cam.focus);
        gl.uniform2fv(PS.u.texSize, [sz, sz]); gl.uniform1f(PS.u.sblur, bw);
        gl.uniform1f(PS.u.lod, Math.log2(Math.max(1, bw * (512 / sz) * 0.35)));
        const g = pieceGeom(p[0], p[1], sz + 2 * m, sz + 2 * m, p[2], a);
        quad(g.P0, g.Ex, g.Ey, [-m / sz, -m / sz, (sz + 2 * m) / sz, (sz + 2 * m) / sz]);
      } else { const g = pieceGeom(p[0], p[1], sz, sz, p[2], a); quad(g.P0, g.Ex, g.Ey); }
      gl.uniform4fv(PS.u.mrect, mk.rect); gl.uniform1f(PS.u.fadeAmt, mk.fade);
    }
  }
  return cam;
}

function renderFrame(t) {
  let cam, src = ACC2, dst = ACC;
  for (let i = 0; i < SUB; i++) {
    const ts = SUB > 1 ? t + ((i + 0.5) / SUB - 0.5) * SHUTTER : t;
    const c = renderScene(clamp(ts, 0, DUR)); if (i === (SUB >> 1)) cam = c;
    [src, dst] = [dst, src];
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); bufs(true); gl.disable(gl.BLEND);
    gl.useProgram(PA.p);
    const bind = (u, unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(PA.u[u], unit); };
    bind('sc', 0, SCN.color); bind('sd', 1, SCN.depth); bind('pc', 2, src.color); bind('pd', 3, src.depth);
    gl.uniform1f(PA.u.k, 1 / SUB); gl.uniform1f(PA.u.first, i === 0 ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }
  const ACCF = dst;
  if (!cam) cam = camera(t);
  gl.disable(gl.BLEND);
  gl.bindTexture(gl.TEXTURE_2D, ACCF.color); gl.generateMipmap(gl.TEXTURE_2D);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, HS);
  gl.useProgram(PD.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ACCF.color); gl.uniform1i(PD.u.ac, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ACCF.depth); gl.uniform1i(PD.u.ad, 1);
  gl.uniform1f(PD.u.focus, cam.focus);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.activeTexture(gl.TEXTURE0);
}

// ---------- end-card typography (2D, drawn over the film) ----------
function words(text, font, size, y, t0, step, color, t) {
  octx.font = `${font}`; octx.textBaseline = 'alphabetic';
  const ws = text.split(' '), space = octx.measureText(' ').width;
  const widths = ws.map(w => octx.measureText(w).width);
  let x = CX - (widths.reduce((a, b) => a + b, 0) + space * (ws.length - 1)) / 2;
  ws.forEach((w, i) => {
    const k = clamp((t - (t0 + i * step)) / 0.34, 0, 1), e = 1 - Math.pow(1 - k, 3);
    if (k > 0) {
      octx.save(); octx.globalAlpha = e; octx.fillStyle = color;
      const b = 12 * (1 - e); if (b > 0.05) octx.filter = `blur(${b.toFixed(2)}px)`;
      octx.fillText(w, x, y + 16 * (1 - e)); octx.restore();
    }
    x += widths[i] + space;
  });
}
function drawTitle(t) {
  if (t < 10.0) return;
  const F = window.FILM;
  // badge pill: logo + brand, 21px, at y 44
  const k = sss(10.02, 10.32, t);
  if (k > 0) {
    octx.save(); octx.globalAlpha = k;
    octx.font = '500 21px Geist'; const tw = octx.measureText(F.brand).width;
    const h = 44, w = 18 + 24 + 10 + tw + 20, x = CX - w / 2, y = 44 + 6 * (1 - k);
    octx.shadowColor = 'rgba(26,33,51,0.10)'; octx.shadowBlur = 18; octx.shadowOffsetY = 4;
    octx.fillStyle = '#fff'; octx.beginPath(); octx.roundRect(x, y, w, h, h / 2); octx.fill();
    octx.shadowColor = 'transparent';
    octx.drawImage(logoImg, x + 16, y + 10, 24, 24);
    octx.fillStyle = '#16161c'; octx.fillText(F.brand, x + 50, y + 29);
    octx.restore();
  }
  words(F.line1, '500 74px Geist', 74, 170, 10.12, 0.06, '#16161c', t);
  words(F.tail, 'italic 400 82px "Instrument Serif"', 82, 254, 10.36, 0.05, '#8b8b92', t);
}

// ---------- public ----------
window.seek = function (t) {
  renderFrame(t);
  octx.clearRect(0, 0, W, HS);
  octx.drawImage(gl.canvas, 0, 0);
  octx.letterSpacing = '0px';
  drawTitle(t);
  gl.finish();
  return true;
};
window.camera = camera; window.project = project; window.lyGlide = lyGlide; window.speed = speed;
window.setSub = n => { SUB = n; };
window.tileReport = (t) => tiles.map((T, i) => { const st = tileState(T, t); if (!st) return [i, 'hidden'];
  const cam = camera(t), c = project(cam, st.p), half = st.s * 0.625 * FOC / c[2];
  const on = c[2] > 0 && c[0] + half > -120 && c[0] - half < W + 120 && c[1] + half > -120 && c[1] - half < HS + 120;
  return [i, on ? 'ON' : 'off', Math.round(c[0]), Math.round(c[1])]; });
window.flowReport = (fps) => { const out = []; for (let t = 0; t <= 9.25; t += 1 / fps) {
  const a = camera(t), b = camera(t + 1 / fps);
  // screen velocity of the page point under frame centre, and the zoom (scale) change
  const P = unproject(a, CX, CY, a.d); const pa = project(a, P), pb = project(b, P);
  const Q = add(P, v3(100, 0, 0)), qa = project(a, Q), qb = project(b, Q);
  out.push([+t.toFixed(3), +((pa[1] - pb[1]) * fps).toFixed(1), +(((qb[0] - pb[0]) / (qa[0] - pa[0]))).toFixed(5), +(a.ly).toFixed(1), +a.d.toFixed(1)]); }
  return out; };
window.filmInfo = () => ({ V, LY0, PH, HERO_H, D_OVER, D_CARD, TOP0 });

(async function init() {
  const F = window.FILM;
  D = await (await fetch(F.capture + 'layers.json')).json();
  PH = D.height;
  const hero = D.sections.find(s => s.tag === 'section' && s.id === 'hero') || D.sections[0];
  HERO_H = hero.h;
  // solve cruise speed and the start point so section 2's title crosses the centre at 1.6s
  // and the footer title at 8.0s
  buildTable();
  const h2 = D.sections.filter(s => s.tag === 'h2');
  const yA = h2[0].y + h2[0].h / 2, yB = h2[h2.length - 1].y + h2[h2.length - 1].h / 2;
  V = (yB - yA) / (integ(8.0) - integ(1.6));
  LY0 = yA - V * integ(1.6);
  D_OVER = FOC * PH / (HS - 84);
  D_CARD = FOC * W / CARD_W;
  buildRise();
  LOGD_947 = Math.log(D_OVER) - CREEP * 0.22;
  TOP0 = CY - FOC * (PH / 2) / Math.exp(LOGD_947);

  initGL();
  SCN = makeFBO(false); ACC = makeFBO(true); ACC2 = makeFBO(true);
  // page texture, split into chunks under the max texture size
  const img = await loadImg(F.capture + 'page.png');
  const sc = img.width / W, maxH = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  for (let y = 0; y < img.height; y += maxH) {
    const h = Math.min(maxH, img.height - y);
    const bmp = await createImageBitmap(img, 0, y, img.width, h);
    pageChunks.push({ tex: texFrom(bmp), y: y / sc, h: h / sc });
  }
  setupPieces();
  for (const p of pieces) { const im = await loadImg(F.capture + p.L.file); p.tex = texFrom(im); p.texW = im.width; p.texH = im.height; }
  // logo tile texture: white rounded tile with the mark
  logoImg = await loadImg(F.logo);
  const tc = document.createElement('canvas'); tc.width = tc.height = 512; const x = tc.getContext('2d');
  const m = 512 * 0.1, s = 512 - 2 * m;
  x.fillStyle = '#ffffff'; x.strokeStyle = '#e6e4de'; x.lineWidth = 6;
  x.beginPath(); x.roundRect(m, m, s, s, s * 0.28); x.fill(); x.stroke();
  x.drawImage(logoImg, m + s * 0.19, m + s * 0.19, s * 0.62, s * 0.62);
  tileTex = texFrom(tc);
  setupTiles();
  await document.fonts.load('500 74px Geist'); await document.fonts.load('italic 82px "Instrument Serif"');
  window.READY = true;
  if (!params.has('noplay')) { // live preview: play in real time
    const t0 = performance.now();
    const loop = () => { const t = ((performance.now() - t0) / 1000) % DUR; seek(t); requestAnimationFrame(loop); };
    SUB = +(params.get('sub') || 1); loop();
  }
})().catch(e => { window.ERROR = String(e.stack || e); console.error(e); });
