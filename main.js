import * as THREE from './three.module.min.js';

// ---------------------------------------------------------------------------
// The Lavender Cafe: barn walkthrough. All sizes are in metres.
// The barn's long axis is Z. The entrance gable is at +Z. The lean-to
// (garden room) is on the +X side.
// ---------------------------------------------------------------------------

const BAYS = 5, BAY = 4.5;
const L = BAYS * BAY;          // barn length 22.5
const W = 9;                   // barn span
const H = 5;                   // eaves height
const RISE = 2.4;              // arch rise above eaves
const R = (W * W / 4 + RISE * RISE) / (2 * RISE);   // roof radius
const CY = H + RISE - R;       // roof circle centre height
const THETA = Math.asin((W / 2) / R);
const LT = 5;                  // lean-to width
const LT_HI = 4.3, LT_LO = 2.9;
const HX = W / 2, HZ = L / 2;
const EYE = 1.65;
const TX = -10.5;             // centre line of the track, along the west side of the barn
const colZ = Array.from({ length: BAYS + 1 }, (_, i) => -HZ + i * BAY);

const PINK = '#8468c8', PINK_DEEP = '#63489f';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const HAZE = new THREE.Color('#ecdfe9');
scene.fog = new THREE.Fog(HAZE, 70, 460);
const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 1200);
camera.rotation.order = 'YXZ';

// ---------------------------------------------------------------------------
// Textures drawn on canvases (1 texture unit = 1 metre unless noted)
// ---------------------------------------------------------------------------
const animated = [];     // functions (time in seconds) that move people and the airplane
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

function canvasTex(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}

function speckle(ctx, w, h, base, dots, seed, alpha = 0.12, size = 2) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < dots; i++) {
    ctx.fillStyle = r() > 0.5 ? `rgba(255,255,255,${alpha * r()})` : `rgba(40,25,30,${alpha * r()})`;
    const s = 1 + r() * size;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
}

// vertical boards, one board every 0.15 m; canvas spans 1.2 m
function boardsTex(base, seed) {
  return canvasTex(512, 512, (ctx, w, h) => {
    const r = rng(seed), n = 8, bw = w / n;
    for (let i = 0; i < n; i++) {
      const v = Math.round((r() - 0.5) * 16);
      ctx.fillStyle = shade(base, v); ctx.fillRect(i * bw, 0, bw, h);
      for (let k = 0; k < 14; k++) {
        ctx.fillStyle = `rgba(90,70,60,${0.03 + r() * 0.05})`;
        ctx.fillRect(i * bw + r() * bw, 0, 1, h);
      }
      ctx.fillStyle = 'rgba(60,45,45,0.45)'; ctx.fillRect(i * bw, 0, 2, h);
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(i * bw + 2, 0, 1, h);
    }
  }, 1 / 1.2, 1 / 1.2);
}
function shade(hex, d) {
  const c = new THREE.Color(hex);
  const f = v => Math.max(0, Math.min(255, Math.round(v * 255 + d)));
  return `rgb(${f(c.r)},${f(c.g)},${f(c.b)})`;
}

const texCladding = boardsTex('#f1e9dc', 11);
const texLining = boardsTex('#d9b98f', 23);
const texConcrete = canvasTex(512, 512, (ctx, w, h) => {
  speckle(ctx, w, h, '#b5b0a8', 9000, 5, 0.16, 3);
  const r = rng(9);
  for (let i = 0; i < 26; i++) {
    const g = ctx.createRadialGradient(r() * w, r() * h, 0, r() * w, r() * h, 90 + r() * 120);
    g.addColorStop(0, `rgba(255,255,255,${0.05 * r()})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
}, 1 / 5, 1 / 5);
const texGravel = canvasTex(256, 256, (ctx, w, h) => speckle(ctx, w, h, '#cdbba3', 5200, 3, 0.3, 2), 1 / 1.5, 1 / 1.5);
const texTrack = canvasTex(256, 256, (ctx, w, h) => speckle(ctx, w, h, '#b89c80', 4200, 4, 0.25, 3), 1 / 2, 1 / 2);
// corrugated sheet: ridges every 0.25 m, varying along V
const texRoof = canvasTex(512, 256, (ctx, w, h) => {
  const r = rng(41), ridges = 8, rh = h / ridges;
  for (let i = 0; i < ridges; i++) {
    const g = ctx.createLinearGradient(0, i * rh, 0, (i + 1) * rh);
    g.addColorStop(0, '#2f2c30'); g.addColorStop(0.5, '#5b5559'); g.addColorStop(1, '#2f2c30');
    ctx.fillStyle = g; ctx.fillRect(0, i * rh, w, rh);
  }
  for (let i = 0; i < 90; i++) {              // rust that runs down the curve
    const x = r() * w, y = r() * h, len = 40 + r() * 220, th = 2 + r() * 10;
    const g = ctx.createLinearGradient(x, 0, x + len, 0), a = 0.18 + r() * 0.4;
    g.addColorStop(0, 'rgba(122,74,44,0)'); g.addColorStop(0.3, `rgba(${118 + r() * 40 | 0},${66 + r() * 20 | 0},40,${a})`); g.addColorStop(1, 'rgba(122,74,44,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, len, th); ctx.fillRect(x - w, y, len, th);
  }
}, 1 / 6, 1 / 2);
// lavender rows: purple bands every ROW metres, varying along U
const ROW = 1.8;
const texField = canvasTex(256, 256, (ctx, w, h) => {
  speckle(ctx, w, h, '#7f9858', 4200, 8, 0.3, 3);
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0.0, 'rgba(70,74,60,0.85)'); g.addColorStop(0.2, 'rgba(70,74,60,0.7)');
  g.addColorStop(0.33, 'rgba(110,135,80,0.0)'); g.addColorStop(0.67, 'rgba(110,135,80,0.0)');
  g.addColorStop(0.8, 'rgba(70,74,60,0.7)'); g.addColorStop(1.0, 'rgba(70,74,60,0.85)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const r = rng(17);
  for (let i = 0; i < 1400; i++) {
    const x = (r() < 0.5 ? r() * 0.3 : 0.7 + r() * 0.3) * w;
    ctx.fillStyle = r() > 0.5 ? 'rgba(140,120,200,0.35)' : 'rgba(60,70,48,0.5)';
    ctx.fillRect(x, r() * h, 2, 2);
  }
}, 1 / ROW, 1 / ROW);

// The logo: hand-painted sign (logo 3)
const LOGO_ASPECT = 2048 / 632;
const texLogo = new THREE.TextureLoader().load('logo-sign.jpg');
texLogo.colorSpace = THREE.SRGBColorSpace; texLogo.anisotropy = 8;

// ---------------------------------------------------------------------------
// Materials
// ---------------------------------------------------------------------------
const M = {
  steel: new THREE.MeshStandardMaterial({ color: '#7d3a30', roughness: 0.6, metalness: 0.25 }),
  cladding: new THREE.MeshStandardMaterial({ map: texCladding, roughness: 0.85 }),
  plaster: new THREE.MeshStandardMaterial({ color: '#f6f1ea', roughness: 0.95 }),
  lining: new THREE.MeshStandardMaterial({ map: texLining, roughness: 0.8, side: THREE.DoubleSide }),
  roof: new THREE.MeshStandardMaterial({ map: texRoof, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide }),
  concrete: new THREE.MeshStandardMaterial({ map: texConcrete, roughness: 0.35, metalness: 0.05 }),
  frame: new THREE.MeshStandardMaterial({ color: '#2b262c', roughness: 0.5, metalness: 0.4 }),
  glass: new THREE.MeshStandardMaterial({ color: '#cfe3ea', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
  gravel: new THREE.MeshStandardMaterial({ map: texGravel, roughness: 1 }),
  track: new THREE.MeshStandardMaterial({ map: texTrack, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: '#a58d72', roughness: 0.9 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#fff4dc', emissive: '#ffd9a0', emissiveIntensity: 1.4, roughness: 0.4 }),
  logo: new THREE.MeshStandardMaterial({ map: texLogo, roughness: 0.9 }),
};

// ---------------------------------------------------------------------------
// Small builders
// ---------------------------------------------------------------------------
const barn = new THREE.Group(); scene.add(barn);

// box whose texture coordinates are in metres
function box(w, h, d, mat, x, y, z, { cast = true, receive = true, parent = barn } = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, scale = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k; uv.setXY(i, uv.getX(i) * scale[f][0], uv.getY(i) * scale[f][1]);
  }
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = receive; parent.add(m); return m;
}

// two-skin wall on a line of constant x ('x') or constant z ('z').
// a0..a1 is the span along the other axis. out = +1 or -1: which way is outside.
function wall(axis, at, a0, a1, y0, y1, out, outerMat = M.cladding, innerMat = M.plaster) {
  const len = a1 - a0, h = y1 - y0, mid = (a0 + a1) / 2, y = (y0 + y1) / 2, t = 0.1;
  if (axis === 'x') {
    box(t, h, len, outerMat, at + out * t / 2, y, mid);
    box(t, h, len, innerMat, at - out * t / 2, y, mid);
  } else {
    box(len, h, t, outerMat, mid, y, at + out * t / 2);
    box(len, h, t, innerMat, mid, y, at - out * t / 2);
  }
}

// steel-framed glazing with slim bars
function glazed(axis, at, a0, a1, y0, y1, cols, rows, parent = barn) {
  const len = a1 - a0, h = y1 - y0, mid = (a0 + a1) / 2, y = (y0 + y1) / 2, b = 0.05, dpt = 0.07;
  const bar = (along, up, a, yy) => axis === 'x'
    ? box(dpt, up, along, M.frame, at, yy, a, { parent })
    : box(along, up, dpt, M.frame, a, yy, at, { parent });
  for (let i = 0; i <= cols; i++) bar(b, h, a0 + (len * i) / cols, y);
  for (let j = 0; j <= rows; j++) bar(len, b, mid, y0 + (h * j) / rows);
  const pane = axis === 'x'
    ? box(0.012, h, len, M.glass, at, y, mid, { cast: false, receive: false, parent })
    : box(len, h, 0.012, M.glass, mid, y, at, { cast: false, receive: false, parent });
  pane.renderOrder = 2;
}

// a sheet bent to the roof curve, running the given z range
function arcSheet(radius, halfAngle, z0, z1, mat, segs = 40) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = -halfAngle + (2 * halfAngle * i) / segs;
    const x = radius * Math.sin(a), y = CY + radius * Math.cos(a), u = radius * a;
    pos.push(x, y, z0, x, y, z1); uv.push(u, z0, u, z1);
  }
  for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; barn.add(m); return m;
}

function tube(points, radius, mat, parent = barn) {
  const curve = new THREE.CatmullRomCurve3(points);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, points.length * 3), radius, 6), mat);
  m.castShadow = true; parent.add(m); return m;
}

// the curved piece of gable above the eaves
function gableSegment(z, mat, inset = 0) {
  const s = new THREE.Shape(), n = 36, r = R - inset;
  for (let i = 0; i <= n; i++) {
    const a = -THETA + (2 * THETA * i) / n;
    const x = r * Math.sin(a), y = CY + r * Math.cos(a);
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  s.lineTo(HX, H); s.lineTo(-HX, H);
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s), mat);
  m.position.z = z; m.castShadow = true; m.receiveShadow = true; barn.add(m); return m;
}

// ---------------------------------------------------------------------------
// The barn
// ---------------------------------------------------------------------------
// floor slab: hall and garden room
box(W + LT + 0.3, 0.12, L + 0.3, M.concrete, LT / 2, 0, 0, { cast: false });

// roof: dark corrugated sheet outside, timber lining inside
arcSheet(R + 0.02, THETA + 0.07, -HZ - 0.35, HZ + 0.35, M.roof);
arcSheet(R - 0.12, THETA, -HZ + 0.1, HZ - 0.1, M.lining).castShadow = false;

// steel frame, kept from the old barn
for (const z of colZ) {
  for (const x of [-HX, HX]) box(0.22, H, 0.22, M.steel, x, H / 2, z);
  // arched rib and tie
  const rib = [];
  for (let i = 0; i <= 18; i++) {
    const a = -THETA + (2 * THETA * i) / 18, r = R - 0.26;
    rib.push(new THREE.Vector3(r * Math.sin(a), CY + r * Math.cos(a), z));
  }
  tube(rib, 0.06, M.steel);
  const inner = z > -HZ + 0.1 && z < HZ - 0.1;
  if (inner) {
    box(W, 0.07, 0.07, M.steel, 0, H, z);
    box(0.05, RISE - 0.3, 0.05, M.steel, 0, H + (RISE - 0.3) / 2, z);
    for (const s of [-1, 1]) {
      const a = s * THETA * 0.52, r = R - 0.26;
      tube([new THREE.Vector3(0, H, z), new THREE.Vector3(r * Math.sin(a), CY + r * Math.cos(a), z)], 0.025, M.steel);
    }
  }
  // garden room rafter and post
  box(0.2, LT_LO, 0.2, M.steel, HX + LT, LT_LO / 2, z);
  const raf = box(Math.hypot(LT, LT_HI - LT_LO) + 0.3, 0.2, 0.12, M.steel, HX + LT / 2, (LT_HI + LT_LO) / 2 - 0.12, z);
  raf.rotation.z = -Math.atan2(LT_HI - LT_LO, LT);
}
// shallow arched braces along the eaves, as on the old barn
for (let i = 0; i < BAYS; i++) {
  for (const x of [-HX + 0.2, HX]) {
    const z0 = colZ[i] + 0.12, z1 = colZ[i + 1] - 0.12, pts = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      pts.push(new THREE.Vector3(x, H - 0.85 + Math.sin(t * Math.PI) * 0.62, z0 + (z1 - z0) * t));
    }
    tube(pts, 0.035, M.steel);
  }
}
// eaves beams and purlins
for (const x of [-HX, HX]) box(0.16, 0.16, L, M.steel, x, H - 0.08, 0);
for (let k = -3; k <= 3; k++) {
  if (k === 0) continue;
  const a = (THETA * k) / 3.6, r = R - 0.2;
  const p = box(0.1, 0.07, L - 0.2, M.steel, r * Math.sin(a), CY + r * Math.cos(a), 0, { cast: false });
  p.rotation.z = -a;
}

// west side (x = -HX): glazed bays 0, 2, 4. Solid bays 1, 3.
wall('x', -HX, -HZ, HZ, 3.8, H, -1);
wall('x', -HX, -HZ, HZ, 0, 0.8, -1);
for (let i = 0; i < BAYS; i++) {
  const z0 = colZ[i] + 0.11, z1 = colZ[i + 1] - 0.11;
  if (i % 2 === 0) glazed('x', -HX, z0, z1, 0.8, 3.8, 5, 3);
  else wall('x', -HX, colZ[i], colZ[i + 1], 0.8, 3.8, -1);
}

// back gable (z = -HZ): solid
wall('z', -HZ, -HX, HX, 0, H, -1);
gableSegment(-HZ - 0.1, M.cladding).rotation.y = Math.PI;
gableSegment(-HZ + 0.1, M.plaster, 0.12);

// entrance gable (z = +HZ)
wall('z', HZ, -HX, -2.5, 0, H, 1);
wall('z', HZ, 2.5, HX, 0, H, 1);
wall('z', HZ, -2.5, 2.5, 3.6, H, 1);
glazed('z', HZ, -2.5, -1, 0, 2.5, 2, 3);
glazed('z', HZ, 1, 2.5, 0, 2.5, 2, 3);
glazed('z', HZ, -2.5, 2.5, 2.5, 3.6, 6, 1);
for (const s of [-1, 1]) glazed('x', s * 1.0, HZ + 0.05, HZ + 1.02, 0.02, 2.45, 1, 3);   // doors, open
gableSegment(HZ + 0.1, M.cladding);
gableSegment(HZ - 0.1, M.plaster, 0.12).rotation.y = Math.PI;
// the sign
const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 5.0 / LOGO_ASPECT), M.logo);
sign.position.set(0, H + 0.98, HZ + 0.17); barn.add(sign);
box(5.16, 5.0 / LOGO_ASPECT + 0.16, 0.05, M.wood, 0, H + 0.98, HZ + 0.135, { parent: barn });   // frame

// strip of wall between the hall eaves and the garden room roof
wall('x', HX, -HZ, HZ, LT_HI + 0.05, H, 1, M.cladding, M.plaster);

// garden room (the old lean-to): glazed to the field, middle bay folded open
const GX = HX + LT;
for (let i = 0; i < BAYS; i++) {
  const z0 = colZ[i] + 0.1, z1 = colZ[i + 1] - 0.1;
  if (i === 2) {
    for (const z of [z0 + 0.05, z1 - 0.05]) glazed('z', z, GX, GX + 0.9, 0.02, LT_LO - 0.3, 1, 1);
    box(0.07, 0.3, z1 - z0, M.frame, GX, LT_LO - 0.15, (z0 + z1) / 2);
  } else glazed('x', GX, z0, z1, 0, LT_LO, 4, 2);
}
glazed('z', HZ, HX + 0.11, GX - 0.1, 0, LT_LO, 4, 2);
wall('z', -HZ, HX, GX, 0, LT_LO, -1);
for (const [z, out] of [[HZ, 1], [-HZ, -1]]) {      // triangles under the garden room roof
  const s = new THREE.Shape();
  s.moveTo(HX, LT_LO); s.lineTo(GX, LT_LO); s.lineTo(HX, LT_HI); s.closePath();
  for (const [dz, mat] of [[out * 0.1, M.cladding], [-out * 0.1, M.plaster]]) {
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), mat.clone());
    m.material.side = THREE.DoubleSide; m.position.z = z + dz; m.castShadow = true; barn.add(m);
  }
}
// garden room roof with three rooflights
{
  const ang = Math.atan2(LT_HI - LT_LO, LT), slope = Math.hypot(LT, LT_HI - LT_LO) + 0.5;
  const g = new THREE.Group();
  g.position.set(HX + LT / 2 + 0.15, (LT_HI + LT_LO) / 2 + 0.06, 0); g.rotation.z = -ang; barn.add(g);
  const lightZ = [colZ[0] + BAY / 2, colZ[2] + BAY / 2, colZ[4] + BAY / 2], lw = 2.6, ld = 2.6;
  // solid parts around the rooflights
  const edges = [-HZ - 0.3, ...lightZ.flatMap(z => [z - lw / 2, z + lw / 2]), HZ + 0.3];
  for (let i = 0; i < edges.length - 1; i++) {
    const z0 = edges[i], z1 = edges[i + 1], isLight = i % 2 === 1;
    if (!isLight) {
      box(slope, 0.05, z1 - z0, M.roof, 0, 0.03, (z0 + z1) / 2, { parent: g });
      box(slope, 0.04, z1 - z0, M.lining, 0, -0.03, (z0 + z1) / 2, { parent: g, cast: false });
    } else {
      const side = (slope - ld) / 2;
      for (const s of [-1, 1]) {
        box(side, 0.05, lw, M.roof, s * (ld / 2 + side / 2), 0.03, (z0 + z1) / 2, { parent: g });
        box(side, 0.04, lw, M.lining, s * (ld / 2 + side / 2), -0.03, (z0 + z1) / 2, { parent: g, cast: false });
      }
      const pane = box(ld, 0.012, lw, M.glass, 0, 0.02, (z0 + z1) / 2, { parent: g, cast: false, receive: false });
      pane.renderOrder = 2;
      box(0.05, 0.09, lw, M.frame, 0, 0.02, (z0 + z1) / 2, { parent: g });
    }
  }
}

// pendant lights down the hall
for (let i = 0; i < BAYS; i++) {
  const z = colZ[i] + BAY / 2, top = CY + R - 0.14;
  box(0.012, top - 4.35, 0.012, M.frame, 0, (top + 4.35) / 2, z, { cast: false });
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14), M.lamp);
  globe.position.set(0, 4.2, z); barn.add(globe);
}
const hallGlow = new THREE.PointLight('#ffd9a8', 40, 18, 2); hallGlow.position.set(0, 4.1, 0); scene.add(hallGlow);

// ---------------------------------------------------------------------------
// Inside: the floor plan from the family drawing
// ---------------------------------------------------------------------------
const furnish = [];          // rectangles you cannot walk through; added to `solids` later
const block = (x0, x1, z0, z1) => furnish.push({ x0, x1, z0, z1 });
const PLAY = { x0: GX + 2.2, x1: GX + 9.6, z0: -10.5, z1: -2.5 };   // outside play lawn
const BAR_Z = -6.0, STAFF_Z = -7.75, DEN_Z = -6.2;
{
  const FY = 0.06;           // top of the floor slab
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
  const C = {
    oak: mat('#c8a676'), lav: mat('#9b84d6'), lavDeep: mat('#6a4fb8'), cream: mat('#f3ecdf'),
    white: mat('#fbfaf7', { roughness: 0.4 }), sage: mat('#9db08a'), rose: mat('#e7a3b8'),
    brick: mat('#a5573f', { roughness: 0.95 }), metal: mat('#c9ccd0', { roughness: 0.35, metalness: 0.7 }),
    black: mat('#16141a', { roughness: 0.5 }), aub: mat('#2c2030', { roughness: 0.9 }),
    blue: mat('#3f7fd0'), yellow: mat('#f2c230'), red: mat('#d9503f'), green: mat('#58a55c'),
    choc: mat('#5a3a28'), fire: mat('#ff9a3c', { emissive: '#ff7a1a', emissiveIntensity: 2 }),
    screen: mat('#1c2a44', { emissive: '#27406e', emissiveIntensity: 0.9, roughness: 0.2 }),
    net: new THREE.MeshStandardMaterial({ color: '#20222a', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
    clear: new THREE.MeshStandardMaterial({ color: '#dff0f4', transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false }),
    grass: new THREE.MeshLambertMaterial({ color: '#7fa85a' }),
  };
  const group = (x, z, rot = 0, parent = barn, y = FY) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; parent.add(g); return g; };
  const cyl = (rt, rb, h, m, x, y, z, parent = barn, seg = 24) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); c.position.set(x, y, z);
    c.castShadow = true; c.receiveShadow = true; parent.add(c); return c;
  };
  const ball = (r, m, x, y, z, parent = barn, sy = 1) => {
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), m); s.position.set(x, y, z); s.scale.y = sy;
    s.castShadow = true; s.receiveShadow = true; parent.add(s); return s;
  };
  function label(text, w, h, parent, x, y, z, rot = 0, bg = '#fbf5ee', fg = PINK_DEEP) {
    const t = canvasTex(512, Math.max(32, Math.round(512 * h / w)), (ctx, cw, ch) => {
      ctx.fillStyle = bg; ctx.fillRect(0, 0, cw, ch); ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `600 ${Math.round(ch * 0.52)}px "Jost", "Avenir Next", "Helvetica Neue", sans-serif`;
      ctx.fillText(text, cw / 2, ch / 2 + ch * 0.04, cw * 0.9);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
    m.position.set(x, y, z); m.rotation.y = rot; parent.add(m); return m;
  }
  // many boxes as one mesh: list of [w, h, d, x, y, z]
  function parts(list) {
    const gs = list.map(([w, h, d, x, y, z]) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); return g; });
    let n = 0; gs.forEach(g => { n += g.attributes.position.count; });
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
    gs.forEach(g => { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return out;
  }
  const solidMesh = (list, m, parent = barn) => { const me2 = new THREE.Mesh(parts(list), m); me2.castShadow = true; me2.receiveShadow = true; parent.add(me2); return me2; };

  // --- chairs: two instanced meshes for all of them ---
  const chairs = [], stools = [];
  const seat = (tx, tz, dx, dz) => chairs.push([tx + dx, tz + dz, Math.atan2(dx, dz)]);
  function tableRound(x, z) {
    cyl(0.62, 0.62, 0.05, C.oak, x, FY + 0.745, z); cyl(0.05, 0.05, 0.72, C.black, x, FY + 0.36, z); cyl(0.3, 0.32, 0.03, C.black, x, FY + 0.015, z);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; seat(x, z, Math.sin(a) * 0.98, Math.cos(a) * 0.98); }
    block(x - 0.55, x + 0.55, z - 0.55, z + 0.55);
  }
  function tableSquare(x, z) {          // 6 seats
    box(1.3, 0.05, 1.3, C.oak, x, FY + 0.745, z); cyl(0.06, 0.06, 0.72, C.black, x, FY + 0.36, z, barn, 12); box(0.7, 0.03, 0.7, C.black, x, FY + 0.015, z);
    for (const s of [-1, 1]) { seat(x, z, -0.33, s * 0.98); seat(x, z, 0.33, s * 0.98); seat(x, z, s * 0.98, 0); }
    block(x - 0.62, x + 0.62, z - 0.62, z + 0.62);
  }
  function tableRect(x, z) {            // 10 seats, long side along Z
    box(1.0, 0.06, 3.2, C.oak, x, FY + 0.745, z);
    for (const s of [-1, 1]) { box(0.7, 0.72, 0.08, C.oak, x, FY + 0.36, z + s * 1.25); seat(x, z, 0, s * 1.95); }
    for (const s of [-1, 1]) for (const dz of [-1.125, -0.375, 0.375, 1.125]) seat(x, z, s * 0.85, dz);
    block(x - 0.5, x + 0.5, z - 1.6, z + 1.6);
  }
  function tableSmall(x, z) {           // 2 seats
    box(0.7, 0.04, 0.7, C.oak, x, FY + 0.745, z); cyl(0.04, 0.04, 0.72, C.black, x, FY + 0.36, z, barn, 10); cyl(0.22, 0.24, 0.03, C.black, x, FY + 0.015, z);
    for (const s of [-1, 1]) seat(x, z, 0, s * 0.62);
    block(x - 0.33, x + 0.33, z - 0.33, z + 0.33);
  }
  function fence(x0, z0, x1, z1, parent = barn, y = FY, m = C.white) {
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), len = alongX ? x1 - x0 : z1 - z0, n = Math.max(2, Math.round(Math.abs(len) / 0.16)), list = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = alongX ? x0 + len * t : x0, pz = alongX ? z0 : z0 + len * t;
      list.push([0.07, i % 6 === 0 ? 0.92 : 0.8, 0.07, px, y + (i % 6 === 0 ? 0.46 : 0.4), pz]);
    }
    for (const ry of [0.25, 0.62]) list.push(alongX ? [Math.abs(len), 0.06, 0.04, (x0 + x1) / 2, y + ry, z0] : [0.04, 0.06, Math.abs(len), x0, y + ry, (z0 + z1) / 2]);
    solidMesh(list, m, parent);
    block(Math.min(x0, x1) - 0.05, Math.max(x0, x1) + 0.05, Math.min(z0, z1) - 0.05, Math.max(z0, z1) + 0.05);
  }
  // --- play things ---
  function trampoline(g, r) {
    cyl(r - 0.18, r - 0.18, 0.03, C.black, 0, 0.55, 0, g, 32);
    const pad = new THREE.Mesh(new THREE.TorusGeometry(r - 0.08, 0.11, 10, 40), C.blue); pad.rotation.x = Math.PI / 2; pad.position.y = 0.56; pad.castShadow = true; g.add(pad);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, px = Math.sin(a) * r, pz = Math.cos(a) * r;
      cyl(0.025, 0.025, 2.1, C.metal, px, 1.05, pz, g, 8); ball(0.06, C.blue, px, 2.12, pz, g);
    }
    const net = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1.5, 32, 1, true), C.net); net.position.y = 1.35; g.add(net);
    block(g.position.x - r, g.position.x + r, g.position.z - r, g.position.z + r);
  }
  function swingSet(g, w) {              // top bar along local Z
    box(0.08, 0.08, w, C.red, 0, 1.95, 0, { parent: g });
    for (const s of [-1, 1]) for (const k of [-1, 1]) {
      const leg = box(0.07, 2.1, 0.07, C.red, k * 0.45, 0.98, s * w / 2, { parent: g }); leg.rotation.z = k * 0.43;
    }
    [-w / 4, w / 4].forEach((z, i) => {
      for (const d of [-0.2, 0.2]) box(0.015, 1.42, 0.015, C.metal, 0, 1.22, z + d, { parent: g, cast: false });
      box(0.2, 0.04, 0.46, i ? C.yellow : C.blue, 0, 0.5, z, { parent: g });
    });
    const p = g.position; block(p.x - 0.5, p.x + 0.5, p.z - w / 2 - 0.1, p.z + w / 2 + 0.1);
  }
  function slide(g, top) {               // steps at local -X, chute runs to +X
    const run = top * 1.9;
    box(0.7, 0.06, 0.7, C.red, 0, top, 0, { parent: g });
    for (const sx of [-0.32, 0.32]) for (const sz of [-0.32, 0.32]) box(0.06, top + 0.6, 0.06, C.red, sx, (top + 0.6) / 2, sz, { parent: g });
    for (const sz of [-0.32, 0.32]) box(0.7, 0.05, 0.05, C.red, 0, top + 0.58, sz, { parent: g });
    const n = Math.round(top / 0.22);
    for (let i = 1; i <= n; i++) box(0.22, 0.04, 0.6, C.blue, -0.35 - (n - i + 1) * 0.2, top * i / (n + 1), 0, { parent: g });
    const ang = Math.atan2(top - 0.12, run), len = Math.hypot(top - 0.12, run);
    const ch = new THREE.Group(); ch.position.set(0.35 + run / 2, (top + 0.12) / 2, 0); ch.rotation.z = -ang; g.add(ch);
    box(len, 0.04, 0.56, C.yellow, 0, 0, 0, { parent: ch });
    for (const sz of [-0.29, 0.29]) box(len, 0.16, 0.04, C.yellow, 0, 0.08, sz, { parent: ch });
    box(0.5, 0.04, 0.56, C.yellow, 0.35 + run + 0.22, 0.12, 0, { parent: g });
  }

  // === staff only: kitchen, staff room and cleaning store behind the bar ===
  box(W - 0.3, 3.4, 0.12, C.aub, 0, FY + 1.7, STAFF_Z);                              // wall behind the bar
  box(0.12, 3.4, HZ + STAFF_Z, C.cream, HX, FY + 1.7, (-HZ + STAFF_Z) / 2);          // wall to the play den
  box(0.9, 2.05, 0.05, C.lav, 3.7, FY + 1.03, STAFF_Z + 0.08);                       // staff door
  label('Staff only', 0.8, 0.2, barn, 3.7, 1.75, STAFF_Z + 0.115);
  box(5.2, 0.9, 0.6, C.metal, 1.3, FY + 0.45, -HZ + 0.45);                           // kitchen counter and sinks
  for (const x of [0, 1.1]) box(0.7, 0.04, 0.42, C.black, x, FY + 0.91, -HZ + 0.45);
  box(1.6, 0.75, 0.8, C.oak, 2.2, FY + 0.38, -9.4);                                  // staff table
  box(2.0, 2.6, 1.7, C.cream, -HX + 1.1, FY + 1.3, -HZ + 0.95);                      // cleaning store
  label('Cleaning store', 1.3, 0.22, barn, -HX + 2.115, 2.2, -HZ + 0.95, Math.PI / 2);
  label('Staff room', 1.3, 0.22, barn, 1.3, 2.2, -HZ + 0.17);
  block(-HX, HX, -HZ, BAR_Z + 0.45);                                                 // customers stop at the bar
  block(HX - 0.1, HX + 0.1, -HZ, STAFF_Z);

  // === the bar: cakes, pizza oven, ingredients. Neon logo above ===
  {
    const neonTex = new THREE.TextureLoader().load('logo-neon.jpg'); neonTex.colorSpace = THREE.SRGBColorSpace; neonTex.anisotropy = 8;
    const nw = 4.8, nh = nw * 667 / 2048;
    const neon = new THREE.Mesh(new THREE.PlaneGeometry(nw, nh), new THREE.MeshBasicMaterial({ map: neonTex, toneMapped: false }));
    neon.position.set(-0.6, FY + 2.5, STAFF_Z + 0.075); barn.add(neon);
    const glow = new THREE.PointLight('#b48cff', 14, 9, 2); glow.position.set(-0.6, 2.5, STAFF_Z + 1.2); scene.add(glow);

    box(6.0, 1.02, 0.6, C.oak, -0.6, FY + 0.51, BAR_Z); box(6.2, 0.05, 0.75, C.white, -0.6, FY + 1.045, BAR_Z);   // front counter
    label('Cakes', 1.2, 0.3, barn, 0.9, 0.62, BAR_Z + 0.305); label('Pizza', 1.2, 0.3, barn, -2.6, 0.62, BAR_Z + 0.305);
    // cake display
    box(1.7, 0.03, 0.5, C.white, 0.9, FY + 1.09, BAR_Z); box(1.7, 0.03, 0.5, C.white, 0.9, FY + 1.3, BAR_Z);
    box(1.7, 0.46, 0.5, C.clear, 0.9, FY + 1.31, BAR_Z, { cast: false, receive: false }).renderOrder = 2;
    const cakeCols = [C.choc, C.rose, C.cream, C.lav, C.yellow, C.choc];
    cakeCols.forEach((m, i) => {
      const x = 0.25 + i * 0.26, up = i % 2 ? 1.33 : 1.12;
      cyl(0.1, 0.1, 0.09, m, x, FY + up + 0.04, BAR_Z, barn, 14); ball(0.03, C.red, x, FY + up + 0.1, BAR_Z);
    });
    cyl(0.2, 0.2, 0.02, C.white, 2.0, FY + 1.19, BAR_Z); cyl(0.03, 0.08, 0.12, C.white, 2.0, FY + 1.13, BAR_Z, barn, 10);     // cake stand
    cyl(0.16, 0.16, 0.12, C.choc, 2.0, FY + 1.26, BAR_Z); cyl(0.165, 0.165, 0.025, C.rose, 2.0, FY + 1.33, BAR_Z);
    box(0.36, 0.26, 0.3, C.black, -1.0, FY + 1.2, BAR_Z);                              // till
    for (const x of [-2.6, -1.6, -0.4, 0.8]) stools.push([x, BAR_Z + 0.75, 0]);
    // back counter with the pizza oven and the ingredients
    box(7.0, 0.9, 0.6, C.oak, -0.9, FY + 0.45, STAFF_Z + 0.37); box(7.0, 0.04, 0.64, C.white, -0.9, FY + 0.92, STAFF_Z + 0.37);
    const ov = group(-3.2, STAFF_Z + 0.5);
    box(1.3, 0.25, 1.0, C.brick, 0, 1.06, 0, { parent: ov });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), C.brick); dome.position.y = 1.18; dome.castShadow = true; ov.add(dome);
    box(0.5, 0.3, 0.06, C.black, 0, 1.33, 0.6, { parent: ov }); box(0.4, 0.2, 0.02, C.fire, 0, 1.3, 0.632, { parent: ov, cast: false });
    cyl(0.1, 0.1, 1.7, C.black, 0, 2.6, -0.1, ov, 12);
    const fire = new THREE.PointLight('#ff8a3a', 3, 3.5, 2); fire.position.set(-3.2, 1.4, STAFF_Z + 1.3); scene.add(fire);
    [C.red, C.yellow, C.green, C.white, C.choc, C.rose].forEach((m, i) => {
      const x = -1.9 + i * 0.34; cyl(0.12, 0.1, 0.1, C.metal, x, FY + 0.99, STAFF_Z + 0.4, barn, 12); cyl(0.105, 0.105, 0.02, m, x, FY + 1.04, STAFF_Z + 0.4, barn, 12);
    });
    cyl(0.2, 0.2, 0.02, C.cream, 0.12, FY + 0.95, STAFF_Z + 0.42); cyl(0.17, 0.17, 0.012, C.red, 0.12, FY + 0.965, STAFF_Z + 0.42);   // a pizza to make
    box(0.5, 0.2, 0.4, C.metal, 1.8, FY + 0.9, STAFF_Z + 0.4);                         // bar sink
  }

  // === toilets near the front doors, with a sink ===
  {
    const x0 = -HX + 0.1, x1 = -2.7, z0 = 2.6, z1 = 6.6;
    box(x1 - x0, 2.55, z1 - z0, C.cream, (x0 + x1) / 2, FY + 1.275, (z0 + z1) / 2);
    for (const z of [3.6, 5.6]) { box(0.05, 2.05, 0.85, C.lav, x1 + 0.03, FY + 1.03, z); ball(0.04, C.metal, x1 + 0.08, FY + 1.0, z + 0.3); }
    label('Toilets', 1.3, 0.3, barn, x1 + 0.012, 2.32, 4.6, Math.PI / 2);
    box(1.4, 0.85, 0.5, C.oak, -3.55, FY + 0.43, z1 + 0.26); box(1.44, 0.04, 0.54, C.white, -3.55, FY + 0.87, z1 + 0.26);           // sink
    cyl(0.2, 0.16, 0.1, C.white, -3.55, FY + 0.94, z1 + 0.27); cyl(0.015, 0.015, 0.2, C.metal, -3.55, FY + 1.0, z1 + 0.08, barn, 8);
    box(0.9, 0.7, 0.03, C.metal, -3.55, FY + 1.6, z1 + 0.02, { cast: false });
    block(x0, x1, z0, z1 + 0.52);
  }

  // === by the door: lavender doormat, welcome desk, swirly seat ===
  {
    const matTex = canvasTex(512, 300, (ctx, w, h) => {
      ctx.fillStyle = '#8f78cf'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#f3ecdf'; ctx.lineWidth = 8; ctx.strokeRect(16, 16, w - 32, h - 32);
      ctx.fillStyle = '#f3ecdf'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'italic 600 92px Georgia, serif'; ctx.fillText('Welcome', w / 2, h / 2 - 20);
      ctx.fillStyle = '#5b3fa6'; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(w / 2 + s * (60 + i * 16), h - 70 - (i % 2) * 8, 7, 14, s * 0.5, 0, 7); ctx.fill(); }
    });
    const dm = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.05), new THREE.MeshStandardMaterial({ map: matTex, roughness: 1 }));
    dm.rotation.x = -Math.PI / 2; dm.position.set(0, FY + 0.012, HZ - 0.85); dm.receiveShadow = true; barn.add(dm);
    box(1.5, 1.05, 0.6, C.lavDeep, 3.0, FY + 0.525, 9.3); box(1.6, 0.05, 0.7, C.oak, 3.0, FY + 1.07, 9.3);
    label('Welcome', 1.2, 0.3, barn, 3.0 - 0.0, 0.7, 9.3 + 0.305); block(2.25, 3.75, 9.0, 9.6);
    const sw = group(-3.3, 9.9);          // swirly seat: a round seat that winds up to a centre post
    cyl(0.62, 0.62, 0.4, C.lav, 0, 0.2, 0, sw, 28); cyl(0.6, 0.6, 0.06, C.rose, 0, 0.43, 0, sw, 28);
    cyl(0.26, 0.3, 0.5, C.lavDeep, 0, 0.7, 0, sw, 20); ball(0.26, C.lavDeep, 0, 0.95, 0, sw, 0.5);
    for (let i = 0; i < 10; i++) { const a = i * 0.63; ball(0.05, C.cream, Math.sin(a) * (0.58 - i * 0.03), 0.47, Math.cos(a) * (0.58 - i * 0.03), sw); }
    block(-3.9, -2.7, 9.3, 10.5);
  }

  // === chilling area: sofas, bean bags, TV ===
  {
    box(0.06, 0.85, 1.5, C.black, -HX + 0.14, FY + 1.75, -3.45); box(0.02, 0.76, 1.4, C.screen, -HX + 0.18, FY + 1.75, -3.45, { cast: false });
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 4.6), mat('#cfc3ee', { roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(-2.95, FY + 0.01, -2.1); rug.receiveShadow = true; barn.add(rug);
    const sofa = (x, z, rot, m) => {
      const g = group(x, z, rot);
      box(2.0, 0.42, 0.85, m, 0, 0.21, 0, { parent: g }); box(2.0, 0.5, 0.22, m, 0, 0.62, 0.32, { parent: g });
      for (const s of [-1, 1]) box(0.2, 0.6, 0.85, m, s * 0.9, 0.3, 0, { parent: g });
      for (const s of [-0.45, 0.45]) box(0.8, 0.14, 0.55, C.cream, s, 0.46, -0.1, { parent: g });
    };
    sofa(-1.75, -3.45, Math.PI / 2, C.lav); block(-2.2, -1.3, -4.5, -2.4);
    sofa(-3.2, -0.35, 0, C.sage); block(-4.25, -2.15, -0.8, 0.1);
    [[-3.75, -1.75, C.rose], [-2.75, -2.0, C.lavDeep], [-3.7, -4.75, C.yellow]].forEach(([x, z, m]) => ball(0.42, m, x, FY + 0.27, z, barn, 0.68));
    box(0.9, 0.06, 0.55, C.oak, -3.0, FY + 0.36, -3.3); for (const s of [-1, 1]) box(0.05, 0.34, 0.5, C.oak, -3.0 + s * 0.38, FY + 0.17, -3.3);
    block(-3.45, -2.55, -3.6, -3.0);
  }

  // === tables. Round: 4 seats. Square: 6 seats. Rectangle: 10 seats ===
  tableRect(1.9, -1.9); tableSquare(2.3, 2.6); tableSquare(2.3, 6.0);                      // main hall
  tableRound(6.1, -4.1); tableSquare(8.2, -4.2); tableSquare(6.0, 1.0); tableRect(6.0, 5.6);   // garden room
  for (let i = 0; i < 6; i++) tableSmall(8.75, 3.4 + i * 1.38);

  // === play den in the garden room ===
  {
    const tex = canvasTex(256, 256, (ctx, w) => {
      const cols = ['#b9a6ea', '#f3c1d0', '#bfd2ab', '#f6e7b0']; const n = 4, s = w / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { ctx.fillStyle = cols[(i + j * 3) % 4]; ctx.fillRect(i * s, j * s, s, s); ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.strokeRect(i * s, j * s, s, s); }
    }, 0.5, 0.5);
    box(LT - 0.2, 0.03, DEN_Z + HZ - 0.1, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), HX + LT / 2, FY + 0.015, (DEN_Z - HZ) / 2, { cast: false });
    fence(HX + 0.15, DEN_Z, 7.9, DEN_Z); fence(9.2, DEN_Z, GX - 0.12, DEN_Z); fence(HX + 0.05, STAFF_Z, HX + 0.05, DEN_Z);
    label('Play den', 1.2, 0.3, barn, 6.6, 1.05, DEN_Z + 0.06);
    trampoline(group(7.95, -9.45), 1.3);
    swingSet(group(5.55, -9.7), 2.2);
    slide(group(5.75, -7.15), 0.85);
    block(5.2, 8.0, -7.5, -6.8);
  }

  // === outside play area in the garden ===
  {
    const P = PLAY, cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2;
    box(P.x1 - P.x0, 0.05, P.z1 - P.z0, C.grass, cx, -0.02, cz, { cast: false, parent: scene });
    fence(P.x0, P.z0, P.x1, P.z0, scene, 0, C.cream); fence(P.x0, P.z1, P.x1, P.z1, scene, 0, C.cream); fence(P.x1, P.z0, P.x1, P.z1, scene, 0, C.cream);
    fence(P.x0, P.z0, P.x0, -5.2, scene, 0, C.cream); fence(P.x0, -3.9, P.x0, P.z1, scene, 0, C.cream);
    swingSet(group(cx + 1.2, P.z0 + 2.2, Math.PI / 2, scene, 0), 3.0);
    block(cx - 0.4, cx + 2.8, P.z0 + 1.7, P.z0 + 2.7);
    slide(group(P.x0 + 2.2, cz + 1.6, 0, scene, 0), 1.3); block(P.x0 + 1.2, P.x0 + 5.6, cz + 1.2, cz + 2.0);
    trampoline(group(P.x1 - 1.9, cz + 1.4, 0, scene, 0), 1.2);
    const bench = group(P.x0 + 1.6, P.z0 + 0.7, Math.PI, scene, 0);
    box(1.6, 0.06, 0.4, C.oak, 0, 0.45, 0, { parent: bench }); box(1.6, 0.4, 0.05, C.oak, 0, 0.75, 0.2, { parent: bench });
    for (const s of [-0.7, 0.7]) box(0.06, 0.45, 0.4, C.oak, s, 0.22, 0, { parent: bench });
    const post = group(P.x0 - 0.1, -3.6, 0, scene, 0); box(0.08, 1.5, 0.08, C.oak, 0, 0.75, 0, { parent: post });
    label('Play area', 1.0, 0.26, post, -0.05, 1.3, 0, -Math.PI / 2);
  }

  // === people (3D model only): staff at the bar, children in the play areas ===
  {
    const skins = [mat('#f0c9a6'), mat('#c98f62'), mat('#8a5a3c'), mat('#f6d8bd')];
    const hairs = [mat('#3a2a1e'), mat('#1d1a18'), mat('#b9843f'), mat('#7a4a2a')];
    // origin at the feet, face to local +Z, height 1.7 before scale
    function person(g, { shirt, legs, skin = 0, hair = 0, apron = null, hat = false, sit = false, long = false, arms = 0.15 }) {
      const sk = skins[skin], hr = hairs[hair], hip = sit ? 0.5 : 0.86;
      for (const s of [-0.1, 0.1]) {
        if (sit) { box(0.13, 0.13, 0.44, legs, s, hip, 0.2, { parent: g }); box(0.12, 0.42, 0.12, legs, s, hip - 0.24, 0.4, { parent: g }); box(0.12, 0.07, 0.24, C.black, s, hip - 0.47, 0.45, { parent: g }); }
        else { box(0.14, hip, 0.15, legs, s, hip / 2, 0, { parent: g }); box(0.13, 0.07, 0.26, C.black, s, 0.035, 0.05, { parent: g }); }
      }
      cyl(0.17, 0.2, 0.56, shirt, 0, hip + 0.28, 0, g, 14);
      if (apron) box(0.34, 0.7, 0.03, apron, 0, hip + 0.1, 0.19, { parent: g });
      for (const s of [-1, 1]) {
        const a = cyl(0.05, 0.045, 0.56, shirt, s * 0.24, hip + 0.3, 0.06, g, 8); a.rotation.set(-arms * 3, 0, s * 0.16);
        ball(0.055, sk, s * 0.27, hip + 0.04 + arms * 0.5, 0.06 + arms * 0.75, g);
      }
      cyl(0.055, 0.06, 0.1, sk, 0, hip + 0.6, 0, g, 10);
      ball(0.125, sk, 0, hip + 0.76, 0, g, 1.1);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hr); cap.position.set(0, hip + 0.775, -0.012); cap.castShadow = true; g.add(cap);
      if (long) box(0.2, 0.26, 0.07, hr, 0, hip + 0.66, -0.1, { parent: g });
      for (const s of [-0.045, 0.045]) ball(0.014, C.black, s, hip + 0.78, 0.118, g);
      if (hat) { cyl(0.13, 0.115, 0.16, C.white, 0, hip + 0.94, 0, g, 14); ball(0.14, C.white, 0, hip + 1.04, 0, g, 0.6); }
      return g;
    }
    const kid = (g, o, h = 1.15) => { person(g, o); g.scale.setScalar(h / 1.7); return g; };
    // pizza chef at the oven, and a server behind the cake display
    person(group(-2.35, -6.72, -2.2), { shirt: C.white, legs: C.aub, skin: 1, hair: 1, apron: C.lavDeep, hat: true, arms: 0.3 });
    // the baker, who makes the cakes and the bread: a finer figure with a tray of new loaves
    const crust = mat('#c98a45', { roughness: 0.9 }), crustDark = mat('#a86a2e', { roughness: 0.9 }), jacket = mat('#fdfcf8', { roughness: 0.7 });
    const loaf = (parent, x, y, z, s = 1, rot = 0) => {
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.055 * s, 0.14 * s, 6, 12), crust); l.rotation.set(0, rot, Math.PI / 2); l.scale.set(1, 1, 0.8);
      l.position.set(x, y, z); l.castShadow = true; parent.add(l);
      for (const k of [-0.05, 0, 0.05]) { const c = box(0.012 * s, 0.012, 0.075 * s, crustDark, x + k * s, y + 0.047 * s, z, { parent, cast: false }); c.rotation.y = rot + 0.5; }
      return l;
    };
    const limb = (g, a, b, r, m) => {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb);
      const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 5, 10), m); c.position.copy(va).add(vb).multiplyScalar(0.5);
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()); c.castShadow = true; g.add(c); return c;
    };
    const baker = group(0.3, -6.78, 0);
    {
      const g = baker, sk = skins[0], hr = hairs[3], trousers = mat('#3b4a63');
      for (const s of [-0.1, 0.1]) { limb(g, [s, 0.1, 0], [s, 0.86, 0], 0.075, trousers); const sh = ball(0.085, C.black, s, 0.05, 0.05, g, 0.6); sh.scale.z = 1.6; }
      const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 6, 16), jacket); torso.position.y = 1.16; torso.scale.set(1, 1, 0.8); torso.castShadow = true; g.add(torso);
      for (const s of [-0.05, 0.05]) for (const y of [1.08, 1.2, 1.32]) ball(0.014, C.metal, s, y, 0.153, g);        // jacket buttons
      box(0.36, 0.62, 0.02, C.lav, 0, 0.9, 0.158, { parent: g }); box(0.38, 0.05, 0.03, C.lavDeep, 0, 1.19, 0.158, { parent: g });   // apron
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.028, 8, 16), C.lavDeep); scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.47; g.add(scarf);
      for (const s of [-1, 1]) {
        ball(0.075, jacket, s * 0.22, 1.4, 0, g);
        limb(g, [s * 0.23, 1.4, 0], [s * 0.25, 1.14, 0.08], 0.055, jacket);
        limb(g, [s * 0.25, 1.14, 0.08], [s * 0.2, 1.17, 0.34], 0.047, sk);
        ball(0.055, sk, s * 0.2, 1.18, 0.37, g);
      }
      cyl(0.055, 0.06, 0.08, sk, 0, 1.52, 0, g, 12);
      const head = ball(0.13, sk, 0, 1.68, 0, g, 1.08);
      for (const s of [-1, 1]) { ball(0.017, C.black, s * 0.047, 1.7, 0.118, g); ball(0.03, sk, s * 0.128, 1.68, 0, g); ball(0.028, C.rose, s * 0.078, 1.645, 0.098, g, 0.6); }
      ball(0.022, sk, 0, 1.665, 0.128, g);
      const smile = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.007, 6, 14, Math.PI), C.aub); smile.rotation.z = Math.PI; smile.position.set(0, 1.635, 0.118); g.add(smile);
      const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.137, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), hr); hairBack.position.set(0, 1.69, -0.03); hairBack.rotation.x = -0.6; g.add(hairBack);
      cyl(0.125, 0.12, 0.09, C.white, 0, 1.815, 0, g, 18);                                   // baker hat: band and soft top
      const top = ball(0.165, C.white, 0, 1.93, 0, g, 0.72); for (let i = 0; i < 6; i++) ball(0.07, C.white, Math.sin(i * 1.047) * 0.11, 1.9, Math.cos(i * 1.047) * 0.11, g);
      box(0.56, 0.025, 0.34, C.metal, 0, 1.205, 0.42, { parent: g });                         // tray of new bread
      loaf(g, -0.16, 1.265, 0.42, 1, 1.57); loaf(g, 0, 1.265, 0.42, 1.05, 1.57); loaf(g, 0.16, 1.265, 0.42, 1, 1.57);
    }
    // bread on the counter and on a rack behind the baker
    const board = group(-0.3, BAR_Z, 0, barn, FY + 1.07);
    box(0.5, 0.03, 0.4, C.oak, 0, 0.015, 0, { parent: board }); loaf(board, -0.09, 0.085, -0.06, 1.15, 0.3); loaf(board, 0.1, 0.085, 0.07, 1.1, -0.4);
    const basket = cyl(0.17, 0.13, 0.13, mat('#b98a52', { roughness: 1 }), -0.75, FY + 1.135, BAR_Z - 0.05, barn, 14);
    for (let i = 0; i < 4; i++) { const b = limb(barn, [-0.75 + (i - 1.5) * 0.06, FY + 1.12, BAR_Z - 0.05], [-0.75 + (i - 1.5) * 0.13, FY + 1.42, BAR_Z - 0.05 + (i % 2 ? 0.05 : -0.05)], 0.027, crust); b.castShadow = true; }   // baguettes
    const rack = group(0.95, STAFF_Z + 0.4, 0, barn, FY + 0.94);
    for (const y of [0.02, 0.3]) box(1.2, 0.025, 0.4, C.oak, 0, y, 0, { parent: rack });
    for (const s of [-0.59, 0.59]) box(0.03, 0.32, 0.4, C.oak, s, 0.16, 0, { parent: rack });
    for (let i = 0; i < 5; i++) { loaf(rack, -0.44 + i * 0.22, 0.09, 0, 1.15, 1.57); if (i < 4) loaf(rack, -0.33 + i * 0.22, 0.37, 0, 1.0, 1.57); }
    label('Bread', 0.6, 0.18, barn, -0.5, 0.62, BAR_Z + 0.306);
    animated.push(t => { baker.rotation.y = Math.sin(t * 0.45) * 0.22; baker.position.y = FY + Math.abs(Math.sin(t * 0.9)) * 0.012; });
    // play den
    const P = PLAY, cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2;
    const jump1 = kid(group(7.95, -9.45, -0.6), { shirt: C.yellow, legs: C.blue, skin: 3, hair: 3, long: true, arms: 0.5 }, 1.1);
    kid(group(5.55, -9.15, -Math.PI / 2, barn, FY + 0.13), { shirt: C.red, legs: C.blue, skin: 2, hair: 1, sit: true }, 1.05);
    kid(group(5.75, -7.15, Math.PI / 2, barn, FY + 0.88), { shirt: C.green, legs: C.aub, skin: 0, hair: 2, arms: 0.4 }, 1.0);
    // outside play area
    const jump2 = kid(group(P.x1 - 1.9, cz + 1.4, 2.4, scene, 0), { shirt: C.rose, legs: C.lavDeep, skin: 1, hair: 0, long: true, arms: 0.5 }, 1.2);
    kid(group(cx + 1.95, P.z0 + 2.2, 0, scene, 0.14), { shirt: C.blue, legs: C.choc, skin: 3, hair: 2, sit: true }, 1.1);
    const run = kid(group(13.6, -7.2, 0, scene, 0), { shirt: C.yellow, legs: C.green, skin: 2, hair: 1, arms: 0.35 }, 1.2);
    const chase = kid(group(13.6, -7.2, 0, scene, 0), { shirt: C.lav, legs: C.blue, skin: 0, hair: 3, long: true, arms: 0.35 }, 1.05);
    const hop = (g, base, t, ph) => { const u = (t * 0.9 + ph) % 1; g.position.y = base + 4 * u * (1 - u) * 0.55; g.rotation.y += 0.004; };
    animated.push(t => {
      hop(jump1, FY + 0.57, t, 0); hop(jump2, 0.57, t, 0.45);
      [[run, 0], [chase, 2.1]].forEach(([g, ph]) => {
        const a = -t * 1.1 + ph; g.position.set(13.6 + Math.cos(a) * 1.05, Math.abs(Math.sin(t * 9 + ph)) * 0.06, -7.2 + Math.sin(a) * 1.05);
        g.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a));
      });
    });
    animated[animated.length - 1](0);
  }

  // === small sign on the front: who made the design ===
  {
    const w = 1.25, h = 0.5;
    const t = canvasTex(512, 205, (ctx, cw, ch) => {
      ctx.fillStyle = '#fbf5ee'; ctx.fillRect(0, 0, cw, ch); ctx.strokeStyle = '#b9a6ea'; ctx.lineWidth = 6; ctx.strokeRect(12, 12, cw - 24, ch - 24);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#7a6a8a';
      ctx.font = '500 34px "Jost", "Avenir Next", "Helvetica Neue", sans-serif'; ctx.fillText('DESIGNED BY', cw / 2, 64);
      ctx.fillStyle = '#5a3f9e'; ctx.font = 'italic 600 56px "Playfair Display", Georgia, serif'; ctx.fillText('Syd and Annabelle', cw / 2, 130, cw * 0.86);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }));
    m.position.set(3.45, 1.75, HZ + 0.19); barn.add(m);
    box(w + 0.1, h + 0.1, 0.04, M.wood, 3.45, 1.75, HZ + 0.165, { parent: barn });
  }

  // === blue neon heart lights ===
  {
    const neonBlue = new THREE.MeshBasicMaterial({ color: '#4fb4ff', toneMapped: false });
    const halo = new THREE.MeshBasicMaterial({ color: '#2f8cff', transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const pts = [];
    for (let i = 0; i < 48; i++) {
      const t = (i / 48) * Math.PI * 2;
      pts.push(new THREE.Vector3(16 * Math.sin(t) ** 3 / 32, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 32 + 0.08, 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts, true);
    const tubeGeo = new THREE.TubeGeometry(curve, 96, 0.022, 8, true), haloGeo = new THREE.TubeGeometry(curve, 96, 0.07, 8, true);
    function heart(size, x, y, z, rot = 0, hang = 0) {
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rot; g.scale.setScalar(size); barn.add(g);
      g.add(new THREE.Mesh(tubeGeo, neonBlue), new THREE.Mesh(haloGeo, halo));
      if (hang) for (const sx of [-0.28, 0.28]) box(0.008, hang, 0.008, C.black, x + Math.cos(rot) * sx * size, y + 0.42 * size + hang / 2, z - Math.sin(rot) * sx * size, { cast: false });
    }
    const glowAt = (x, y, z, power = 7) => { const l = new THREE.PointLight('#4aa8ff', power, 7, 2); l.position.set(x, y, z); scene.add(l); };
    heart(1.5, 0, 5.75, -HZ + 0.24);                                   // big heart high on the back wall
    heart(1.1, 0, 4.55, HZ - 0.24, Math.PI);                           // above the front doors, inside
    heart(0.9, -HX + 0.22, 3.15, -3.45, Math.PI / 2);                  // above the TV
    heart(0.9, -HX + 0.22, 3.3, 4.6, Math.PI / 2);                     // above the toilets
    heart(0.45, -2.66, 1.55, 4.6, Math.PI / 2);                        // between the toilet doors
    for (const z of [-6.75, -2.25, 2.25, 6.75]) for (const x of [-2.5, 2.5]) heart(0.7, x, 3.85, z, 0, H - 3.85 - 0.3);   // hung from the roof ties
    heart(0.9, HX + LT / 2, 2.1, -HZ + 0.24);                          // play den wall
    heart(0.6, 3.0, 1.75, 9.3 + 0.02);                                 // above the welcome desk
    glowAt(0, 5.2, -HZ + 1.4, 10); glowAt(0, 4.3, HZ - 1.4); glowAt(-HX + 1.3, 3.0, 0.6, 9); glowAt(0, 3.6, -2.25); glowAt(0, 3.6, 4.5); glowAt(HX + LT / 2, 2.0, -HZ + 1.3, 5);
  }

  // build the chairs and stools
  const chairFrame = parts([[0.42, 0.04, 0.42, 0, 0.45, 0], [0.42, 0.42, 0.04, 0, 0.72, 0.19],
    ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => [0.04, 0.45, 0.04, a * 0.18, 0.225, b * 0.18])]);
  const chairPad = parts([[0.38, 0.05, 0.38, 0, 0.49, 0]]);
  const stoolGeo = parts([[0.36, 0.05, 0.36, 0, 0.76, 0], ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => [0.035, 0.75, 0.035, a * 0.15, 0.375, b * 0.15]), [0.3, 0.03, 0.03, 0, 0.3, 0.15]]);
  const inst = (geo, m, list) => {
    const im = new THREE.InstancedMesh(geo, m, list.length), d = new THREE.Object3D();
    list.forEach(([x, z, r], i) => { d.position.set(x, FY, z); d.rotation.set(0, r, 0); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; barn.add(im);
  };
  inst(chairFrame, C.oak, chairs); inst(chairPad, C.lav, chairs); inst(stoolGeo, C.oak, stools);
}

// ---------------------------------------------------------------------------
// Ground, track, forecourt
// ---------------------------------------------------------------------------
{
  const g = new THREE.PlaneGeometry(1400, 1400); g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1400, uv.getY(i) * 1400);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: texField }));
  m.position.y = -0.06; m.receiveShadow = true; scene.add(m);
}
const PAD = { x0: TX + 1.6, x1: GX + 2.2, z0: -HZ - 1.8, z1: HZ + 7.5 };
box(PAD.x1 - PAD.x0, 0.06, PAD.z1 - PAD.z0, M.gravel, (PAD.x0 + PAD.x1) / 2, -0.035, (PAD.z0 + PAD.z1) / 2, { cast: false, parent: scene });

const trackCurve = new THREE.LineCurve3(new THREE.Vector3(TX, 0, 128), new THREE.Vector3(TX, 0, -128));
const trackPts = trackCurve.getSpacedPoints(110);
{
  const pos = [], uv = [], idx = [], half = 1.7;
  trackPts.forEach((p, i) => {
    const t = trackCurve.getTangentAt(i / 110), nx = t.z, nz = -t.x;
    pos.push(p.x - nx * half, -0.02, p.z - nz * half, p.x + nx * half, -0.02, p.z + nz * half);
    uv.push(0, p.z, half * 2, p.z);
  });
  for (let i = 0; i < trackPts.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, M.track); m.material.side = THREE.DoubleSide; m.receiveShadow = true; scene.add(m);
}
box(6.6, 0.02, 256, new THREE.MeshLambertMaterial({ color: '#7f9a58' }), TX - 0.6, -0.045, 0, { cast: false, parent: scene });   // grass verge
function nearTrack(x, z, d) { return Math.abs(x - TX) < d; }

// ---------------------------------------------------------------------------
// Lavender
// ---------------------------------------------------------------------------
function merge(parts) {
  let n = 0; for (const p of parts) n += p.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  let o = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array, o); nor.set(p.attributes.normal.array, o); col.set(p.attributes.color.array, o);
    o += p.attributes.position.count * 3;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
function paint(geom, fn) {
  const g = geom.toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(col, p.getY(i)); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); return g;
}
// A lavender plant: a low mound with a speckled bloom texture, plus crossed cards that show many fine flower stems.
const texLavender = (() => {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const g = cv.getContext('2d'), r = rng(31);
  const purples = ['#5f4aa0', '#6f5ab2', '#7d68c0', '#8a76cc', '#9a88d6', '#ad9be2'];
  // left half: side view on a clear background
  for (let i = 0; i < 260; i++) {              // grey-green leaves in the lower part
    const a = (r() - 0.5) * 2.5, len = 60 + r() * 130, x0 = 256 + (r() - 0.5) * 150;
    g.strokeStyle = ['#56704e', '#6b8262', '#7f937a', '#4a6244'][i % 4]; g.lineWidth = 3 + r() * 3; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, 512); g.quadraticCurveTo(x0 + Math.sin(a) * len * 0.4, 512 - len * 0.6, x0 + Math.sin(a) * len, 512 - Math.cos(a) * len * 0.75); g.stroke();
  }
  for (let i = 0; i < 150; i++) {              // stems with flower spikes
    const a = (r() - 0.5) * 2.2, len = 250 + r() * 230, x0 = 256 + (r() - 0.5) * 120;
    const x1 = Math.max(10, Math.min(502, x0 + Math.sin(a) * len * 0.62)), y1 = Math.max(12, 512 - Math.cos(a * 0.8) * len);
    const mx = x0 + (x1 - x0) * 0.35, my = 512 - (512 - y1) * 0.6;
    g.strokeStyle = '#6f8a62'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x0, 500); g.quadraticCurveTo(mx, my, x1, y1); g.stroke();
    const n = 7 + Math.floor(r() * 5), dx = (x1 - mx) / 14, dy = (y1 - my) / 14;
    for (let k = 0; k < n; k++) {
      const t = k / n; g.fillStyle = purples[Math.min(5, Math.floor(r() * 3 + t * 3))];
      g.beginPath(); g.ellipse(x1 - dx * k * 0.75 + (r() - 0.5) * 3, y1 - dy * k * 0.75, 3.2 + (1 - t) * 3.2 * (0.5 + t), 4.2, 0, 0, 6.3); g.fill();
    }
  }
  // right half: bloom seen from above
  g.fillStyle = '#566b4f'; g.fillRect(512, 0, 512, 512);
  for (let i = 0; i < 5200; i++) {
    g.fillStyle = r() < 0.12 ? '#6f8565' : purples[Math.floor(r() * 6)];
    g.beginPath(); g.ellipse(512 + r() * 512, r() * 512, 2 + r() * 4, 2 + r() * 3, r() * 3, 0, 6.3); g.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
})();
function bushGeometry(seed) {
  const r = rng(seed), pos = [], nor = [], uv = [];
  const dome = new THREE.SphereGeometry(0.4, 9, 3, 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
  const dp = dome.attributes.position, dn = dome.attributes.normal;
  for (let i = 0; i < dp.count; i++) {
    const x = dp.getX(i), y = dp.getY(i) * 1.05, z = dp.getZ(i);
    pos.push(x, y, z); nor.push(dn.getX(i) * 0.5, 0.6 + dn.getY(i) * 0.4, dn.getZ(i) * 0.5);
    uv.push(0.5 + (x / 0.4 * 0.5 + 0.5) * 0.5, z / 0.4 * 0.5 + 0.5);
  }
  const cards = 4, w = 0.5, h = 0.64;
  for (let k = 0; k < cards; k++) {
    const a = (k / cards) * Math.PI + (r() - 0.5) * 0.3, cx = Math.cos(a) * w, cz = Math.sin(a) * w, flip = r() > 0.5;
    const P = [[-cx, 0, -cz, 0, 0], [cx, 0, cz, 1, 0], [cx, h, cz, 1, 1], [-cx, h, -cz, 0, 1]];
    for (const i of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) {
      const q = P[i]; pos.push(q[0], q[1], q[2]); nor.push(0, 1, 0); uv.push((flip ? 1 - q[3] : q[3]) * 0.5, q[4]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}
const wind = { value: 0 };
const lavenderMat = new THREE.MeshLambertMaterial({ map: texLavender, alphaTest: 0.4 });
lavenderMat.onBeforeCompile = s => {
  s.uniforms.uTime = wind;
  s.vertexShader = 'uniform float uTime;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  #ifdef USE_INSTANCING
    float ph = instanceMatrix[3].x * 0.33 + instanceMatrix[3].z * 0.21;
    float sw = sin(uTime * 1.5 + ph) * 0.06 + sin(uTime * 2.6 + ph * 1.7) * 0.025;
    transformed.x += sw * position.y; transformed.z += sw * 0.6 * position.y;
  #endif`);
};
{
  const coarse = matchMedia('(pointer: coarse)').matches;
  const step = coarse ? 1.0 : 0.88, spikes = coarse ? 18 : 24;
  const X0 = TX + 2.6, X1 = 63, Z0 = -50, Z1 = 104, r = rng(77), spots = [];
  for (let x = Math.ceil(X0 / ROW) * ROW; x <= X1; x += ROW) {
    for (let z = Z0; z <= Z1; z += step) {
      const px = x + (r() - 0.5) * 0.16, pz = z + (r() - 0.5) * 0.3;
      if (px > PAD.x0 - 0.5 && px < PAD.x1 + 0.5 && pz > PAD.z0 - 0.5 && pz < PAD.z1 + 0.5) continue;
      if (nearTrack(px, pz, 2.5)) continue;
      if (px > PLAY.x0 - 0.6 && px < PLAY.x1 + 0.6 && pz > PLAY.z0 - 0.6 && pz < PLAY.z1 + 0.6) continue;
      spots.push([px, pz]);
    }
  }
  const mesh = new THREE.InstancedMesh(bushGeometry(5, spikes), lavenderMat, spots.length);
  const d = new THREE.Object3D(), c = new THREE.Color();
  spots.forEach(([x, z], i) => {
    const s = 0.95 + r() * 0.4;
    d.position.set(x, -0.04, z); d.rotation.y = r() * 6.283; d.scale.set(s * 1.15, s, s * 1.15); d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
    const v = 0.86 + r() * 0.28; mesh.setColorAt(i, c.setRGB(v * (0.96 + r() * 0.1), v, v * (0.98 + r() * 0.08)));
  });
  mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh);

  // planters by the door
  for (const sx of [-1, 1]) {
    const px = sx * 3.3, pz = HZ + 0.75;
    box(1.5, 0.55, 0.6, M.wood, px, 0.27, pz, { parent: scene });
    const pl = new THREE.InstancedMesh(bushGeometry(9, 26), lavenderMat, 3);
    for (let i = 0; i < 3; i++) { d.position.set(px - 0.48 + i * 0.48, 0.5, pz); d.rotation.y = i * 2; d.scale.setScalar(0.72); d.updateMatrix(); pl.setMatrixAt(i, d.matrix); pl.setColorAt(i, c.setRGB(1, 1, 1)); }
    scene.add(pl);
  }
}

// ---------------------------------------------------------------------------
// Hedges, trees, gate, roadside sign
// ---------------------------------------------------------------------------
{
  const hedge = new THREE.MeshLambertMaterial({ color: '#3f5a36' });
  const blob = detail => { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, nr = g.attributes.normal, v = new THREE.Vector3(), q = rng(detail * 13 + 3);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); nr.setXYZ(i, v.x, v.y, v.z); const k = 0.94 + 0.09 * Math.sin(v.x * 9 + v.y * 5) * Math.cos(v.z * 8 + v.y * 3) + 0.05 * Math.sin(v.y * 17 + v.x * 13); p.setXYZ(i, v.x * k, v.y * k, v.z * k); }
    return g; };
  const seg = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 3.2), r = rng(Math.abs(Math.round(x0 * 7 + z0 * 3)) + 1);
    const g = blob(2), mesh = new THREE.InstancedMesh(g, hedge, n), d = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      d.position.set(x0 + (x1 - x0) * t + (r() - 0.5) * 0.6, 0.9, z0 + (z1 - z0) * t + (r() - 0.5) * 0.6);
      d.scale.set(2 + r() * 0.6, 1.5 + r() * 0.9, 2 + r() * 0.6); d.rotation.y = r() * 6; d.updateMatrix(); mesh.setMatrixAt(i, d.matrix);
    }
    scene.add(mesh);
  };
  const WX = TX - 4.6;        // the hedge and tree line on the far side of the track
  seg(TX + 2.6, -53, 66, -53); seg(66, -53, 66, 107); seg(TX + 2.6, 107, 66, 107);
  seg(WX, -128, WX, 128); seg(WX - 1.6, -128, WX - 1.6, 128);
  {
    const r = rng(53), n = 46, d = new THREE.Object3D(), c = new THREE.Color();
    const leaves = new THREE.InstancedMesh(blob(3), new THREE.MeshLambertMaterial({ color: '#ffffff' }), n * 3);
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.3, 1, 7), new THREE.MeshLambertMaterial({ color: '#5d4b3d' }), n);
    for (let i = 0; i < n; i++) {
      const z = -126 + i * 5.5 + (r() - 0.5) * 3, x = WX - 0.8 + (r() - 0.5) * 1.6, h = 6 + r() * 6;
      d.position.set(x, h * 0.3, z); d.scale.set(1, h * 0.6, 1); d.rotation.set(0, 0, 0); d.updateMatrix(); stems.setMatrixAt(i, d.matrix);
      for (let k = 0; k < 3; k++) {
        const w = h * (0.26 + r() * 0.12);
        d.position.set(x + (r() - 0.5) * w, h * (0.6 + k * 0.14), z + (r() - 0.5) * w * 1.4);
        d.scale.set(w, w * (0.8 + r() * 0.3), w); d.rotation.set(r(), r() * 6, r()); d.updateMatrix(); leaves.setMatrixAt(i * 3 + k, d.matrix);
        leaves.setColorAt(i * 3 + k, c.setHSL(0.24 + r() * 0.08, 0.36 + r() * 0.14, 0.17 + r() * 0.09));
      }
    }
    leaves.castShadow = stems.castShadow = false; scene.add(leaves, stems);
  }

  const r = rng(31), n = 90, d = new THREE.Object3D(), c = new THREE.Color();
  const crowns = new THREE.InstancedMesh(blob(2), new THREE.MeshLambertMaterial({ color: '#ffffff' }), n);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.32, 1, 6), new THREE.MeshLambertMaterial({ color: '#6a5646' }), n);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.05, rad = 100 + r() * 70;
    const x = Math.cos(a) * rad * 1.05, z = 27 + Math.sin(a) * rad, h = 7 + r() * 8;
    d.position.set(x, h * 0.3, z); d.scale.set(1, h * 0.6, 1); d.rotation.set(0, 0, 0); d.updateMatrix(); trunks.setMatrixAt(i, d.matrix);
    d.position.set(x, h * 0.72, z); d.scale.set(h * 0.42, h * 0.5, h * 0.42); d.rotation.y = r() * 6; d.updateMatrix(); crowns.setMatrixAt(i, d.matrix);
    crowns.setColorAt(i, c.setHSL(0.26 + r() * 0.07, 0.34 + r() * 0.15, 0.2 + r() * 0.08));
  }
  scene.add(crowns, trunks);

  // five-bar field gate, standing open
  const gate = new THREE.Group(); gate.position.set(TX - 2.3, 0, 107); gate.rotation.y = 1.25; scene.add(gate);
  const gw = 4.6;
  for (let i = 0; i < 5; i++) box(gw, 0.09, 0.045, M.wood, gw / 2, 0.3 + i * 0.25, 0, { parent: gate });
  for (const x of [0.05, gw / 2, gw - 0.05]) box(0.09, 1.25, 0.06, M.wood, x, 0.72, 0, { parent: gate });
  const brace = box(Math.hypot(gw / 2, 1) , 0.08, 0.04, M.wood, gw / 4, 0.8, 0.03, { parent: gate }); brace.rotation.z = -Math.atan2(1, gw / 2);
  const brace2 = box(Math.hypot(gw / 2, 1), 0.08, 0.04, M.wood, gw * 0.75, 0.8, 0.03, { parent: gate }); brace2.rotation.z = Math.atan2(1, gw / 2);
  for (const x of [TX - 2.5, TX + 2.5]) box(0.22, 1.6, 0.22, M.wood, x, 0.8, 107, { parent: scene });

  // sign by the track
  const post = new THREE.Group(); post.position.set(TX + 3.6, 0, 34); post.rotation.y = 0.3; scene.add(post);
  for (const x of [-1.25, 1.25]) box(0.1, 2.0, 0.1, M.wood, x, 1.0, 0, { parent: post });
  box(2.7, 0.95, 0.06, new THREE.MeshStandardMaterial({ color: '#fbf5ee', roughness: 0.8 }), 0, 1.5, 0, { parent: post });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6 / LOGO_ASPECT), M.logo);
    p.position.set(0, 1.5, s * 0.035); if (s < 0) p.rotation.y = Math.PI; post.add(p);
  }
}

// ---------------------------------------------------------------------------
// Sky and light
// ---------------------------------------------------------------------------
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#7fa6cf') }, mid: { value: new THREE.Color('#c3d6e8') }, low: { value: HAZE }, sunDir: { value: new THREE.Vector3(38, 44, 34).normalize() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir; varying vec3 vDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main(){ float h = max(vDir.y, 0.0);
        vec3 c = mix(low, mid, smoothstep(0.0, 0.22, h)); c = mix(c, top, smoothstep(0.15, 0.85, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        vec2 cp = vDir.xz / (vDir.y + 0.22) * 1.3;
        float cl = smoothstep(0.42, 0.78, fbm(cp + vec2(3.0, 1.0))) * smoothstep(0.02, 0.2, vDir.y);
        c = mix(c, vec3(0.97, 0.96, 0.95) - 0.1 * fbm(cp * 2.3), cl * 0.85);
        c += vec3(1.0, 0.9, 0.75) * (pow(s, 600.0) * 1.5 + pow(s, 12.0) * 0.18);
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  scene.add(sky);
}
scene.add(new THREE.HemisphereLight('#e9eef8', '#b9a48c', 1.75));
const sun = new THREE.DirectionalLight('#fff0d4', 2.6);
sun.position.set(38, 44, 34); sun.target.position.set(2, 0, 2); scene.add(sun, sun.target);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 5, far: 140 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;

// ---------------------------------------------------------------------------
// Walking
// ---------------------------------------------------------------------------
const solids = [];           // rectangles on the ground you cannot walk through
const solid = (x0, x1, z0, z1) => solids.push({ x0, x1, z0, z1 });
solid(-HX - 0.12, -HX + 0.12, -HZ, HZ);                    // west wall
solid(-HX, GX, -HZ - 0.12, -HZ + 0.12);                    // back wall
solid(-HX, -1, HZ - 0.12, HZ + 0.12); solid(1, GX, HZ - 0.12, HZ + 0.12);   // entrance wall, door gap
solid(GX - 0.1, GX + 0.1, -HZ, colZ[2] + 0.2); solid(GX - 0.1, GX + 0.1, colZ[3] - 0.2, HZ);  // garden room glass
for (const z of colZ) solid(HX - 0.13, HX + 0.13, z - 0.13, z + 0.13);
for (const sx of [-1, 1]) solid(sx * 3.3 - 0.75, sx * 3.3 + 0.75, HZ + 0.45, HZ + 1.05);
solids.push(...furnish);

const me = { x: TX, z: 58, yaw: 0, pitch: 0 };
const BODY = 0.32;
function blocked(x, z) {
  if (x < TX - 2.2 || x > 62 || z < -120 || z > 120) return true;
  if ((z < -50 || z > 105) && x > TX + 2.2) return true;
  for (const s of solids) if (x > s.x0 - BODY && x < s.x1 + BODY && z > s.z0 - BODY && z < s.z1 + BODY) return true;
  return false;
}
function faceTo(tx, tz, ty = 2.6) {
  const dx = tx - me.x, dz = tz - me.z;
  me.yaw = Math.atan2(-dx, -dz); me.pitch = Math.atan2(ty - EYE, Math.hypot(dx, dz)) * 0.8;
}
const VIEWS = {
  approach: () => { me.x = TX + 0.4; me.z = 52; faceTo(0.5, HZ, 3.2); },
  entrance: () => { me.x = -0.6; me.z = HZ + 8.5; faceTo(0, HZ, 3.6); },
  hall: () => { me.x = -0.9; me.z = HZ - 2.2; faceTo(0.4, STAFF_Z, 2.2); },
  bar: () => { me.x = -0.4; me.z = 0.6; faceTo(-0.6, STAFF_Z, 2.2); },
  play: () => { me.x = 7.6; me.z = -2.2; faceTo(6.9, -9.5, 1.0); },
  playout: () => { me.x = GX + 1.2; me.z = -1.2; faceTo(PLAY.x0 + 4, -7, 1.0); },
  garden: () => { me.x = HX + 1.4; me.z = HZ - 2.2; faceTo(GX - 1, -4, 1.6); },
  field: () => { me.x = GX + 15; me.z = 16; faceTo(2, 0, 3.2); },
};
VIEWS.approach();

const keys = new Set();
addEventListener('keydown', e => { keys.add(e.code); if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const stickEl = document.getElementById('stick'), knobEl = document.getElementById('knob');
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 }, look = { id: null, x: 0, y: 0 };
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  if (!pano.on && e.pointerType === 'touch' && e.clientX < innerWidth * 0.42 && stick.id === null) {
    Object.assign(stick, { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 });
    stickEl.style.display = 'block'; stickEl.style.left = e.clientX + 'px'; stickEl.style.top = e.clientY + 'px';
    knobEl.style.transform = '';
  } else if (look.id === null) {
    Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY }); canvas.classList.add('dragging');
  }
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId === stick.id) {
    let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy; const m = Math.hypot(dx, dy), max = 48;
    if (m > max) { dx *= max / m; dy *= max / m; }
    stick.x = dx / max; stick.y = dy / max; knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
  } else if (e.pointerId === look.id) {
    const k = e.pointerType === 'touch' ? 0.0052 : 0.0034;
    const v = pano.on ? pano : me, lim = pano.on ? pano.limit : 1.25;
    v.yaw -= (e.clientX - look.x) * k; v.pitch -= (e.clientY - look.y) * k;
    v.pitch = Math.max(-lim, Math.min(lim, v.pitch)); look.x = e.clientX; look.y = e.clientY;
  }
});
const release = e => {
  if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; stickEl.style.display = 'none'; }
  if (e.pointerId === look.id) { look.id = null; canvas.classList.remove('dragging'); }
};
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', e => e.preventDefault());

const hint = document.getElementById('hint');
function where() {
  const inZ = me.z > -HZ && me.z < HZ;
  if (inZ && me.x > -HX && me.x < HX) return 'Main hall';
  if (inZ && me.x >= HX && me.x < GX) return 'Garden room';
  if (me.z >= HZ && me.z < PAD.z1 && me.x > PAD.x0 && me.x < PAD.x1) return 'Forecourt';
  return nearTrack(me.x, me.z, 2) ? 'The track' : 'Lavender field';
}
let lastPlace = '', hintTimer = 0;
function showPlace(force) {
  const p = where(); if (p === lastPlace && !force) return; lastPlace = p;
  hint.textContent = p; hint.classList.add('show');
  clearTimeout(hintTimer); hintTimer = setTimeout(() => hint.classList.remove('show'), 2600);
}

const photos = document.getElementById('photos');
document.getElementById('open-photos').addEventListener('click', () => { photos.hidden = false; photos.scrollTop = 0; });
document.getElementById('close-photos').addEventListener('click', () => { photos.hidden = true; });
const help = document.getElementById('help');
document.getElementById('open-help').addEventListener('click', () => { photos.hidden = true; help.hidden = false; help.scrollTop = 0; });
document.getElementById('close-help').addEventListener('click', () => { help.hidden = true; });
help.addEventListener('click', e => { if (e.target === help) help.hidden = true; });
addEventListener('keydown', e => { if (e.code === 'Escape') { photos.hidden = true; help.hidden = true; } });
document.querySelectorAll('#views button[data-view]').forEach(b => b.addEventListener('click', () => { if (pano.on) setPano(false); VIEWS[b.dataset.view](); showPlace(true); b.blur(); }));
const intro = document.getElementById('intro');
document.getElementById('start').addEventListener('click', () => { intro.classList.add('gone'); showPlace(true); });

function step(dt) {
  let f = 0, s = 0, turn = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
  if (keys.has('KeyD')) s += 1;
  if (keys.has('KeyA')) s -= 1;
  if (keys.has('ArrowLeft')) turn += 1;
  if (keys.has('ArrowRight')) turn -= 1;
  f -= stick.y; s += stick.x;
  me.yaw += turn * 1.7 * dt;
  const m = Math.hypot(f, s);
  if (m > 0.02) {
    const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6.5 : 3.4) * Math.min(1, m) * dt / m;
    const sin = Math.sin(me.yaw), cos = Math.cos(me.yaw);
    const dx = (-sin * f + cos * s) * speed, dz = (-cos * f - sin * s) * speed;
    if (!blocked(me.x + dx, me.z)) me.x += dx;
    if (!blocked(me.x, me.z + dz)) me.z += dz;
    showPlace(false);
  }
  camera.position.set(me.x, EYE, me.z);
  camera.rotation.set(me.pitch, me.yaw, 0);
}

let panoReady = false;
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  camera.fov = w < h ? 78 : 68; camera.updateProjectionMatrix();
  if (panoReady) { pano.cam.aspect = w / h; pano.cam.fov = w < h ? 82 : 70; pano.cam.updateProjectionMatrix(); panoLimit(); }
}
addEventListener('resize', resize); resize();

// keep your place if the page reloads with a new version
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ x: me.x, z: me.z, yaw: me.yaw, pitch: me.pitch }));
const restore = d => { if (d && isFinite(d.x) && isFinite(d.z) && !blocked(d.x, d.z)) Object.assign(me, { x: d.x, z: d.z, yaw: d.yaw || 0, pitch: d.pitch || 0 }); };
if (hot && hot.ready) hot.ready(restore); else restore(hot && hot.data);

// ---------------------------------------------------------------------------
// Photoreal 360 look-around points. Each image wraps all the way round; its
// height covers `vfov` degrees, and plain caps close the top and bottom.
// ---------------------------------------------------------------------------
const PANOS = [
  { id: 'gate', name: 'Gate', file: 'pano-gate.jpg', aspect: 4096 / 1756, top: '#8ba4c7', bottom: '#614e3a', yaw: 1.57 },
  { id: 'track', name: 'Track', file: 'pano-track.jpg', aspect: 4096 / 1756, top: '#91a6c6', bottom: '#644f35', yaw: 1.57 },
  { id: 'forecourt', name: 'Forecourt', file: 'pano-forecourt.jpg', aspect: 4096 / 1756, top: '#9eaec8', bottom: '#a68765', yaw: 1.57 },
  { id: 'hall', name: 'Main hall', file: 'pano-hall.jpg', aspect: 4096 / 1756, top: '#6d3d1a', bottom: '#7a6a5a', yaw: 1.57 },
  { id: 'garden', name: 'Garden room', file: 'pano-garden.jpg', aspect: 4096 / 1756, top: '#b4bac3', bottom: '#a09385', yaw: 1.57 },
  { id: 'field', name: 'Lavender field', file: 'pano-field.jpg', aspect: 4096 / 1756, top: '#a2b5ce', bottom: '#413c36', yaw: 2.15 },
];
const pano = { on: false, yaw: 0, pitch: 0, limit: 0.6, scene: new THREE.Scene(), cam: new THREE.PerspectiveCamera(72, 1, 0.1, 200), i: 0 };
pano.cam.rotation.order = 'YXZ';
const panoBall = new THREE.Group(); pano.scene.add(panoBall);
function loadPano(i) {
  const P = PANOS[i]; pano.i = i;
  const v = Math.PI * 2 / P.aspect, t0 = (Math.PI - v) / 2;      // vertical cover, in radians
  while (panoBall.children.length) { const c = panoBall.children.pop(); c.geometry.dispose(); c.material.dispose(); }
  const tex = new THREE.TextureLoader().load(P.file, () => { tex.needsUpdate = true; });
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const band = new THREE.Mesh(new THREE.SphereGeometry(50, 96, 48, 0, Math.PI * 2, t0, v), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, toneMapped: false }));
  band.scale.x = -1;
  const cap = (start, col) => new THREE.Mesh(new THREE.SphereGeometry(50, 48, 8, 0, Math.PI * 2, start, t0 + 0.002), new THREE.MeshBasicMaterial({ color: col, side: THREE.BackSide, toneMapped: false }));
  panoBall.add(band, cap(0, P.top), cap(Math.PI - t0, P.bottom));
  pano.half = v / 2; pano.yaw = P.yaw; pano.pitch = 0; panoLimit();
}
function panoLimit() {
  const halfFov = THREE.MathUtils.degToRad(pano.cam.fov) / 2;
  pano.limit = Math.max(0.05, (pano.half || 1.3) + 0.1 - halfFov);
  pano.pitch = Math.max(-pano.limit, Math.min(pano.limit, pano.pitch));
}
const panoBtn = document.getElementById('open-360'), viewsNav = document.getElementById('views');
const ptList = document.getElementById('pt-list');
PANOS.forEach((P, i) => {
  const b = document.createElement('button'); b.textContent = P.name;
  b.addEventListener('click', () => { goPano(i); b.blur(); }); ptList.appendChild(b);
});
function goPano(i) {
  i = (i + PANOS.length) % PANOS.length; loadPano(i);
  [...ptList.children].forEach((b, k) => { b.classList.toggle('on', k === i); if (k === i) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
  hint.textContent = PANOS[i].name + ': drag to look around'; hint.classList.add('show');
  clearTimeout(hintTimer); hintTimer = setTimeout(() => hint.classList.remove('show'), 3500);
}
document.getElementById('pt-prev').addEventListener('click', () => goPano(pano.i - 1));
document.getElementById('pt-next').addEventListener('click', () => goPano(pano.i + 1));
function setPano(on) {
  pano.on = on; document.body.classList.toggle('in-360', on);
  panoBtn.textContent = on ? 'Back to 3D model' : '360 photo view';
  if (on) goPano(pano.i); else showPlace(true);
}
panoBtn.addEventListener('click', () => { setPano(!pano.on); panoBtn.blur(); });

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Bees above the lavender. They stay in a box that follows the walker, so the field always has some near you.
const bees = (() => {
  const N = matchMedia('(pointer: coarse)').matches ? 50 : 90, SPAN = 34, r = rng(4242);
  const body = new THREE.SphereGeometry(1, 10, 8); body.scale(0.026, 0.024, 0.045);
  const col = [], p = body.attributes.position, c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) / 0.045;
    c.set(t > 0.62 ? '#2a2118' : (Math.floor((t + 1) * 3.2) % 2 ? '#2a2118' : '#f0b429'));
    col.push(c.r, c.g, c.b);
  }
  body.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([
    0.004, 0.02, 0.012, 0.06, 0.034, 0.0, 0.05, 0.03, -0.03, 0.004, 0.02, -0.012,
    -0.004, 0.02, 0.012, -0.06, 0.034, 0.0, -0.05, 0.03, -0.03, -0.004, 0.02, -0.012], 3));
  wing.setIndex([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6]);
  const bodies = new THREE.InstancedMesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), N);
  const wings = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ color: '#f4f7ff', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }), N);
  bodies.frustumCulled = wings.frustumCulled = false; scene.add(bodies, wings);
  const data = [];
  for (let i = 0; i < N; i++) data.push({ x: r() * SPAN, z: r() * SPAN, y: 0.75 + r() * 0.9, a: r() * 6.283, s: 0.5 + r() * 0.9, w: 0.6 + r() * 1.6, k: r() * 6.283 });
  const d = new THREE.Object3D(), wrap = (v, o) => o + ((((v - o) % SPAN) + SPAN * 1.5) % SPAN) - SPAN / 2;
  const overField = (x, z) => x > TX + 2.6 && !(x > PAD.x0 - 0.5 && x < PAD.x1 + 0.5 && z > PAD.z0 - 0.5 && z < PAD.z1 + 0.5)
    && !(x > PLAY.x0 - 0.6 && x < PLAY.x1 + 0.6 && z > PLAY.z0 - 0.6 && z < PLAY.z1 + 0.6) && !nearTrack(x, z, 2.5);
  return t => {
    for (let i = 0; i < N; i++) {
      const b = data[i], u = t * b.s + b.k;
      const hx = b.x + Math.sin(u * 0.9) * b.w * 1.6 + Math.sin(u * 2.3) * 0.35, hz = b.z + Math.cos(u * 0.7) * b.w * 1.6 + Math.cos(u * 1.9) * 0.35;
      const x = wrap(hx, me.x), z = wrap(hz, me.z);
      const vx = Math.cos(u * 0.9) * 0.9 * b.w * 1.6 + Math.cos(u * 2.3) * 0.8, vz = -Math.sin(u * 0.7) * 0.7 * b.w * 1.6 - Math.sin(u * 1.9) * 0.66;
      d.position.set(x, b.y + Math.sin(u * 3.1) * 0.18, z); d.rotation.set(0, Math.atan2(vx, vz), 0);
      d.scale.setScalar(overField(x, z) ? 1 : 0); d.updateMatrix(); bodies.setMatrixAt(i, d.matrix);
      d.scale.y *= 0.4 + Math.abs(Math.sin(t * 60 + b.k)) * 1.6; d.updateMatrix(); wings.setMatrixAt(i, d.matrix);
    }
    bodies.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
  };
})();
bees(0);

// Airplane with a banner. It flies a slow circle round the barn.
{
  const g = new THREE.Group(); scene.add(g);
  const white = new THREE.MeshStandardMaterial({ color: '#f7f5f0', roughness: 0.5 }), lav = new THREE.MeshStandardMaterial({ color: '#8a6fd0', roughness: 0.6 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  const fus = add(new THREE.CylinderGeometry(0.75, 0.32, 7.2, 14), white, 0, 0, -0.4); fus.rotation.x = Math.PI / 2;
  add(new THREE.SphereGeometry(0.75, 14, 10), lav, 0, 0, 3.2).scale.set(1, 1, 1.5);
  add(new THREE.SphereGeometry(0.6, 12, 8), new THREE.MeshStandardMaterial({ color: '#7fb0d8', roughness: 0.15 }), 0, 0.55, 1.7).scale.set(0.95, 0.8, 1.7);
  add(new THREE.BoxGeometry(11.5, 0.16, 1.7), lav, 0, 0.95, 1.5);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), white, s * 2.2, 0.3, 1.5).rotation.z = s * 0.9;
  add(new THREE.BoxGeometry(4.0, 0.12, 1.0), lav, 0, 0.15, -3.6);
  add(new THREE.BoxGeometry(0.12, 1.5, 1.1), lav, 0, 0.8, -3.6);
  const prop = add(new THREE.BoxGeometry(2.6, 0.16, 0.05), new THREE.MeshStandardMaterial({ color: '#2a2630' }), 0, 0, 4.36);
  const L = 26, Hh = 3.6, gap = 9;
  const tex = canvasTex(2048, 284, (ctx, cw, ch) => {
    ctx.fillStyle = '#fbf5ee'; ctx.fillRect(0, 0, cw, ch); ctx.fillStyle = '#8a6fd0'; ctx.fillRect(0, 0, cw, 16); ctx.fillRect(0, ch - 16, cw, 16);
    ctx.fillStyle = '#5a3f9e'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'italic 600 150px "Playfair Display", Georgia, serif'; ctx.fillText('Welcome to the Lavender Cafe', cw / 2, ch / 2 + 8, cw * 0.94);
  });
  const bm = new THREE.MeshBasicMaterial({ map: tex });
  for (const s of [1, -1]) { const b = add(new THREE.PlaneGeometry(L, Hh), bm, s * 0.02, -0.4, -(gap + L / 2)); b.rotation.y = s * Math.PI / 2; }
  const rope = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -4), new THREE.Vector3(0, 1.4, -gap), new THREE.Vector3(0, 0, -4), new THREE.Vector3(0, -2.2, -gap)]);
  g.add(new THREE.LineSegments(rope, new THREE.LineBasicMaterial({ color: '#3a3440' })));
  g.traverse(o => { o.frustumCulled = false; });
  const R = 62, Y = 30;
  animated.push(t => {
    const a = -t * 0.085 + 0.9;
    g.position.set(Math.cos(a) * R, Y + Math.sin(t * 0.4) * 1.2, Math.sin(a) * R + 6);
    g.rotation.set(0, Math.atan2(Math.sin(a), -Math.cos(a)), 0.1, 'YXZ');
    prop.rotation.z = t * 40;
  });
  animated[animated.length - 1](0);
}
let showTime = 0;
panoReady = true; resize();
let last = performance.now();
renderer.setAnimationLoop(now => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!calm) wind.value += dt;
  if (pano.on) {
    if (keys.has('ArrowLeft')) pano.yaw += 1.4 * dt;
    if (keys.has('ArrowRight')) pano.yaw -= 1.4 * dt;
    pano.cam.rotation.set(pano.pitch, pano.yaw, 0);
    renderer.render(pano.scene, pano.cam);
    return;
  }
  step(dt);
  bees(calm ? 0 : wind.value);
  if (!calm) { showTime += dt; for (const f of animated) f(showTime); }
  renderer.render(scene, camera);
});
window.__cafe = { me, VIEWS, renderer, pano, scene, THREE };
