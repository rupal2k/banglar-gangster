import * as THREE from 'three';
import { BoxCollider } from './types';

// Kolkata street dressing: Bangla shop signs, electric poles with sagging wires, festival bunting.

const SHOPS = [
  'মিষ্টি ভাণ্ডার', 'চা-বিস্কুট', 'পান-বিড়ি', 'ফোন রিচার্জ', 'দর্জি', 'ভাতের হোটেল',
  'ওষুধ', 'ফটো স্টুডিও', 'কাপড়ের দোকান', 'রোল-চাউমিন', 'হার্ডওয়্যার', 'সোনার দোকান',
];
const SIGN_COLORS = ['#b8322a', '#1f6f8b', '#d79a00', '#2e7d32', '#7d3b8f', '#c9541a', '#0e5c4a'];
const BN_FONT = '"Hind Siliguri", "Noto Sans Bengali", "Nirmala UI", sans-serif';

/** Row of four shops (sign board over a rolling shutter), tiled along a podium. */
export function makeShopfrontTexture(seed: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 160;
  const g = c.getContext('2d')!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;

  const draw = () => {
    g.fillStyle = '#3a332b';
    g.fillRect(0, 0, 1024, 160);
    for (let i = 0; i < 4; i++) {
      const x = i * 256;
      const k = seed * 4 + i;
      // sign board
      g.fillStyle = SIGN_COLORS[k % SIGN_COLORS.length];
      g.fillRect(x + 6, 6, 244, 50);
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillRect(x + 6, 52, 244, 4);
      g.fillStyle = '#fff8e6';
      g.font = `700 30px ${BN_FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(SHOPS[k % SHOPS.length], x + 128, 32, 230);
      // shutter: open (warm lit interior) or closed corrugated steel
      if ((k * 7) % 3 === 0) {
        g.fillStyle = '#8a8a86';
        g.fillRect(x + 10, 62, 236, 98);
        g.fillStyle = 'rgba(0,0,0,0.22)';
        for (let y = 66; y < 160; y += 6) g.fillRect(x + 10, y, 236, 2);
      } else {
        const lit = g.createLinearGradient(0, 62, 0, 160);
        lit.addColorStop(0, '#f0c070');
        lit.addColorStop(1, '#6b4a2a');
        g.fillStyle = lit;
        g.fillRect(x + 10, 62, 236, 98);
        g.fillStyle = 'rgba(40,24,10,0.55)'; // shelves
        for (let y = 84; y < 160; y += 22) g.fillRect(x + 18, y, 220, 4);
      }
    }
    tex.needsUpdate = true;
  };
  draw();
  // Redraw once the Bangla web font has arrived (the first draw may use a system fallback).
  document.fonts?.load(`700 30px "Hind Siliguri"`).then(draw).catch(() => {});
  return tex;
}

/** Electric poles on both kerbs, sagging wire bundles between them and across roads, bunting over some crossings. */
export function addStreetWires(scene: THREE.Scene, nsRoadXs: number[], ewRoadZs: number[], ground: (x: number, z: number) => number): void {
  const poles: THREE.Vector3[] = [];
  const segs: number[] = [];
  const POLE_H = 8;
  const sag = (a: THREE.Vector3, b: THREE.Vector3, h: number, depth: number) => {
    const N = 8;
    for (let i = 0; i < N; i++) {
      const p = (t: number) => {
        const y = a.y + (b.y - a.y) * t + h - depth * 4 * t * (1 - t);
        return [a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t];
      };
      segs.push(...p(i / N), ...p((i + 1) / N));
    }
  };
  const nearCrossing = (v: number, list: number[]) => list.some((r) => Math.abs(v - r) < 8);
  const kerb = 7.4;
  const bunting: [THREE.Vector3, THREE.Vector3][] = [];

  const run = (roadPos: number, along: 'z' | 'x', cross: number[]) => {
    const pts: THREE.Vector3[][] = [[], []];
    for (let s = -88; s <= 88; s += 16) {
      if (nearCrossing(s, cross)) continue;
      [-1, 1].forEach((side, si) => {
        const x = along === 'z' ? roadPos + side * kerb : s;
        const z = along === 'z' ? s : roadPos + side * kerb;
        const v = new THREE.Vector3(x, ground(x, z), z);
        poles.push(v);
        pts[si].push(v);
      });
    }
    pts.forEach((line) => {
      for (let i = 0; i + 1 < line.length; i++) {
        if (line[i].distanceTo(line[i + 1]) > 20) continue; // gap at a crossing
        sag(line[i], line[i + 1], POLE_H - 0.6, 0.9);
        sag(line[i], line[i + 1], POLE_H - 1.1, 1.3);
        sag(line[i], line[i + 1], POLE_H - 1.5, 0.7);
      }
    });
    // wires and bunting across the road at every other pole pair
    for (let i = 0; i < Math.min(pts[0].length, pts[1].length); i += 2) {
      sag(pts[0][i], pts[1][i], POLE_H - 0.8, 1.1);
      if (i % 4 === 0) bunting.push([pts[0][i], pts[1][i]]);
    }
  };
  nsRoadXs.forEach((x) => run(x, 'z', ewRoadZs));
  ewRoadZs.forEach((z) => run(z, 'x', nsRoadXs));

  const poleMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.11, 0.16, POLE_H, 6),
    new THREE.MeshStandardMaterial({ color: 0x8d8a83, roughness: 0.9 }),
    poles.length
  );
  const m = new THREE.Matrix4();
  poles.forEach((p, i) => poleMesh.setMatrixAt(i, m.makeTranslation(p.x, p.y + POLE_H / 2, p.z)));
  scene.add(poleMesh);

  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
  scene.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x161412 })));

  // Bunting: small paper triangles hanging from a string across the road
  const FLAGS = 18;
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.28, 0, 0, 0.28, 0, 0, 0, -0.5, 0], 3));
  tri.computeVertexNormals();
  const flags = new THREE.InstancedMesh(
    tri,
    new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }),
    bunting.length * FLAGS
  );
  const palette = [0xe63946, 0xffb703, 0x2a9d8f, 0xf4a261, 0x8338ec, 0x06d6a0, 0xff006e].map((h) => new THREE.Color(h));
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  bunting.forEach(([a, b]) => {
    const yaw = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2;
    q.setFromAxisAngle(up, yaw);
    for (let i = 0; i < FLAGS; i++) {
      const t = (i + 0.5) / FLAGS;
      const pos = new THREE.Vector3(
        a.x + (b.x - a.x) * t,
        a.y + (b.y - a.y) * t + POLE_H - 2.0 - 1.4 * 4 * t * (1 - t),
        a.z + (b.z - a.z) * t
      );
      flags.setMatrixAt(n, new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1)));
      flags.setColorAt(n, palette[n % palette.length]);
      n++;
    }
    sag(a, b, POLE_H - 2.0, 1.4); // the string itself
  });
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
  scene.add(flags);
}

/** Blue-and-cream two-coach tram on rails down the middle of an east-west road; returns its per-frame update. */
export function addTram(
  scene: THREE.Scene,
  colliders: BoxCollider[],
  roadZ: number,
  fromX: number,
  toX: number
): (dt: number) => void {
  const RAIL_Y = 0.075;
  const railMat = new THREE.MeshStandardMaterial({ color: 0x5b5b5b, roughness: 0.35, metalness: 0.8 });
  [-0.72, 0.72].forEach((dz) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(toX - fromX + 16, 0.03, 0.1), railMat);
    rail.position.set((fromX + toX) / 2, RAIL_Y, roadZ + dz);
    scene.add(rail);
  });
  // overhead contact wire the trolley pole runs on
  const WIRE_Y = 5.6;
  const wire = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(fromX - 8, WIRE_Y, roadZ), new THREE.Vector3(toX + 8, WIRE_Y, roadZ)]);
  scene.add(new THREE.Line(wire, new THREE.LineBasicMaterial({ color: 0x161412 })));

  const side = (() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = '#efe6cf'; g.fillRect(0, 0, 512, 128);           // cream body
    g.fillStyle = '#2459a6'; g.fillRect(0, 84, 512, 26);           // blue skirt band
    g.fillStyle = '#2459a6'; g.fillRect(0, 10, 512, 6);
    for (let x = 18; x < 500; x += 62) {                           // windows with bars
      g.fillStyle = '#1d2326'; g.fillRect(x, 24, 46, 48);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, 24, 46, 10);
      g.fillStyle = '#9a9a92'; for (let b = x + 8; b < x + 46; b += 9) g.fillRect(b, 24, 2, 48);
    }
    g.fillStyle = '#fff'; g.font = '700 14px "Hind Siliguri", "Nirmala UI", sans-serif';
    g.fillText('কলকাতা ট্রাম', 16, 104);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const bodyMat = new THREE.MeshStandardMaterial({ map: side, roughness: 0.7 });
  const endMat = new THREE.MeshStandardMaterial({ color: 0xefe6cf, roughness: 0.7 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8b8f93, roughness: 0.6 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x23272b, roughness: 0.6 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe08a, emissiveIntensity: 1.6 });

  const COACH = 8.5, GAP = 0.7, W = 2.3, H = 2.7;
  const tram = new THREE.Group();
  [-1, 1].forEach((k) => {
    const coach = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(COACH, H, W), [endMat, endMat, roofMat, darkMat, bodyMat, bodyMat]);
    body.position.y = 0.45 + H / 2;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(COACH - 0.6, 0.25, W - 0.5), roofMat);
    roof.position.y = 0.45 + H + 0.12;
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(COACH - 1, 0.45, W - 0.3), darkMat);
    skirt.position.y = 0.25;
    coach.add(body, roof, skirt);
    coach.position.x = k * (COACH + GAP) / 2;
    tram.add(coach);
  });
  const half = COACH + GAP / 2;
  [-1, 1].forEach((k) => {
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 10), lampMat);
    lamp.rotation.z = Math.PI / 2;
    lamp.position.set(k * (half + 0.02), 1.6, 0);
    tram.add(lamp);
  });
  // trolley pole up to the contact wire
  const poleLen = Math.hypot(WIRE_Y - (0.45 + H + 0.25), 3.2);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, poleLen, 6), darkMat);
  pole.position.set(-1.6, (WIRE_Y + 0.45 + H + 0.25) / 2, 0);
  pole.rotation.z = Math.atan2(3.2, WIRE_Y - (0.45 + H + 0.25));
  tram.add(pole);
  tram.position.set(fromX, RAIL_Y, roadZ);
  scene.add(tram);

  // Moving collider: its bounds are rewritten every frame so the tram shoves people and vehicles aside.
  const box: BoxCollider = { minX: 0, maxX: 0, minY: 0, maxY: 0.45 + H + 0.3, minZ: roadZ - W / 2, maxZ: roadZ + W / 2, tag: 'tram' };
  colliders.push(box);

  const SPEED = 5.5, DWELL = 5;
  let dir = 1, wait = DWELL;
  return (dt: number) => {
    if (wait > 0) {
      wait -= dt;
    } else {
      const target = dir > 0 ? toX : fromX;
      const left = Math.abs(target - tram.position.x);
      const v = SPEED * Math.min(1, 0.25 + left / 12); // slow into each stop
      tram.position.x += dir * Math.min(left, v * dt);
      if (left < 0.02) { dir = -dir; wait = DWELL; }
    }
    box.minX = tram.position.x - half;
    box.maxX = tram.position.x + half;
  };
}
