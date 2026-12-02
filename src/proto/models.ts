import {
  Color3, CreateBox, CreateCapsule, CreateCylinder, CreateRibbon, CreateSphere, CreateTorus, DynamicTexture, Mesh,
  Scene, StandardMaterial, Texture, TransformNode, Vector3,
} from './babylon';

// Procedural stand-ins for the concept art until real models exist: a lofted Ambassador taxi and Arjun.
// Each rigid group is merged into one mesh (one draw call per group, several materials).

function mat(scene: Scene, name: string, hex: string, o: Partial<{ spec: number; power: number; emissive: string; tex: Texture }> = {}): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  const s = o.spec ?? 0.05;
  m.specularColor = new Color3(s, s, s);
  m.specularPower = o.power ?? 32;
  if (o.emissive) { m.emissiveColor = Color3.FromHexString(o.emissive); m.disableLighting = true; }
  if (o.tex) m.diffuseTexture = o.tex;
  return m;
}

function canvas(scene: Scene, name: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): DynamicTexture {
  const t = new DynamicTexture(name, { width: w, height: h }, scene, true);
  draw(t.getContext() as unknown as CanvasRenderingContext2D);
  t.update();
  return t;
}

/** Rounded-rectangle cross-section at depth z (x across, y up), same point count for every call. */
function section(z: number, hw: number, yb: number, yt: number, r: number, n = 4): Vector3[] {
  r = Math.max(0.001, Math.min(r, hw - 0.001, (yt - yb) / 2 - 0.001));
  const corners: [number, number, number][] = [[hw - r, yt - r, 0], [-hw + r, yt - r, 0.5], [-hw + r, yb + r, 1], [hw - r, yb + r, 1.5]];
  const pts: Vector3[] = [];
  for (const [cx, cy, a0] of corners) for (let i = 0; i <= n; i++) {
    const a = (a0 + (i / n) * 0.5) * Math.PI;
    pts.push(new Vector3(cx + r * Math.cos(a), cy + r * Math.sin(a), z));
  }
  return pts;
}

function loft(scene: Scene, name: string, sections: [number, number, number, number, number][], m: StandardMaterial): Mesh {
  const ribbon = CreateRibbon(name, { pathArray: sections.map((s) => section(...s)), closePath: true, sideOrientation: Mesh.DOUBLESIDE }, scene);
  ribbon.material = m;
  return ribbon;
}

/** Merge `parts` (already placed in `node`'s space while everything is at the origin) into one mesh under `node`. */
function mergeInto(parts: Mesh[], node: TransformNode | null, name: string): Mesh {
  for (const p of parts) p.computeWorldMatrix(true);
  const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, true)!;
  merged.name = name;
  if (node) { node.computeWorldMatrix(true); merged.setParent(node); }
  return merged;
}

// ─── Ambassador taxi ───────────────────────────────────────────────────────────

/**
 * Body of a Hindustan-Ambassador-style taxi, in the car's local space (y = 0 is the physics box centre,
 * ground is at y = -0.76, +z is forward). Returns one merged mesh; wheels are built separately.
 */
export function buildTaxiBody(scene: Scene): Mesh {
  const paint = mat(scene, 'taxiPaint', '#f0bd22', { spec: 0.55, power: 64 });
  const glass = mat(scene, 'taxiGlass', '#16212b', { spec: 0.9, power: 128 });
  const chrome = mat(scene, 'taxiChrome', '#d4d7da', { spec: 1, power: 96 });
  const dark = mat(scene, 'taxiDark', '#121212');
  const stripe = mat(scene, 'taxiStripe', '#1f4fa0', { spec: 0.4 });
  const lamp = mat(scene, 'taxiLamp', '#000000', { emissive: '#fff0c4' });
  const tail = mat(scene, 'taxiTail', '#000000', { emissive: '#e8261a' });
  const amber = mat(scene, 'taxiAmber', '#000000', { emissive: '#ff9a1f' });
  const signTex = canvas(scene, 'taxiSign', 256, 64, (g) => {
    g.fillStyle = '#fff6d2'; g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#1a1a1a'; g.font = "700 40px 'Hind Siliguri', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('TAXI · ট্যাক্সি', 128, 34);
  });
  const sign = mat(scene, 'taxiSignMat', '#ffffff', { tex: signTex, emissive: '#6b6450' });
  sign.emissiveTexture = signTex;
  const plateTex = canvas(scene, 'taxiPlate', 256, 64, (g) => {
    g.fillStyle = '#f7d43a'; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(3, 3, 250, 58);
    g.fillStyle = '#111'; g.font = "700 38px 'Chakra Petch', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('WB 04 2026', 128, 34);
  });
  const plate = mat(scene, 'taxiPlateMat', '#ffffff', { tex: plateTex, spec: 0.2 });

  const parts: Mesh[] = [];
  const add = <T extends Mesh>(m: T): T => { parts.push(m); return m; };
  const box = (w: number, h: number, d: number, m: StandardMaterial, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const b = add(CreateBox('p', { width: w, height: h, depth: d }, scene));
    b.material = m; b.position.set(x, y, z); b.rotation.set(rx, ry, rz);
    return b;
  };

  // Lower body: high rounded flanks, long bonnet sloping to the nose, rounded boot. [z, halfWidth, bottom, top, radius]
  add(loft(scene, 'lower', [
    [-2.2, 0.02, -0.12, -0.1, 0.01],
    [-2.19, 0.66, -0.3, 0.02, 0.16],
    [-2.1, 0.79, -0.42, 0.14, 0.22],
    [-1.75, 0.83, -0.45, 0.22, 0.24],
    [-1.0, 0.84, -0.45, 0.25, 0.24],
    [0.8, 0.84, -0.45, 0.25, 0.24],
    [1.55, 0.83, -0.45, 0.21, 0.24],
    [1.95, 0.8, -0.42, 0.15, 0.22],
    [2.14, 0.7, -0.32, 0.07, 0.18],
    [2.17, 0.02, -0.14, -0.12, 0.01],
  ], paint));

  // Glasshouse: tall upright cabin with a rounded roof, set back from the nose
  add(loft(scene, 'cabin', [
    [-1.32, 0.02, 0.22, 0.24, 0.01],
    [-1.3, 0.76, 0.2, 0.26, 0.03],
    [-1.12, 0.73, 0.2, 0.66, 0.16],
    [-0.88, 0.71, 0.2, 0.81, 0.22],
    [0.32, 0.71, 0.2, 0.81, 0.22],
    [0.72, 0.73, 0.2, 0.64, 0.16],
    [0.92, 0.76, 0.2, 0.27, 0.03],
    [0.94, 0.02, 0.22, 0.24, 0.01],
  ], glass));
  // Painted roof skin and pillars over the glass
  add(loft(scene, 'roof', [
    [-0.94, 0.02, 0.78, 0.8, 0.01],
    [-0.92, 0.69, 0.76, 0.83, 0.03],
    [0.36, 0.69, 0.76, 0.83, 0.03],
    [0.38, 0.02, 0.78, 0.8, 0.01],
  ], paint));
  for (const sx of [-1, 1]) {
    box(0.06, 0.62, 0.08, paint, sx * 0.71, 0.5, 0.62, -0.62, 0, 0); // A pillar, raked
    box(0.06, 0.58, 0.1, paint, sx * 0.72, 0.5, -0.32); // B pillar
    box(0.06, 0.6, 0.14, paint, sx * 0.72, 0.5, -1.05, 0.55, 0, 0); // C pillar
    box(0.04, 0.05, 2.2, paint, sx * 0.735, 0.24, -0.2); // window sill
  }
  // Bonnet centre ridge and boot lid line
  box(0.07, 0.03, 1.15, paint, 0, 0.255, 1.35, 0.06, 0, 0);
  box(1.3, 0.02, 0.02, dark, 0, 0.23, -1.38);

  // Front: wide chrome grille with horizontal bars, round headlamps in chrome bezels, amber indicators
  box(0.98, 0.26, 0.04, chrome, 0, -0.04, 2.15);
  for (let k = 0; k < 5; k++) box(0.92, 0.025, 0.05, k % 2 ? dark : chrome, 0, -0.14 + k * 0.05, 2.165);
  for (const sx of [-1, 1]) {
    const bezel = add(CreateTorus('bezel', { diameter: 0.24, thickness: 0.045, tessellation: 16 }, scene));
    bezel.material = chrome; bezel.rotation.x = Math.PI / 2; bezel.position.set(sx * 0.6, 0.02, 2.1);
    const lens = add(CreateCylinder('lens', { diameter: 0.22, height: 0.04, tessellation: 16 }, scene));
    lens.material = lamp; lens.rotation.x = Math.PI / 2; lens.position.set(sx * 0.6, 0.02, 2.11);
    box(0.12, 0.06, 0.03, amber, sx * 0.6, -0.17, 2.13);
    // fender mirrors, the Ambassador signature
    const stalk = box(0.015, 0.14, 0.015, chrome, sx * 0.68, 0.3, 1.35);
    stalk.rotation.z = sx * 0.2;
    const mirror = add(CreateSphere('mirror', { diameter: 0.11, segments: 6 }, scene));
    mirror.material = chrome; mirror.scaling.set(1, 0.75, 0.5); mirror.position.set(sx * 0.7, 0.38, 1.35);
    // rear lamps, door handles, blue side stripe
    box(0.16, 0.22, 0.04, tail, sx * 0.62, 0.0, -2.17);
    for (const z of [0.15, -0.75]) box(0.02, 0.025, 0.12, chrome, sx * 0.845, 0.14, z);
    box(0.012, 0.08, 3.5, stripe, sx * 0.843, -0.06, 0);
    box(0.012, 0.015, 3.6, chrome, sx * 0.843, 0.21, -0.05);
    // wheel arches: dark half discs on the flanks so the tyres read as tucked under the body
    for (const z of [1.35, -1.35]) {
      const arch = add(CreateCylinder('arch', { diameter: 0.9, height: 0.02, arc: 0.5, tessellation: 18 }, scene));
      arch.material = dark;
      arch.rotation.set(0, 0, Math.PI / 2);
      arch.rotation.x = Math.PI / 2; // flat face along x, half above the axle
      arch.position.set(sx * 0.846, -0.4, z);
    }
  }
  // Bumpers: chrome bars with overriders
  for (const z of [2.22, -2.22]) {
    const bar = add(CreateCapsule('bumper', { radius: 0.06, height: 1.75, orientation: new Vector3(1, 0, 0), tessellation: 8 }, scene));
    bar.material = chrome; bar.position.set(0, -0.3, z);
    for (const sx of [-1, 1]) box(0.06, 0.16, 0.08, chrome, sx * 0.4, -0.24, z + Math.sign(z) * 0.02);
  }
  box(0.5, 0.12, 0.012, plate, 0, -0.18, 2.252);
  box(0.5, 0.12, 0.012, plate, 0, -0.1, -2.205, 0, Math.PI, 0);
  // Roof sign
  box(0.62, 0.16, 0.2, sign, 0, 0.92, -0.25);
  box(0.66, 0.03, 0.24, dark, 0, 0.835, -0.25);
  // Dark underside so the gap under the body isn't see-through
  box(1.6, 0.04, 4.1, dark, 0, -0.43, 0);

  return mergeInto(parts, null, 'taxiBody');
}

/** One wheel: tyre with sidewall and chrome hubcap, axle along x. */
export function buildTaxiWheel(scene: Scene, radius: number): Mesh {
  const tyre = mat(scene, 'tyreMat', '#141414', { spec: 0.08 });
  const wall = mat(scene, 'tyreWall', '#262626');
  const chrome = mat(scene, 'hubChrome', '#8f9396', { spec: 0.7, power: 64 });
  const parts: Mesh[] = [];
  const t = CreateCylinder('tyre', { diameter: radius * 2, height: 0.2, tessellation: 18 }, scene);
  t.material = tyre; parts.push(t);
  const torus = CreateTorus('wall', { diameter: radius * 1.55, thickness: radius * 0.42, tessellation: 18 }, scene);
  torus.material = wall; torus.scaling.y = 0.45; parts.push(torus);
  for (const s of [-1, 1]) {
    const cap = CreateSphere('cap', { diameter: radius * 0.72, segments: 8, slice: 0.5 }, scene);
    cap.material = chrome; cap.scaling.y = 0.22; cap.position.y = s * 0.09; cap.rotation.x = s > 0 ? 0 : Math.PI; parts.push(cap);
  }
  const merged = mergeInto(parts, null, 'wheel');
  merged.rotation.z = Math.PI / 2;
  return merged;
}

