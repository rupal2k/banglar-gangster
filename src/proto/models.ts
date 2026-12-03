import {
  Color3, CreateBox, CreateCapsule, CreateCylinder, CreatePlane, CreateRibbon, CreateSphere, CreateTorus, DynamicTexture, Mesh,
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
function section(z: number, hw: number, yb: number, yt: number, r: number, rb = r, n = 4): Vector3[] {
  // bottom corners first, so the top (shoulder) corners keep their radius when a wheel arch lifts the bottom
  const b = Math.max(0.001, Math.min(rb, hw - 0.001, (yt - yb) / 2 - 0.001));
  const t = Math.max(0.001, Math.min(r, hw - 0.001, yt - yb - b - 0.001));
  const corners: [number, number, number, number][] = [[hw - t, yt - t, 0, t], [-hw + t, yt - t, 0.5, t], [-hw + b, yb + b, 1, b], [hw - b, yb + b, 1.5, b]];
  const pts: Vector3[] = [];
  for (const [cx, cy, a0, rr] of corners) for (let i = 0; i <= n; i++) {
    const a = (a0 + (i / n) * 0.5) * Math.PI;
    pts.push(new Vector3(cx + rr * Math.cos(a), cy + rr * Math.sin(a), z));
  }
  return pts;
}

type Section = [number, number, number, number, number] | [number, number, number, number, number, number];
function loft(scene: Scene, name: string, sections: Section[], m: StandardMaterial): Mesh {
  const ribbon = CreateRibbon(name, { pathArray: sections.map(([z, hw, yb, yt, r, rb]) => section(z, hw, yb, yt, r, rb ?? r)), closePath: true, sideOrientation: Mesh.DOUBLESIDE }, scene);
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
  const doorTex = canvas(scene, 'taxiDoor', 256, 72, (g) => {
    g.fillStyle = '#f0bd22'; g.fillRect(0, 0, 256, 72);
    g.fillStyle = '#1b1b1b'; g.font = "700 40px 'Hind Siliguri', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('নো রিফিউজাল', 128, 38);
  });
  const doorMat = mat(scene, 'taxiDoorMat', '#ffffff', { tex: doorTex, spec: 0.55, power: 64 });

  const parts: Mesh[] = [];
  const add = <T extends Mesh>(m: T): T => { parts.push(m); return m; };
  const box = (w: number, h: number, d: number, m: StandardMaterial, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
    const b = add(CreateBox('p', { width: w, height: h, depth: d }, scene));
    b.material = m; b.position.set(x, y, z); b.rotation.set(rx, ry, rz);
    return b;
  };

  // Lower body: high rounded flanks, long bonnet sloping to the nose, rounded boot. [z, halfWidth, bottom, top, radius]
  const keys: [number, number, number, number, number][] = [
    [-2.2, 0.02, -0.12, -0.1, 0.01],
    [-2.19, 0.66, -0.3, -0.04, 0.14],
    [-2.1, 0.79, -0.42, 0.09, 0.2],
    [-1.95, 0.82, -0.44, 0.16, 0.22],
    [-1.7, 0.83, -0.45, 0.21, 0.24],
    [-1.0, 0.84, -0.45, 0.25, 0.24],
    [0.8, 0.84, -0.45, 0.25, 0.24],
    [1.55, 0.83, -0.45, 0.21, 0.24],
    [1.95, 0.8, -0.42, 0.15, 0.22],
    [2.14, 0.7, -0.32, 0.07, 0.18],
    [2.17, 0.02, -0.14, -0.12, 0.01],
  ];
  // Wheel arches cut into the flanks: round openings over each axle (wheel centre y = -0.43 at rest)
  const ARCH_Y = -0.43;
  const archLift = (z: number) => {
    let y = -Infinity;
    for (const [zc, a] of [[1.35, 0.41], [-1.35, 0.4]]) if (Math.abs(z - zc) < a) y = Math.max(y, ARCH_Y + Math.sqrt(a * a - (z - zc) ** 2));
    return y;
  };
  const zs = new Set(keys.map((k) => k[0]));
  for (const zc of [1.35, -1.35]) for (let i = 0; i <= 16; i++) zs.add(+(zc - 0.46 + (i / 16) * 0.92).toFixed(4));
  const lowerSections: Section[] = [...zs].sort((a, b) => a - b).map((z) => {
    const j = Math.max(0, keys.findIndex((k) => k[0] >= z) - 1);
    const [a, b] = [keys[j], keys[Math.min(j + 1, keys.length - 1)]];
    const f = b[0] === a[0] ? 0 : (z - a[0]) / (b[0] - a[0]);
    const [hw, yb, yt, rr] = [1, 2, 3, 4].map((i) => a[i] + (b[i] - a[i]) * f);
    const lift = archLift(z);
    // tighter shoulder than the tuck-under, so the flank is flat where the stripe, handles and trim sit
    return lift > yb ? [z, hw, lift, yt, Math.min(rr, 0.14), 0.03] : [z, hw, yb, yt, Math.min(rr, 0.14), rr];
  });
  add(loft(scene, 'lower', lowerSections, paint));
  // Dark underside that follows the arches, and a dark wheel-well wall inside each arch so you can't see through
  const under = CreateRibbon('under', {
    pathArray: lowerSections.filter((sc) => Math.abs(sc[0]) < 2.12).map((sc) => [new Vector3(-sc[1] + 0.03, sc[2] - 0.004, sc[0]), new Vector3(sc[1] - 0.03, sc[2] - 0.004, sc[0])]),
    sideOrientation: Mesh.DOUBLESIDE,
  }, scene);
  under.material = dark; add(under);
  for (const zc of [1.35, -1.35]) box(0.03, 0.42, 0.86, dark, 0, -0.2, zc);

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
    bezel.material = chrome; bezel.rotation.x = Math.PI / 2; bezel.position.set(sx * 0.63, 0.04, 2.14);
    const lens = add(CreateCylinder('lens', { diameter: 0.22, height: 0.04, tessellation: 16 }, scene));
    lens.material = lamp; lens.rotation.x = Math.PI / 2; lens.position.set(sx * 0.63, 0.04, 2.145);
    box(0.1, 0.06, 0.03, amber, sx * 0.63, -0.15, 2.15);
    // fender mirrors, the Ambassador signature
    const stalk = box(0.015, 0.14, 0.015, chrome, sx * 0.68, 0.3, 1.35);
    stalk.rotation.z = sx * 0.2;
    const mirror = add(CreateSphere('mirror', { diameter: 0.11, segments: 6 }, scene));
    mirror.material = chrome; mirror.scaling.set(1, 0.75, 0.5); mirror.position.set(sx * 0.7, 0.38, 1.35);
    // rear lamps, door handles, blue side stripe
    // tall upright tail lamps on the rear corners, amber indicator below
    box(0.09, 0.26, 0.05, tail, sx * 0.66, -0.02, -2.15);
    box(0.09, 0.07, 0.05, amber, sx * 0.66, -0.2, -2.14);
    for (const z of [0.15, -0.75]) box(0.02, 0.025, 0.12, chrome, sx * 0.845, 0.0, z);
    // rubber mud flaps behind each wheel
    for (const z of [1.35 - 0.47, -1.35 - 0.46]) box(0.2, 0.26, 0.015, dark, sx * 0.72, -0.56, z);
    // door lettering, as on Kolkata taxis
    const door = add(CreatePlane('doorText', { width: 0.62, height: 0.17 }, scene));
    door.material = doorMat; door.position.set(sx * 0.847, -0.12, -0.3);
    door.lookAt(door.position.subtract(new Vector3(sx, 0, 0)));
    box(0.012, 0.06, 3.5, stripe, sx * 0.843, 0.08, 0); // above the arch tops
    box(0.012, 0.015, 3.6, chrome, sx * 0.84, 0.13, -0.05);
  }
  // Bumpers: chrome bars with overriders
  for (const z of [2.22, -2.22]) {
    const bar = add(CreateCapsule('bumper', { radius: 0.06, height: 1.75, orientation: new Vector3(1, 0, 0), tessellation: 8 }, scene));
    bar.material = chrome; bar.position.set(0, -0.3, z);
    for (const sx of [-1, 1]) box(0.06, 0.16, 0.08, chrome, sx * 0.4, -0.24, z + Math.sign(z) * 0.02);
  }
  // Text as planes facing out (a box's back face shows its texture mirrored)
  const decal = (w: number, h: number, m: StandardMaterial, pos: Vector3, facing: Vector3) => {
    const d = add(CreatePlane('decal', { width: w, height: h }, scene));
    d.material = m; d.position.copyFrom(pos); d.lookAt(pos.subtract(facing));
  };
  decal(0.5, 0.12, plate, new Vector3(0, -0.18, 2.255), new Vector3(0, 0, 1));
  decal(0.5, 0.12, plate, new Vector3(0, -0.12, -2.212), new Vector3(0, 0, -1));
  // Roof sign: dark box with the lettering on both ends
  box(0.62, 0.16, 0.2, dark, 0, 0.92, -0.25);
  decal(0.6, 0.15, sign, new Vector3(0, 0.92, -0.145), new Vector3(0, 0, 1));
  decal(0.6, 0.15, sign, new Vector3(0, 0.92, -0.355), new Vector3(0, 0, -1));
  // Raised front fenders either side of a lower bonnet, ending over the headlamps
  for (const sx of [-1, 1]) {
    const f = add(loft(scene, 'fender', [
      [0.75, 0.01, 0.16, 0.2, 0.005],
      [0.85, 0.17, 0.1, 0.27, 0.08],
      [1.55, 0.17, 0.08, 0.25, 0.08],
      [1.95, 0.17, 0.02, 0.2, 0.08],
      [2.1, 0.15, -0.06, 0.16, 0.07],
      [2.13, 0.01, 0.0, 0.08, 0.005],
    ], paint));
    f.position.x = sx * 0.66;
  }
  box(0.66, 0.03, 0.24, dark, 0, 0.835, -0.25);

  return mergeInto(parts, null, 'taxiBody');
}

/** One wheel: tyre with sidewall and chrome hubcap, axle along x. */
export function buildTaxiWheel(scene: Scene, radius: number): Mesh {
  const tyre = mat(scene, 'tyreMat', '#141414', { spec: 0.08 });
  const wall = mat(scene, 'tyreWall', '#262626');
  const steel = mat(scene, 'rimSteel', '#3c3f42', { spec: 0.35, power: 48 });
  const chrome = mat(scene, 'hubChrome', '#a9adb0', { spec: 0.8, power: 64 });
  const parts: Mesh[] = [];
  const t = CreateCylinder('tyre', { diameter: radius * 2, height: 0.19, tessellation: 20 }, scene);
  t.material = tyre; parts.push(t);
  const torus = CreateTorus('wall', { diameter: radius * 1.6, thickness: radius * 0.36, tessellation: 20 }, scene);
  torus.material = wall; torus.scaling.y = 0.5; parts.push(torus);
  for (const s of [-1, 1]) {
    // pressed-steel rim, slightly dished, with a small chrome centre cap
    const rim = CreateCylinder('rim', { diameter: radius * 1.22, height: 0.02, tessellation: 20 }, scene);
    rim.material = steel; rim.position.y = s * 0.088; parts.push(rim);
    const cap = CreateCylinder('cap', { diameterTop: radius * 0.22, diameterBottom: radius * 0.4, height: 0.035, tessellation: 12 }, scene);
    cap.material = chrome; cap.position.y = s * 0.105; cap.rotation.x = s > 0 ? 0 : Math.PI; parts.push(cap);
  }
  const merged = mergeInto(parts, null, 'wheel');
  merged.rotation.z = Math.PI / 2;
  return merged;
}

