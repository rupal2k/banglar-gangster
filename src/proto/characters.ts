import {
  Color3, CreateBox, CreateCapsule, CreateCylinder, CreateRibbon, CreateSphere, CreateTorus, DynamicTexture, Mesh,
  Quaternion, Scene, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer,
} from './babylon';

// Procedural people built from one parametric body: the five leads from the concept art
// (Arjun, Joy, Dada, Riya, Bhaskar), Bhaskar's goons and Kolkata pedestrians.
// Each rigid body part is merged into a single mesh, so one person costs about ten draw calls.

export type HairStyle = 'messy' | 'short' | 'slick' | 'bob' | 'grey' | 'bandana' | 'bun';
export type Beard = 'stubble' | 'full' | 'mustache' | 'none';
export type Top = 'plaid' | 'plain' | 'leather' | 'silk' | 'tank';
export type Held = 'none' | 'rod' | 'bat' | 'lathi';

export interface CharSpec {
  id: string;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  beard: Beard;
  top: Top;
  topColor: string;
  topColor2?: string; // check / pattern colour
  under: string; // tee or vest under an open shirt
  open: boolean; // shirt worn open over the tee
  legs: string;
  shoes: string;
  build: number; // width scale
  height: number; // height scale
  female?: boolean;
  glasses?: boolean;
  chain?: boolean;
  hem?: { color: string; color2?: string; length: number }; // kurta, lungi or saree below the waist
  vest?: string; // Nehru vest over the top
  sleeves: 'rolled' | 'long' | 'short';
  hands: 'tape' | 'bare';
  wristband?: string;
  held?: Held;
  cap?: string; // peaked uniform cap colour
}

export const CAST: Record<'arjun' | 'joy' | 'dada' | 'riya' | 'bhaskar', CharSpec> = {
  arjun: { id: 'arjun', skin: '#8a5a3f', hair: '#140f0c', hairStyle: 'messy', beard: 'stubble', top: 'plaid', topColor: '#a5251c', topColor2: '#2a0f0c', under: '#26282c', open: true, legs: '#33405a', shoes: '#2d2620', build: 1, height: 1, sleeves: 'rolled', hands: 'tape' },
  joy: { id: 'joy', skin: '#7e5238', hair: '#18120e', hairStyle: 'short', beard: 'full', top: 'plaid', topColor: '#4b5245', topColor2: '#191c17', under: '#2b2d2a', open: true, legs: '#4a4a30', shoes: '#2a2018', build: 1.2, height: 1.04, sleeves: 'rolled', hands: 'bare', held: 'rod' },
  dada: { id: 'dada', skin: '#8c6046', hair: '#9a948c', hairStyle: 'grey', beard: 'none', top: 'plain', topColor: '#cbbf9f', under: '#cbbf9f', open: false, legs: '#b8ad94', shoes: '#3a2a1e', build: 0.98, height: 0.97, glasses: true, vest: '#5d5a3c', hem: { color: '#cbbf9f', length: 0.42 }, sleeves: 'long', hands: 'bare' },
  riya: { id: 'riya', skin: '#9a6a4c', hair: '#1a120e', hairStyle: 'bob', beard: 'none', top: 'leather', topColor: '#1c1c1e', under: '#2a2a2e', open: true, legs: '#25272c', shoes: '#1e1a17', build: 0.86, height: 0.94, female: true, sleeves: 'long', hands: 'bare', wristband: '#c0201a' },
  bhaskar: { id: 'bhaskar', skin: '#8e5d41', hair: '#0e0b09', hairStyle: 'slick', beard: 'none', top: 'silk', topColor: '#3a2333', topColor2: '#8a6a4a', under: '#3a2333', open: false, legs: '#141416', shoes: '#4a2c1a', build: 1.06, height: 1.02, chain: true, sleeves: 'long', hands: 'bare' },
};

function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

/** A goon for Bhaskar's gang: vests, open shirts, lungis, red bandanas, sticks and bats. */
export function goonSpec(seed: number): CharSpec {
  const r = rand(seed * 977 + 13);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const lungi = r() < 0.3;
  return {
    id: `goon${seed}`,
    skin: pick(['#7a4e35', '#8a5a3f', '#6d452f', '#94634a']),
    hair: '#120d0a',
    hairStyle: pick(['short', 'messy', 'bandana', 'bandana']),
    beard: pick(['stubble', 'full', 'mustache', 'none']),
    top: pick(['tank', 'plain', 'plaid', 'tank']),
    topColor: pick(['#5b5b55', '#7a2a22', '#3a4a5a', '#6b5a3a', '#d8d2c4']),
    topColor2: '#1a1a1a',
    under: pick(['#d8d2c4', '#2a2a2a']),
    open: r() < 0.4,
    legs: pick(['#2e3440', '#4a4434', '#3a3a3a']),
    shoes: '#211a14',
    build: 1 + r() * 0.2,
    height: 0.96 + r() * 0.08,
    hem: lungi ? { color: pick(['#2f5f8a', '#7a3a2a', '#3a6a4a']), color2: '#e8e0cc', length: 0.66 } : undefined,
    sleeves: 'short',
    hands: 'bare',
    held: pick(['none', 'lathi', 'bat', 'rod', 'none']),
  };
}

/** City police in the white summer uniform: white shirt and trousers, white peaked cap, lathi. No insignia. */
export function policeSpec(seed: number): CharSpec {
  const r = rand(seed * 151 + 3);
  return {
    id: `police${seed}`, skin: ['#8a5a3f', '#7a4e35', '#94634a'][Math.floor(r() * 3)], hair: '#120d0a', hairStyle: 'short',
    beard: r() < 0.6 ? 'mustache' : 'none', top: 'plain', topColor: '#ecebe4', topColor2: '#d8d6cc', under: '#ecebe4', open: false,
    legs: '#e4e2da', shoes: '#1a1410', build: 1.02 + r() * 0.12, height: 0.98 + r() * 0.05, sleeves: 'short', hands: 'bare',
    held: 'lathi', cap: '#f2f1ea',
  };
}

/** Everyday Kolkata: office shirts, kurtas, sarees, salwar. */
export function pedestrianSpec(seed: number): CharSpec {
  const r = rand(seed * 389 + 7);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const female = r() < 0.45;
  const bright = ['#b8323a', '#d08a1e', '#2f7a5a', '#3a5aa8', '#8a3a8a', '#d8c078', '#c25a2a'];
  return {
    id: `ped${seed}`,
    skin: pick(['#8a5a3f', '#9a6a4c', '#7a4e35', '#a07052']),
    hair: r() < 0.15 ? '#8a8680' : '#120d0a',
    hairStyle: female ? 'bun' : pick(['short', 'short', 'grey', 'messy']),
    beard: female ? 'none' : pick(['none', 'mustache', 'stubble', 'none']),
    top: 'plain',
    topColor: female ? pick(bright) : pick(['#e6e2d8', '#a8bcd0', '#d8c8a8', '#7a8a6a', '#f0ece4']),
    under: '#e6e2d8',
    open: false,
    legs: female ? pick(bright) : pick(['#3a3a3a', '#5a5040', '#2e3440', '#e6e2d8']),
    shoes: '#2a2018',
    build: female ? 0.86 : 0.95 + r() * 0.12,
    height: female ? 0.92 : 0.96 + r() * 0.06,
    female,
    hem: female ? { color: pick(bright), color2: pick(['#e8c860', '#f0e8d8']), length: 0.82 } : r() < 0.25 ? { color: '#e8e2d4', length: 0.4 } : undefined,
    sleeves: female ? 'short' : pick(['long', 'short', 'rolled']),
    hands: 'bare',
  };
}

// ─── materials and textures (cached per scene) ────────────────────────────────

const matCache = new Map<string, StandardMaterial>();
function mat(scene: Scene, hex: string, spec = 0.06, power = 24): StandardMaterial {
  const key = `${hex}|${spec}|${power}`;
  let m = matCache.get(key);
  if (!m) {
    m = new StandardMaterial(`m${key}`, scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.specularColor = new Color3(spec, spec, spec);
    m.specularPower = power;
    matCache.set(key, m);
  }
  return m;
}

function patternMat(scene: Scene, kind: 'plaid' | 'silk' | 'saree', a: string, b: string): StandardMaterial {
  const key = `${kind}|${a}|${b}`;
  let m = matCache.get(key);
  if (m) return m;
  const t = new DynamicTexture(`tex${key}`, { width: 256, height: 256 }, scene, true);
  const g = t.getContext() as unknown as CanvasRenderingContext2D;
  g.fillStyle = a;
  g.fillRect(0, 0, 256, 256);
  if (kind === 'plaid') {
    g.globalAlpha = 0.6; g.fillStyle = b;
    for (let i = 0; i < 256; i += 40) { g.fillRect(i, 0, 14, 256); g.fillRect(0, i, 256, 14); }
    g.globalAlpha = 0.35;
    for (let i = 20; i < 256; i += 40) { g.fillRect(i, 0, 5, 256); g.fillRect(0, i, 256, 5); }
    g.globalAlpha = 0.28; g.fillStyle = '#f5dcc0';
    for (let i = 30; i < 256; i += 40) { g.fillRect(i, 0, 2, 256); g.fillRect(0, i, 256, 2); }
  } else if (kind === 'silk') {
    // paisley-ish teardrops for Bhaskar's shirt
    g.fillStyle = b; g.globalAlpha = 0.55;
    for (let y = 0; y < 256; y += 42) for (let x = (y / 42) % 2 ? 21 : 0; x < 256; x += 42) {
      g.beginPath(); g.ellipse(x + 10, y + 12, 7, 12, 0.6, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + 4, y + 2, 4, 0, Math.PI * 2); g.fill();
    }
  } else {
    // saree / lungi: border bands
    g.fillStyle = b;
    g.fillRect(0, 200, 256, 26); g.fillRect(0, 236, 256, 8);
    g.globalAlpha = 0.25;
    for (let i = 0; i < 256; i += 32) g.fillRect(i, 0, 3, 200);
  }
  t.update();
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  if (kind === 'plaid') { t.uScale = 3; t.vScale = 2; }
  m = new StandardMaterial(`m${key}`, scene);
  m.diffuseTexture = t;
  m.specularColor = kind === 'silk' ? new Color3(0.45, 0.4, 0.45) : new Color3(0.05, 0.05, 0.05);
  m.specularPower = kind === 'silk' ? 48 : 24;
  matCache.set(key, m);
  return m;
}

// ─── geometry helpers ─────────────────────────────────────────────────────────

function section(hw: number, hd: number, r: number, n = 3): [number, number][] {
  r = Math.max(0.002, Math.min(r, hw - 0.002, hd - 0.002));
  const corners: [number, number, number][] = [[hw - r, hd - r, 0], [-hw + r, hd - r, 0.5], [-hw + r, -hd + r, 1], [hw - r, -hd + r, 1.5]];
  const pts: [number, number][] = [];
  for (const [cx, cy, a0] of corners) for (let i = 0; i <= n; i++) {
    const a = (a0 + (i / n) * 0.5) * Math.PI;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

/** Vertical loft: rings of [y, halfWidth, halfDepth] around the body axis. */
function ringLoft(scene: Scene, rings: [number, number, number][], o: Vector3, zOff = 0): Mesh {
  const path = rings.map(([y, hw, hd]) => section(hw, hd, Math.min(hw, hd) * 0.85).map(([x, z]) => new Vector3(o.x + x, o.y + y, o.z + z + zOff)));
  return CreateRibbon('loft', { pathArray: path, closePath: true, sideOrientation: Mesh.DOUBLESIDE }, scene);
}

let vcMat: StandardMaterial | null = null;
/**
 * Merge parts into the node's space with few draw calls: plain-coloured parts get their colour baked into
 * vertex colours and share one material; textured parts (plaid, silk, saree) merge per texture.
 */
function mergeInto(parts: Mesh[], node: TransformNode, name: string, scene: Scene): Mesh[] {
  if (!vcMat) {
    vcMat = new StandardMaterial('bodyVC', scene);
    vcMat.diffuseColor = Color3.White();
    vcMat.specularColor = new Color3(0.08, 0.08, 0.08);
    vcMat.specularPower = 24;
  }
  const plain: Mesh[] = [];
  const textured = new Map<StandardMaterial, Mesh[]>();
  for (const p of parts) {
    const m = p.material as StandardMaterial;
    p.computeWorldMatrix(true);
    if (m.diffuseTexture) { if (!textured.has(m)) textured.set(m, []); textured.get(m)!.push(p); continue; }
    const c = m.diffuseColor;
    const n = p.getTotalVertices();
    const cols = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b, 1], i * 4);
    p.setVerticesData(VertexBuffer.ColorKind, cols);
    plain.push(p);
  }
  const out: Mesh[] = [];
  node.computeWorldMatrix(true);
  const finish = (list: Mesh[], material: StandardMaterial) => {
    const merged = Mesh.MergeMeshes(list, true, true)!;
    merged.name = name;
    merged.material = material;
    merged.setParent(node);
    out.push(merged);
  };
  if (plain.length) finish(plain, vcMat);
  for (const [m, list] of textured) finish(list, m);
  return out;
}

/** Weapon parts in hand space (grip at the origin, pointing down -y). */
function heldParts(scene: Scene, kind: Held): Mesh[] {
  const parts: Mesh[] = [];
  const part = (m: Mesh, hex: string, y: number, z = 0) => { m.material = mat(scene, hex); m.position.set(0, y, z); parts.push(m); };
  if (kind === 'rod') {
    part(CreateCylinder('rod', { diameter: 0.035, height: 0.95, tessellation: 6 }, scene), '#5a3a2a', -0.3);
    part(CreateBox('hook', { width: 0.03, height: 0.03, depth: 0.12 }, scene), '#5a3a2a', -0.77, 0.05);
    part(CreateCylinder('wrap', { diameter: 0.05, height: 0.16, tessellation: 6 }, scene), '#7a7060', 0.06);
  } else if (kind === 'bat') {
    part(CreateBox('blade', { width: 0.1, height: 0.55, depth: 0.04 }, scene), '#c8a46a', -0.42);
    part(CreateCylinder('handle', { diameter: 0.035, height: 0.3, tessellation: 6 }, scene), '#3a3a3a', 0);
  } else if (kind === 'lathi') {
    part(CreateCylinder('lathi', { diameter: 0.04, height: 1.5, tessellation: 6 }, scene), '#a07a40', -0.4);
  }
  return parts;
}

// ─── the body ─────────────────────────────────────────────────────────────────

export const HIP_H = 0.9;
export const LEG_LEN = 0.88;

export interface PoseState {
  speed: number;
  grounded: boolean;
  crouch: number; // 0..1
  punch: number; // 0 → 1 over one punch, -1 when not punching
  punchSide: 0 | 1;
  swing: number; // weapon swing 0 → 1, -1 when idle
  block: boolean;
  stagger: number; // >0 after a hit
  down: number; // 0 standing → 1 flat on the ground (knocked out)
  talk: number; // >0 while talking (gestures)
}

export class Body {
  readonly root: TransformNode;
  readonly meshes: Mesh[] = [];
  readonly heightScale: number;
  private hips: TransformNode;
  private head: TransformNode;
  private legs: { hip: TransformNode; knee: TransformNode }[] = [];
  private arms: { shoulder: TransformNode; elbow: TransformNode }[] = [];
  private phase = Math.random() * 6;
  yaw = 0;

  constructor(scene: Scene, readonly spec: CharSpec) {
    this.root = new TransformNode(spec.id, scene);
    this.root.rotationQuaternion = Quaternion.Identity();
    this.heightScale = spec.height;
    this.root.scaling.set(spec.height, spec.height, spec.height);
    const s = spec;
    const W = s.build;
    const skin = mat(scene, s.skin, 0.1, 16);
    const hair = mat(scene, s.hair, s.hairStyle === 'slick' ? 0.6 : 0.05, 64);
    const topM = s.top === 'plaid' ? patternMat(scene, 'plaid', s.topColor, s.topColor2 ?? '#222')
      : s.top === 'silk' ? patternMat(scene, 'silk', s.topColor, s.topColor2 ?? '#888')
      : s.top === 'leather' ? mat(scene, s.topColor, 0.45, 40) : mat(scene, s.topColor);
    const underM = mat(scene, s.under);
    const legsM = mat(scene, s.legs, 0.07);
    const shoeM = mat(scene, s.shoes, 0.25, 32);
    const dark = mat(scene, '#141010');
    const node = (name: string, parent: TransformNode, x: number, y: number, z = 0) => {
      const n = new TransformNode(name, scene); n.parent = parent; n.position.set(x, y, z); return n;
    };
    const group = (name: string, at: TransformNode, build: (add: (m: Mesh, material: StandardMaterial) => Mesh, o: Vector3) => void) => {
      at.computeWorldMatrix(true);
      const o = at.getAbsolutePosition().clone();
      const parts: Mesh[] = [];
      build((m, material) => { m.material = material; parts.push(m); return m; }, o);
      this.meshes.push(...mergeInto(parts, at, name, scene));
    };
    const ball = (d: number) => CreateSphere('s', { diameter: d, segments: 10 }, scene);
    const at = (m: Mesh, o: Vector3, x: number, y: number, z: number) => { m.position.set(o.x + x, o.y + y, o.z + z); return m; };
    const cap = (r: number, h: number, rt?: number, rb?: number) => CreateCapsule('c', { radius: r, height: h, radiusTop: rt, radiusBottom: rb, tessellation: 10, subdivisions: 1, capSubdivisions: 3 }, scene);

    // build at the origin so merged parts land in the right local space; the root is scaled afterwards
    this.root.scaling.set(1, 1, 1);
    this.hips = node('hips', this.root, 0, HIP_H);
    const sh = s.female ? 0.19 : 0.235; // half shoulder width
    group('torso', this.hips, (add, o) => {
      const waist = s.female ? 0.13 : 0.165;
      const hipW = s.female ? 0.18 : 0.17;
      add(ringLoft(scene, [[0.0, hipW * W, 0.11], [0.12, waist * W, 0.1], [0.24, (waist + 0.01) * W, 0.11], [0.42, (sh - 0.02) * W, s.female ? 0.125 : 0.13], [0.6, sh * W, 0.12], [0.68, sh * 0.82 * W, 0.105], [0.705, 0.05, 0.05]], o), topM);
      if (s.open) {
        add(at(CreateBox('under', { width: 0.12 * W, height: 0.44, depth: 0.012 }, scene), o, 0, 0.4, 0.124), underM);
        for (const sd of [-1, 1]) {
          const collar = add(at(CreateBox('collar', { width: 0.09, height: 0.11, depth: 0.03 }, scene), o, sd * 0.1 * W, 0.65, 0.095), topM);
          collar.rotation.set(-0.5, 0, sd * 0.45);
        }
      } else if (s.top !== 'tank') {
        add(at(CreateBox('placket', { width: 0.025, height: 0.5, depth: 0.012 }, scene), o, 0, 0.38, 0.126), mat(scene, s.topColor2 ?? s.topColor));
      }
      if (s.vest) add(ringLoft(scene, [[0.16, 0.18 * W, 0.115], [0.42, (sh - 0.01) * W, 0.14], [0.6, (sh + 0.005) * W, 0.13], [0.66, sh * 0.8 * W, 0.11]], o), mat(scene, s.vest));
      if (s.top === 'leather') for (const sd of [-1, 1]) add(at(CreateBox('lapel', { width: 0.07, height: 0.3, depth: 0.02 }, scene), o, sd * 0.09, 0.52, 0.128), topM).rotation.z = sd * 0.25;
      if (s.chain) { const c = add(at(CreateTorus('chain', { diameter: 0.17, thickness: 0.012, tessellation: 16 }, scene), o, 0, 0.62, 0.05), mat(scene, '#d6a92e', 0.9, 96)); c.rotation.x = 1.2; }
      // waist: seat, belt, and an optional kurta / lungi / saree hem that hangs to the knees or ankles
      const seat = add(at(CreateCapsule('seat', { radius: 0.12, height: 0.36 * W, orientation: new Vector3(1, 0, 0), tessellation: 10 }, scene), o, 0, -0.02, 0), legsM);
      seat.scaling.z = 0.95;
      if (!s.hem) { const b = add(at(CreateTorus('belt', { diameter: 0.33 * W, thickness: 0.035, tessellation: 16 }, scene), o, 0, 0.07, 0), mat(scene, '#3e2a1c', 0.3)); b.scaling.set(1, 1, 0.66 / W); }
      if (s.hem) {
        const L = s.hem.length;
        const hemM = s.hem.color2 ? patternMat(scene, 'saree', s.hem.color, s.hem.color2) : mat(scene, s.hem.color);
        add(ringLoft(scene, [[0.1, 0.175 * W, 0.12], [-0.1, 0.19 * W, 0.135], [-L, 0.22 * W, 0.16]], o), hemM);
        if (s.female && s.hem.color2) { const drape = add(at(CreateBox('drape', { width: 0.12, height: 0.62, depth: 0.02 }, scene), o, 0.04, 0.38, 0.128), hemM); drape.rotation.z = -0.5; }
      }
    });

    this.head = node('head', this.hips, 0, 0.68);
    group('head', this.head, (add, o) => {
      add(at(CreateCylinder('neck', { diameter: s.female ? 0.11 : 0.13 * W, height: 0.14, tessellation: 10 }, scene), o, 0, 0.05, -0.005), skin);
      const skull = add(at(ball(0.22), o, 0, 0.2, 0.01), skin);
      skull.scaling.set(s.female ? 0.9 : 0.95, s.female ? 1.1 : 1.18, 1.05);
      if (s.beard === 'stubble' || s.beard === 'full') {
        const jaw = add(at(CreateSphere('jaw', { diameter: s.beard === 'full' ? 0.23 : 0.214, segments: 12, slice: s.beard === 'full' ? 0.4 : 0.32 }, scene), o, 0, 0.165, s.beard === 'full' ? 0.02 : 0.012), mat(scene, s.beard === 'full' ? s.hair : mixHex(s.hair, s.skin, 0.55)));
        jaw.rotation.x = Math.PI; jaw.scaling.set(0.96, 0.9, 1.02);
      }
      if (s.beard === 'mustache') add(at(CreateBox('mustache', { width: 0.07, height: 0.015, depth: 0.02 }, scene), o, 0, 0.155, 0.115), hair);
      // hair styles
      if (s.cap) {
        // peaked cap: crown, dark band and a visor over the brow
        const capM = mat(scene, s.cap);
        add(at(CreateCylinder('crown', { diameterTop: 0.27, diameterBottom: 0.235, height: 0.08, tessellation: 14 }, scene), o, 0, 0.335, -0.005), capM);
        add(at(CreateCylinder('capBand', { diameter: 0.238, height: 0.035, tessellation: 14 }, scene), o, 0, 0.29, -0.005), mat(scene, '#1a1a1a'));
        const visor = add(at(CreateCylinder('visor', { diameter: 0.17, height: 0.012, tessellation: 12, arc: 0.5 }, scene), o, 0, 0.28, 0.07), mat(scene, '#141414', 0.6, 64));
        visor.rotation.set(0.15, Math.PI / 2, 0);
        const back = add(at(ball(0.21), o, 0, 0.2, -0.035), hair);
        back.scaling.set(1.02, 0.9, 0.85);
      } else if (s.hairStyle === 'bandana') {
        const band = add(at(CreateSphere('band', { diameter: 0.236, segments: 12, slice: 0.45 }, scene), o, 0, 0.255, -0.01), mat(scene, '#b0201a'));
        band.scaling.set(1, 0.95, 1.06);
        add(at(CreateBox('knot', { width: 0.06, height: 0.05, depth: 0.04 }, scene), o, 0, 0.27, -0.13), mat(scene, '#b0201a'));
      } else {
        const sliceTop = s.hairStyle === 'grey' ? 0.4 : 0.5;
        const capM = add(at(CreateSphere('hairCap', { diameter: 0.232, segments: 12, slice: sliceTop }, scene), o, 0, 0.245, -0.012), hair);
        capM.scaling.set(1.0, s.hairStyle === 'slick' ? 0.9 : 1.0, 1.06);
        const back = add(at(ball(0.21), o, 0, 0.21, -0.03), hair);
        back.scaling.set(1.02, 1.05, 0.9);
      }
      if (s.hairStyle === 'messy') for (const [x, y, z, d, ry] of [[0.045, 0.355, 0.07, 0.07, 0.3], [-0.045, 0.36, 0.06, 0.07, -0.3], [0.0, 0.37, 0.0, 0.08, 0], [0.06, 0.345, -0.05, 0.07, 0.5], [-0.06, 0.345, -0.05, 0.07, -0.5], [0.0, 0.335, 0.095, 0.06, 0]] as const) {
        const tuft = add(at(ball(d), o, x, y, z), hair);
        tuft.scaling.set(1.1, 0.5, 1.4);
        tuft.rotation.set(-0.35, ry, 0);
      }
      if (s.hairStyle === 'bob') {
        // chin-length bob with a side fringe
        const bob = add(at(CreateSphere('bob', { diameter: 0.26, segments: 12, slice: 0.62 }, scene), o, 0, 0.2, -0.02), hair);
        bob.scaling.set(1.02, 1.05, 1.0);
        const fringe = add(at(CreateBox('fringe', { width: 0.16, height: 0.05, depth: 0.04 }, scene), o, 0.025, 0.31, 0.1), hair);
        fringe.rotation.z = -0.25;
      }
      if (s.hairStyle === 'bun') add(at(ball(0.1), o, 0, 0.27, -0.13), hair);
      // face
      const white = mat(scene, '#e8e2d8');
      for (const sd of [-1, 1]) {
        add(at(ball(0.03), o, sd * 0.042, 0.215, 0.105), white).scaling.z = 0.4;
        add(at(ball(0.017), o, sd * 0.042, 0.215, 0.115), dark).scaling.z = 0.4;
        const brow = add(at(CreateBox('brow', { width: 0.05, height: s.female ? 0.008 : 0.012, depth: 0.015 }, scene), o, sd * 0.045, 0.245, 0.112), hair);
        brow.rotation.z = sd * (s.id === 'bhaskar' || s.id.startsWith('goon') ? 0.18 : -0.12); // villains scowl
        add(at(ball(0.05), o, sd * 0.112, 0.2, 0.0), skin).scaling.set(0.4, 0.9, 0.7);
        if (s.glasses) {
          const rim = add(at(CreateTorus('rim', { diameter: 0.05, thickness: 0.006, tessellation: 12 }, scene), o, sd * 0.043, 0.215, 0.122), mat(scene, '#8a7a5a', 0.6));
          rim.rotation.x = Math.PI / 2;
        }
      }
      if (s.glasses) add(at(CreateBox('bridge', { width: 0.03, height: 0.005, depth: 0.005 }, scene), o, 0, 0.218, 0.124), mat(scene, '#8a7a5a', 0.6));
      const nose = add(at(CreateBox('nose', { width: 0.03, height: 0.06, depth: 0.04 }, scene), o, 0, 0.185, 0.115), skin);
      nose.rotation.x = 0.25;
      add(at(CreateBox('mouth', { width: 0.05, height: 0.008, depth: 0.01 }, scene), o, 0, 0.135, 0.118), mat(scene, s.female ? '#7a3a34' : '#3a2620'));
    });

    for (const side of [-1, 1]) {
      const shoulder = node('shoulder', this.hips, side * (sh + 0.035) * W, 0.62);
      group('upperArm', shoulder, (add, o) => {
        add(at(ball(0.12 * Math.sqrt(W)), o, side * 0.005, -0.01, 0), topM);
        add(at(cap(0.062 * Math.sqrt(W), 0.34, 0.066 * Math.sqrt(W), 0.055 * Math.sqrt(W)), o, side * 0.01, -0.15, 0), s.sleeves === 'short' ? skin : topM);
        if (s.sleeves === 'short') add(at(cap(0.07 * Math.sqrt(W), 0.16), o, side * 0.01, -0.06, 0), topM);
        if (s.vest) add(at(ball(0.13 * Math.sqrt(W)), o, side * 0.0, 0.0, 0), mat(scene, s.vest)).scaling.y = 0.6;
        if (s.sleeves === 'rolled') { const cuff = add(at(CreateTorus('cuff', { diameter: 0.12, thickness: 0.035, tessellation: 12 }, scene), o, side * 0.01, -0.29, 0), topM); cuff.scaling.y = 0.8; }
      });
      const elbow = node('elbow', shoulder, side * 0.01, -0.3);
      group('forearm', elbow, (add, o) => {
        add(at(cap(0.048 * Math.sqrt(W), 0.28, 0.05 * Math.sqrt(W), 0.04 * Math.sqrt(W)), o, 0, -0.13, 0), s.sleeves === 'long' ? topM : skin);
        const fist = add(at(ball(0.095 * Math.sqrt(W)), o, 0, -0.3, 0.01), s.hands === 'tape' ? mat(scene, '#b3aa98') : skin);
        fist.scaling.set(0.85, 1, 1);
        if (s.wristband && side === 1) add(at(CreateTorus('band', { diameter: 0.1, thickness: 0.03, tessellation: 12 }, scene), o, 0, -0.24, 0), mat(scene, s.wristband));
        if (side === 1 && s.held && s.held !== 'none') {
          // carried pointing forward out of the fist
          const grip = new TransformNode('grip', scene);
          grip.position.set(o.x, o.y - 0.3, o.z + 0.02);
          grip.rotation.x = -Math.PI / 2 + 0.3;
          grip.computeWorldMatrix(true);
          for (const h of heldParts(scene, s.held)) { h.parent = grip; add(h, h.material as StandardMaterial); }
        }
      });
      this.arms.push({ shoulder, elbow });

      const hip = node('hip', this.hips, side * 0.1 * W, -0.04);
      group('thigh', hip, (add, o) => {
        add(at(cap(0.085 * Math.sqrt(W), 0.5, 0.092 * Math.sqrt(W), 0.07 * Math.sqrt(W)), o, 0, -0.2, 0), legsM);
        if (s.id === 'joy') add(at(CreateBox('pocket', { width: 0.04, height: 0.12, depth: 0.1 }, scene), o, side * 0.095, -0.24, 0), legsM);
      });
      const knee = node('knee', hip, 0, -0.44);
      group('shin', knee, (add, o) => {
        add(at(cap(0.066 * Math.sqrt(W), 0.44, 0.07 * Math.sqrt(W), 0.056), o, 0, -0.18, 0), s.hem && s.hem.length > 0.6 ? skin : legsM);
        const up = add(at(CreateCapsule('shoe', { radius: 0.06, height: 0.27, orientation: new Vector3(0, 0, 1), tessellation: 10 }, scene), o, 0, -0.385, 0.05), shoeM);
        up.scaling.set(1.05, 0.85, 1);
        add(at(CreateBox('sole', { width: 0.12, height: 0.03, depth: 0.27 }, scene), o, 0, -0.43, 0.05), mat(scene, s.shoes === '#2d2620' ? '#cfc8b8' : '#1a1512'));
      });
      this.legs.push({ hip, knee });
    }
    this.root.scaling.set(spec.height, spec.height, spec.height);
  }

  setEnabled(v: boolean): void {
    this.root.setEnabled(v);
  }

  /** Place the feet at `feet`, face `yaw`, and pose every joint. */
  pose(dt: number, feet: Vector3, st: PoseState): void {
    this.root.position.copyFrom(feet);
    Quaternion.RotationYawPitchRollToRef(this.yaw, 0, 0, this.root.rotationQuaternion!);
    const stride = st.grounded ? Math.min(1, st.speed / 6) : 0.2;
    this.phase += st.speed * dt * 2.2;
    const sn = Math.sin(this.phase);
    const bob = st.grounded ? Math.abs(Math.cos(this.phase)) * stride * 0.07 : 0;

    // squat that keeps the feet planted: thighs forward by `bend`, knees back by twice that
    const drop = st.crouch * 0.4 + (st.block ? 0.08 : 0);
    const bend = Math.acos(Math.max(0, Math.min(1, 1 - drop / LEG_LEN)));
    this.hips.position.y = HIP_H - drop + bob;
    let lean = st.crouch * 0.35 + stride * 0.12 + (st.block ? 0.12 : 0) - Math.min(1, st.stagger * 3) * 0.35;
    if (st.punch >= 0) lean += Math.sin(st.punch * Math.PI) * 0.15;
    this.hips.rotation.x = lean;
    this.hips.rotation.y = st.punch >= 0 ? Math.sin(st.punch * Math.PI) * (st.punchSide ? -0.35 : 0.35) : 0;
    this.hips.rotation.z = 0;
    const swing = stride * (1 - st.crouch * 0.5) * 0.75;
    this.legs.forEach(({ hip, knee }, i) => {
      const ph = i === 0 ? sn : -sn;
      hip.rotation.x = ph * swing - bend - lean;
      knee.rotation.x = bend * 2 + Math.max(0, ph) * stride * 1.1 + (st.grounded ? 0 : 0.6);
    });
    this.arms.forEach(({ shoulder, elbow }, i) => {
      const ph = i === 0 ? -sn : sn;
      shoulder.rotation.set(ph * swing * 0.9 - st.crouch * 0.5, 0, (i === 0 ? 1 : -1) * 0.06);
      elbow.rotation.x = -0.25 - stride * 0.6 - st.crouch * 0.6;
      // fists up in a guard while blocking
      if (st.block) { shoulder.rotation.x = -1.25; shoulder.rotation.z = (i === 0 ? 1 : -1) * -0.35; elbow.rotation.x = -1.9; }
      // punch: the active arm drives straight out, the other stays in guard
      if (st.punch >= 0) {
        const k = Math.sin(st.punch * Math.PI);
        if (i === st.punchSide) { shoulder.rotation.x = -0.4 - 1.25 * k; shoulder.rotation.z = (i === 0 ? 1 : -1) * -0.25 * k; elbow.rotation.x = -1.4 * (1 - k); }
        else { shoulder.rotation.x = -1.0; elbow.rotation.x = -1.8; }
      }
      // weapon swing with the right arm: wind up high, chop down
      if (st.swing >= 0 && i === 1) { const k = st.swing; shoulder.rotation.x = k < 0.35 ? -2.6 * (k / 0.35) : -2.6 + 3.2 * ((k - 0.35) / 0.65); elbow.rotation.x = -0.3; }
      if (st.talk > 0 && i === 1) { shoulder.rotation.x = -0.6 + Math.sin(st.talk * 4) * 0.2; elbow.rotation.x = -1.2; }
    });
    this.head.rotation.x = st.down > 0 ? 0 : -lean * 0.5;
    // knocked out: fall flat on the back
    if (st.down > 0) {
      const d = Math.min(1, st.down);
      this.hips.rotation.x = -1.45 * d;
      this.hips.position.y = HIP_H - (HIP_H - 0.16) * d;
      for (const { hip, knee } of this.legs) { hip.rotation.x = 1.3 * d; knee.rotation.x = 0.2; }
      for (const { shoulder, elbow } of this.arms) { shoulder.rotation.set(-0.3 * d, 0, 0); elbow.rotation.x = -0.4; }
    }
  }
}

function mixHex(a: string, b: string, t: number): string {
  const pa = Color3.FromHexString(a);
  const pb = Color3.FromHexString(b);
  return Color3.Lerp(pa, pb, t).toHexString();
}
