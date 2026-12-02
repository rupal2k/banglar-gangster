import {
  Color3, DynamicTexture, Mesh, MeshBuilder, PhysicsAggregate, PhysicsShapeType, Scene, StandardMaterial,
  Texture, TransformNode, Vector3, Vector4, VertexBuffer,
} from '@babylonjs/core';

// One Kolkata crossing at dusk: two streets, old shophouses with Bangla signs, tangled wires,
// wet road, and the Howrah Bridge standing in the haze at the end of the main street.
// Placeholder geometry only; real models replace these boxes later.

export const STREET_LEN = 180; // main street runs along z
export const ROAD_W = 12;
export const WALK_W = 4;

function rand(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function canvasTex(name: string, w: number, h: number, scene: Scene, draw: (g: CanvasRenderingContext2D) => void): DynamicTexture {
  const t = new DynamicTexture(name, { width: w, height: h }, scene, true);
  draw(t.getContext() as unknown as CanvasRenderingContext2D);
  t.update();
  t.wrapU = Texture.WRAP_ADDRESSMODE;
  t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.anisotropicFilteringLevel = 4;
  return t;
}

/** One facade tile = 5 m wide, 3.6 m tall: two shuttered windows over a balcony rail. */
function facadeTexture(scene: Scene, i: number): DynamicTexture {
  const walls = ['#c9a25a', '#d8c690', '#b8735a', '#8fae96', '#cfc4b0', '#a8673f'];
  const shutters = ['#2f6b4f', '#3c5f7a', '#6b3a2e', '#2f6b4f', '#4d6b3a', '#5a4a3a'];
  const r = rand(77 + i * 13);
  return canvasTex(`facade${i}`, 256, 184, scene, (g) => {
    g.fillStyle = walls[i % walls.length];
    g.fillRect(0, 0, 256, 184);
    // damp stains and soot
    for (let k = 0; k < 9; k++) {
      g.fillStyle = `rgba(40,30,20,${0.05 + r() * 0.1})`;
      const x = r() * 256;
      g.fillRect(x, r() * 60, 6 + r() * 26, 60 + r() * 124);
    }
    for (const wx of [38, 150]) {
      const lit = r() < 0.45;
      g.fillStyle = '#2a2018';
      g.fillRect(wx - 4, 26, 76, 112);
      g.fillStyle = lit ? '#f2c46d' : '#1c1612';
      g.fillRect(wx, 30, 68, 104);
      // louvred shutters, sometimes half open
      const open = r() < 0.5 ? 0.45 : 1;
      g.fillStyle = shutters[i % shutters.length];
      g.fillRect(wx, 30, 34 * open, 104);
      g.fillRect(wx + 68 - 34 * open, 30, 34 * open, 104);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let y = 34; y < 132; y += 7) { g.fillRect(wx, y, 34 * open, 2); g.fillRect(wx + 68 - 34 * open, y, 34 * open, 2); }
      // arch
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(wx - 6, 18, 80, 7);
    }
    // iron balcony rail and slab
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, 150, 256, 8);
    g.strokeStyle = '#1b1714';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
    for (let x = 4; x < 256; x += 10) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x, 150); g.stroke(); }
    // cornice line
    g.fillStyle = 'rgba(255,255,255,0.15)';
    g.fillRect(0, 176, 256, 8);
  });
}

const SIGNS = ['ভাতের হোটেল', 'চায়ের দোকান', 'দর্জি', 'ওষুধ', 'মিষ্টিমুখ', 'ফটো স্টুডিও', 'বই ঘর', 'মাছ ভাজা'];
const SIGN_BG = ['#b3261e', '#1f6b4a', '#6a2a7a', '#1d4f8f', '#c2762a', '#222222', '#7a1f3d', '#0f6b6b'];

/** All shop signs on one 1024x512 atlas (2 columns x 4 rows); each sign plane picks its cell by UV. */
function signAtlas(scene: Scene): DynamicTexture {
  return canvasTex('signs', 1024, 512, scene, (g) => {
    SIGNS.forEach((txt, k) => {
      const x = (k % 2) * 512;
      const y = Math.floor(k / 2) * 128;
      g.fillStyle = SIGN_BG[k];
      g.fillRect(x, y, 512, 128);
      g.strokeStyle = '#f4ead8';
      g.lineWidth = 6;
      g.strokeRect(x + 8, y + 8, 496, 112);
      g.fillStyle = '#fff3d6';
      g.font = "700 68px 'Hind Siliguri', sans-serif";
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(txt, x + 256, y + 70);
    });
  });
}

function shutterTexture(scene: Scene): DynamicTexture {
  return canvasTex('shutter', 128, 128, scene, (g) => {
    g.fillStyle = '#5d6166';
    g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(0, y, 128, 2);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.fillRect(0, y + 3, 128, 2);
    }
    g.fillStyle = 'rgba(120,60,30,0.25)';
    g.fillRect(0, 96, 128, 32);
  });
}

function asphaltTextures(scene: Scene): { diffuse: DynamicTexture; spec: DynamicTexture } {
  const r = rand(5);
  // puddle map shared by both textures so dark wet patches are also the shiny ones
  const puddles: [number, number, number, number, number][] = [];
  for (let k = 0; k < 14; k++) puddles.push([r() * 512, r() * 512, 10 + r() * 34, 5 + r() * 14, r() * Math.PI]);
  const diffuse = canvasTex('asphalt', 512, 512, scene, (g) => {
    g.fillStyle = '#2b2a2a';
    g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 2600; k++) {
      const v = 30 + r() * 40;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(r() * 512, r() * 512, 2, 2);
    }
    g.fillStyle = 'rgba(10,10,12,0.35)';
    for (const [x, y, w, h, a] of puddles) { g.beginPath(); g.ellipse(x, y, w, h, a, 0, Math.PI * 2); g.fill(); }
  });
  const spec = canvasTex('asphaltSpec', 512, 512, scene, (g) => {
    g.fillStyle = '#3a3a3a'; // whole road damp
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#f0f0f0';
    for (const [x, y, w, h, a] of puddles) { g.beginPath(); g.ellipse(x, y, w, h, a, 0, Math.PI * 2); g.fill(); }
  });
  return { diffuse, spec };
}

function mat(scene: Scene, name: string, color: string, opts: Partial<{ spec: number; emissive: string; tex: Texture; noFog: boolean }> = {}): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(color);
  m.specularColor = new Color3(opts.spec ?? 0.05, opts.spec ?? 0.05, opts.spec ?? 0.05);
  if (opts.emissive) m.emissiveColor = Color3.FromHexString(opts.emissive);
  if (opts.tex) m.diffuseTexture = opts.tex;
  if (opts.noFog) m.fogEnabled = false;
  return m;
}

function staticBox(scene: Scene, name: string, w: number, h: number, d: number, pos: Vector3, m: StandardMaterial, physics = true, faceUV?: Vector4[]): Mesh {
  const b = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d, faceUV, wrap: true }, scene);
  b.position.copyFrom(pos);
  b.material = m;
  if (physics) new PhysicsAggregate(b, PhysicsShapeType.BOX, { mass: 0, friction: 0.8 }, scene);
  b.freezeWorldMatrix();
  return b;
}

export interface City {
  /** Meshes that should receive the player's and car's shadows. */
  shadowReceivers: Mesh[];
}

export function buildCity(scene: Scene): City {
  const r = rand(2026);
  const half = STREET_LEN / 2;
  const blockEdge = ROAD_W / 2 + WALK_W; // where building fronts start

  // Ground and wet roads
  const { diffuse, spec } = asphaltTextures(scene);
  const roadMat = mat(scene, 'road', '#ffffff', { spec: 1, tex: diffuse });
  roadMat.specularTexture = spec;
  roadMat.specularPower = 96;
  const ground = staticBox(scene, 'ground', 600, 1, 600, new Vector3(0, -0.5, 0), mat(scene, 'dirt', '#3a3226'));
  // Box faces: 0/1 = -z/+z, 2/3 = ±x, 4 = top, 5 = bottom. Texture repeats every 12 m.
  const roadUV = (w: number, d: number) => Array.from({ length: 6 }, (_, f) => (f === 4 ? new Vector4(0, 0, w / 12, d / 12) : new Vector4(0, 0, 1, 1)));
  const mainRoad = staticBox(scene, 'mainRoad', ROAD_W, 0.04, STREET_LEN + 120, new Vector3(0, 0.02, 0), roadMat, false, roadUV(ROAD_W, STREET_LEN + 120));
  const crossRoad = staticBox(scene, 'crossRoad', STREET_LEN, 0.04, ROAD_W, new Vector3(0, 0.025, 0), roadMat, false, roadUV(STREET_LEN, ROAD_W));

  // Lane dashes, kerbs and pavements (pavements are 0.18 m high, the character controller steps up)
  const dash = mat(scene, 'dash', '#d8c36a', { spec: 0.3 });
  for (let z = -half - 50; z < half + 50; z += 6) if (Math.abs(z) > ROAD_W / 2 + 1) staticBox(scene, 'dash', 0.18, 0.05, 2.6, new Vector3(0, 0.045, z), dash, false);
  for (let x = -half; x < half; x += 6) if (Math.abs(x) > ROAD_W / 2 + 1) staticBox(scene, 'dash', 2.6, 0.05, 0.18, new Vector3(x, 0.05, 0), dash, false);
  const paveMat = mat(scene, 'pave', '#8b8478', { spec: 0.15 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const cx = sx * (ROAD_W / 2 + WALK_W / 2);
    const cz = sz * (ROAD_W / 2 + (half - ROAD_W / 2) / 2);
    staticBox(scene, 'walkZ', WALK_W, 0.18, half - ROAD_W / 2, new Vector3(cx, 0.09, cz), paveMat);
    staticBox(scene, 'walkX', half - blockEdge, 0.18, WALK_W, new Vector3(sx * (blockEdge + (half - blockEdge) / 2), 0.09, sz * (ROAD_W / 2 + WALK_W / 2)), paveMat);
  }

  // Shophouses along both streets
  const facades = Array.from({ length: 6 }, (_, i) => mat(scene, `facade${i}`, '#ffffff', { tex: facadeTexture(scene, i) }));
  const shutterMat = mat(scene, 'shutter', '#ffffff', { tex: shutterTexture(scene), spec: 0.25 });
  const atlas = signAtlas(scene);
  const signMat = mat(scene, 'sign', '#ffffff', { tex: atlas });
  const neonMat = mat(scene, 'neon', '#ffffff', { tex: atlas });
  neonMat.emissiveTexture = atlas;
  neonMat.disableLighting = true;
  const awningMats = ['#7a2a22', '#24536b', '#5b6b2a'].map((c, i) => mat(scene, `awning${i}`, c));

  /** Row of buildings whose fronts face the street; along = 'z' rows face ±x, along = 'x' rows face ±z. */
  const row = (along: 'z' | 'x', side: 1 | -1, from: number, to: number) => {
    let p = from;
    while (p < to - 4) {
      const w = Math.min(to - p, 7 + Math.floor(r() * 7));
      const h = 9 + Math.floor(r() * 4) * 3.6;
      const d = 12;
      const c = p + w / 2;
      const frontOff = blockEdge + d / 2;
      const pos = along === 'z' ? new Vector3(side * frontOff, h / 2, c) : new Vector3(c, h / 2, side * frontOff);
      const fw = along === 'z' ? d : w;
      const fd = along === 'z' ? w : d;
      const uv = (a: number) => new Vector4(0, 0, a / 5, h / 3.6);
      // facade repeats every 5 m across and every 3.6 m (one floor) up
      const faceUV = [uv(fw), uv(fw), uv(fd), uv(fd), new Vector4(0, 0, 0.1, 0.1), new Vector4(0, 0, 0.1, 0.1)];
      staticBox(scene, 'bldg', fw, h, fd, pos, facades[Math.floor(r() * facades.length)], true, faceUV);

      // ground-floor shutter band, sign and awning on the street face
      const outward = along === 'z' ? new Vector3(-side, 0, 0) : new Vector3(0, 0, -side);
      const frontPlane = blockEdge - 0.05;
      const base = along === 'z' ? new Vector3(side * frontPlane, 0, c) : new Vector3(c, 0, side * frontPlane);
      const shut = staticBox(scene, 'shutters', along === 'z' ? 0.12 : w - 0.6, 3.1, along === 'z' ? w - 0.6 : 0.12, base.add(new Vector3(0, 1.55 + 0.18, 0)), shutterMat, false);
      shut.isPickable = false;
      const k = Math.floor(r() * SIGNS.length);
      const neon = r() < 0.4;
      const cell = new Vector4((k % 2) * 0.5, 1 - (Math.floor(k / 2) + 1) * 0.25, (k % 2) * 0.5 + 0.5, 1 - Math.floor(k / 2) * 0.25);
      const sign = MeshBuilder.CreatePlane('sign', { width: Math.min(w - 1, 5.5), height: 1.3, updatable: true }, scene);
      // frontUVs only applies to double-sided planes, so pick the atlas cell by rewriting the UVs
      sign.setVerticesData(VertexBuffer.UVKind, [cell.x, cell.y, cell.z, cell.y, cell.z, cell.w, cell.x, cell.w]);
      sign.material = neon ? neonMat : signMat;
      sign.position = base.add(outward.scale(0.12)).add(new Vector3(0, 4.1, 0));
      sign.lookAt(sign.position.subtract(outward)); // plane front faces -z by default, so look away from the street
      sign.freezeWorldMatrix();
      if (r() < 0.6) {
        const aw = MeshBuilder.CreateBox('awning', { width: along === 'z' ? 1.6 : w - 1, height: 0.08, depth: along === 'z' ? w - 1 : 1.6 }, scene);
        aw.material = awningMats[Math.floor(r() * awningMats.length)];
        aw.position = base.add(outward.scale(0.8)).add(new Vector3(0, 3.3, 0));
        aw.rotation = along === 'z' ? new Vector3(0, 0, side * 0.25) : new Vector3(-side * 0.25, 0, 0);
        aw.freezeWorldMatrix();
      }
      p += w;
    }
  };
  for (const s of [1, -1] as const) {
    row('z', s, blockEdge, half);
    row('z', s, -half, -blockEdge);
    row('x', s, blockEdge + 12, half);
    row('x', s, -half, -blockEdge - 12);
  }

  // Lamp posts with tangled overhead wires
  const poleMat = mat(scene, 'pole', '#2a2622');
  const lampMat = mat(scene, 'lamp', '#000000', { emissive: '#ffcf7a' });
  lampMat.disableLighting = true;
  const tops: Vector3[][] = [[], []];
  for (let z = -half + 6; z < half; z += 16) {
    if (Math.abs(z) < ROAD_W) continue;
    [-1, 1].forEach((sx, si) => {
      const x = sx * (ROAD_W / 2 + 0.6);
      staticBox(scene, 'pole', 0.22, 7.5, 0.22, new Vector3(x, 3.75, z), poleMat);
      staticBox(scene, 'arm', 1.6, 0.1, 0.1, new Vector3(x - sx * 0.8, 7.2, z), poleMat, false);
      const lamp = MeshBuilder.CreateSphere('lamp', { diameter: 0.45, segments: 6 }, scene);
      lamp.material = lampMat;
      lamp.position.set(x - sx * 1.5, 7.0, z);
      lamp.freezeWorldMatrix();
      tops[si].push(new Vector3(x, 7.3, z));
    });
  }
  const wireLines: Vector3[][] = [];
  const sag = (a: Vector3, b: Vector3, drop: number) => Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return Vector3.Lerp(a, b, t).add(new Vector3(0, -Math.sin(t * Math.PI) * drop, 0));
  });
  for (const side of tops) for (let i = 0; i + 1 < side.length; i++) for (let k = 0; k < 3; k++) wireLines.push(sag(side[i].add(new Vector3(0, -k * 0.25, 0)), side[i + 1].add(new Vector3(0, -k * 0.3, 0)), 0.6 + k * 0.4));
  for (let i = 0; i < tops[0].length; i += 2) wireLines.push(sag(tops[0][i], tops[1][i], 1.1));
  const wires = MeshBuilder.CreateLineSystem('wires', { lines: wireLines }, scene);
  wires.color = new Color3(0.06, 0.05, 0.05);
  wires.freezeWorldMatrix();

  // Howrah Bridge silhouette at the end of the main street (cantilever towers + truss deck)
  const steel = mat(scene, 'steel', '#2c3036');
  const bridge = new TransformNode('bridge', scene);
  const bz = half + 130;
  const beam = (a: Vector3, b: Vector3, t = 0.8) => {
    const len = Vector3.Distance(a, b);
    const m = MeshBuilder.CreateBox('truss', { width: t, height: t, depth: len }, scene);
    m.material = steel;
    m.position = Vector3.Center(a, b);
    m.lookAt(b);
    m.parent = bridge;
    m.freezeWorldMatrix();
  };
  for (const tx of [-60, 60]) for (const sz of [-6, 6]) {
    beam(new Vector3(tx - 4, 0, bz + sz), new Vector3(tx - 1, 78, bz + sz), 1.6);
    beam(new Vector3(tx + 4, 0, bz + sz), new Vector3(tx + 1, 78, bz + sz), 1.6);
  }
  for (const sz of [-6, 6]) {
    beam(new Vector3(-140, 12, bz + sz), new Vector3(140, 12, bz + sz), 1.4);
    for (const tx of [-60, 60]) {
      for (const dir of [-1, 1]) {
        const tip = new Vector3(tx + dir * 80, 14, bz + sz);
        beam(new Vector3(tx, 78, bz + sz), tip, 1.1);
        for (let k = 1; k <= 6; k++) {
          const x = tx + dir * k * 13;
          const yTop = 78 - (k / 6.2) * 62;
          beam(new Vector3(x, 12, bz + sz), new Vector3(x, yTop, bz + sz), 0.6);
          beam(new Vector3(x, 12, bz + sz), new Vector3(x - dir * 13, 78 - ((k - 1) / 6.2) * 62, bz + sz), 0.5);
        }
      }
    }
  }
  for (let x = -130; x <= 130; x += 26) beam(new Vector3(x, 78 - Math.min(62, Math.abs(Math.abs(x) - 60) * 0.77), bz - 6), new Vector3(x, 78 - Math.min(62, Math.abs(Math.abs(x) - 60) * 0.77), bz + 6), 0.5);

  return { shadowReceivers: [ground, mainRoad, crossRoad] };
}
