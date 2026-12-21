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
  speckle(ctx, w, h, '#cfc8c2', 5000, 5, 0.1, 3);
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
const texRoof = canvasTex(8, 64, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#3a3840'); g.addColorStop(0.5, '#5a5862'); g.addColorStop(1, '#3a3840');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}, 1, 4);
// lavender rows: purple bands every ROW metres, varying along U
const ROW = 1.8;
const texField = canvasTex(256, 256, (ctx, w, h) => {
  speckle(ctx, w, h, '#8a8a5c', 3000, 8, 0.25, 3);
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0.0, 'rgba(122,96,190,0.95)'); g.addColorStop(0.26, 'rgba(122,96,190,0.9)');
  g.addColorStop(0.36, 'rgba(110,125,80,0.2)'); g.addColorStop(0.64, 'rgba(110,125,80,0.2)');
  g.addColorStop(0.74, 'rgba(122,96,190,0.9)'); g.addColorStop(1.0, 'rgba(122,96,190,0.95)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const r = rng(17);
  for (let i = 0; i < 1400; i++) {
    const x = (r() < 0.5 ? r() * 0.3 : 0.7 + r() * 0.3) * w;
    ctx.fillStyle = r() > 0.5 ? 'rgba(160,130,225,0.5)' : 'rgba(84,62,150,0.5)';
    ctx.fillRect(x, r() * h, 2, 2);
  }
}, 1 / ROW, 1 / ROW);

// The logo, in pink
const logoCanvas = document.createElement('canvas'); logoCanvas.width = 2048; logoCanvas.height = 640;
const texLogo = new THREE.CanvasTexture(logoCanvas);
texLogo.colorSpace = THREE.SRGBColorSpace; texLogo.anisotropy = 8;
function drawLogo() {
  const ctx = logoCanvas.getContext('2d'), w = 2048, h = 640;
  ctx.clearRect(0, 0, w, h);
  // sprig
  ctx.save(); ctx.translate(300, 560); ctx.rotate(0.2);
  ctx.strokeStyle = PINK_DEEP; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-18, -240, 10, -470); ctx.stroke();
  ctx.fillStyle = PINK;
  for (let i = 0; i < 9; i++) {
    const y = -180 - i * 34, s = 1 - i * 0.07, x = -14 + i * 3;
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(x + side * 20 * s, y); ctx.rotate(side * 0.55);
      ctx.beginPath(); ctx.ellipse(0, 0, 13 * s, 30 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
  }
  ctx.beginPath(); ctx.ellipse(12, -490, 11, 26, 0.05, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // words
  ctx.fillStyle = PINK; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = 'italic 600 330px "Playfair Display", Georgia, serif';
  ctx.fillText('Lavender', 1180, 350);
  ctx.fillStyle = PINK_DEEP;
  ctx.font = '500 112px "Jost", "Avenir Next", sans-serif';
  const word = 'CAFE', gap = 150, x0 = 1180 - gap * (word.length - 1) / 2;
  [...word].forEach((ch, i) => ctx.fillText(ch, x0 + i * gap, 545));
  ctx.fillRect(1180 - 620, 498, 300, 6); ctx.fillRect(1180 + 320, 498, 300, 6);
  texLogo.needsUpdate = true;
}
drawLogo();
if (document.fonts && document.fonts.load) {
  Promise.all([
    document.fonts.load('italic 600 330px "Playfair Display"'),
    document.fonts.load('500 112px "Jost"'),
  ]).then(drawLogo).catch(() => {});
}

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
  logo: new THREE.MeshBasicMaterial({ map: texLogo, transparent: true, toneMapped: false, depthWrite: false }),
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
const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6 * 640 / 2048), M.logo);
sign.position.set(-0.2, H + 0.98, HZ + 0.13); sign.renderOrder = 3; barn.add(sign);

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
function bushGeometry(seed, spikes) {
  const r = rng(seed), parts = [];
  const green = new THREE.Color('#55744a'), leaf = new THREE.Color('#77906a');
  const deep = new THREE.Color('#6a4fb8'), mid = new THREE.Color('#8466d6'), tip = new THREE.Color('#a78be8');
  const dome = new THREE.SphereGeometry(0.36, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(1, 0.62, 1);
  parts.push(paint(dome, (c, y) => c.copy(green).lerp(leaf, Math.min(1, y / 0.22))));
  for (let k = 0; k < spikes; k++) {
    const h = 0.5 + r() * 0.28, tilt = 0.04 + r() * 0.5, phi = r() * Math.PI * 2;
    const cone = new THREE.ConeGeometry(0.042, h, 3, 1, true); cone.translate(0, h / 2, 0);
    const g = paint(cone, (c, y) => { const t = y / h; c.copy(r() > 0.5 ? deep : mid).lerp(tip, t); });
    g.rotateZ(-tilt); g.translate(Math.sin(tilt) * 0.3, 0.06, 0); g.rotateY(phi);
    parts.push(g);
  }
  return merge(parts);
}
const wind = { value: 0 };
const lavenderMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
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
  const step = coarse ? 1.05 : 0.92, spikes = coarse ? 20 : 26;
  const X0 = TX + 2.6, X1 = 63, Z0 = -50, Z1 = 104, r = rng(77), spots = [];
  for (let x = Math.ceil(X0 / ROW) * ROW; x <= X1; x += ROW) {
    for (let z = Z0; z <= Z1; z += step) {
      const px = x + (r() - 0.5) * 0.16, pz = z + (r() - 0.5) * 0.3;
      if (px > PAD.x0 - 0.5 && px < PAD.x1 + 0.5 && pz > PAD.z0 - 0.5 && pz < PAD.z1 + 0.5) continue;
      if (nearTrack(px, pz, 2.5)) continue;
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
  const hedge = new THREE.MeshLambertMaterial({ color: '#44603a' });
  const seg = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(len / 3.2), r = rng(Math.abs(Math.round(x0 * 7 + z0 * 3)) + 1);
    const g = new THREE.IcosahedronGeometry(1, 1), mesh = new THREE.InstancedMesh(g, hedge, n), d = new THREE.Object3D();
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
    const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color: '#ffffff' }), n * 3);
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
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#ffffff' }), n);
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
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5 * 640 / 2048), M.logo);
    p.position.set(0, 1.5, s * 0.035); if (s < 0) p.rotation.y = Math.PI; post.add(p);
  }
}

// ---------------------------------------------------------------------------
// Sky and light
// ---------------------------------------------------------------------------
{
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color('#79a9dc') }, mid: { value: new THREE.Color('#bcd6ee') }, low: { value: HAZE }, sunDir: { value: new THREE.Vector3(38, 44, 34).normalize() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir; varying vec3 vDir;
      void main(){ float h = max(vDir.y, 0.0);
        vec3 c = mix(low, mid, smoothstep(0.0, 0.22, h)); c = mix(c, top, smoothstep(0.15, 0.85, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        c += vec3(1.0, 0.9, 0.75) * (pow(s, 600.0) * 1.5 + pow(s, 12.0) * 0.18);
        gl_FragColor = vec4(c, 1.0); }`,
  }));
  scene.add(sky);
}
scene.add(new THREE.HemisphereLight('#e6efff', '#b9a48c', 1.55));
const sun = new THREE.DirectionalLight('#fff0d4', 3.1);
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
  hall: () => { me.x = -2.2; me.z = HZ - 2; faceTo(1.2, -HZ, 2.6); },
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
addEventListener('keydown', e => { if (e.code === 'Escape') photos.hidden = true; });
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
  { id: 'hall', name: 'Main hall', file: 'pano-hall.jpg', aspect: 4096 / 1756, top: '#714523', bottom: '#807063', yaw: 2.25 },
  { id: 'garden', name: 'Garden room', file: 'pano-garden.jpg', aspect: 4096 / 1756, top: '#835029', bottom: '#89796c', yaw: 1.57 },
  { id: 'field', name: 'Lavender field', file: 'pano-field.jpg', aspect: 4096 / 1756, top: '#889fbf', bottom: '#3b3620', yaw: 1.57 },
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
  renderer.render(scene, camera);
});
window.__cafe = { me, VIEWS, renderer, pano };
