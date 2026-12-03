import {
  Color3, CreateBox, CreateCylinder, CreateLineSystem, CreatePlane, CreateSphere, DynamicTexture, Mesh, PhysicsAggregate, PhysicsShapeType, Scene, StandardMaterial, Texture, Vector3, Vector4, VertexBuffer,
} from './babylon';
import { buildTaxiBody, buildTaxiWheel } from './models';
import { BRIDGE_HALF, BRIDGE_N, BRIDGE_S, CROSS_HALF_LEN, LANE, PLAZA, RIVER_N, RIVER_S, SOUTH_END, WALK_OUT } from './map';

// North Kolkata at dusk, built from code: College Street's book stalls and film posters, Burrabazar's
// packed market, Howrah Bridge over the Hooghly, and Howrah station with its ghat and godowns.
// Static pieces are merged per material in 60 m chunks so the phone draws a few dozen meshes, not thousands.

export const ROAD_W = 12;
export const WALK_W = 4;
export const WATER_Y = -1.6;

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

const BN_FONT = "'Hind Siliguri', sans-serif";
const bnNum = (v: number | string) => String(v).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[+d]);

// ─── textures ──────────────────────────────────────────────────────────────────

/** One facade tile = 5 m wide, 3.6 m tall: two shuttered windows over a balcony rail. */
function facadeTexture(scene: Scene, i: number): DynamicTexture {
  const walls = ['#c9a25a', '#d8c690', '#b8735a', '#8fae96', '#cfc4b0', '#a8673f', '#d9b8a0', '#9a8a70'];
  const shutters = ['#2f6b4f', '#3c5f7a', '#6b3a2e', '#2f6b4f', '#4d6b3a', '#5a4a3a', '#2f6b4f', '#6b5a2e'];
  const r = rand(77 + i * 13);
  return canvasTex(`facade${i}`, 256, 184, scene, (g) => {
    g.fillStyle = walls[i % walls.length];
    g.fillRect(0, 0, 256, 184);
    for (let k = 0; k < 9; k++) {
      g.fillStyle = `rgba(40,30,20,${0.05 + r() * 0.1})`;
      g.fillRect(r() * 256, r() * 60, 6 + r() * 26, 60 + r() * 124);
    }
    for (const wx of [38, 150]) {
      const lit = r() < 0.45;
      g.fillStyle = '#2a2018';
      g.fillRect(wx - 4, 26, 76, 112);
      g.fillStyle = lit ? '#f2c46d' : '#1c1612';
      g.fillRect(wx, 30, 68, 104);
      const open = r() < 0.5 ? 0.45 : 1;
      g.fillStyle = shutters[i % shutters.length];
      g.fillRect(wx, 30, 34 * open, 104);
      g.fillRect(wx + 68 - 34 * open, 30, 34 * open, 104);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let y = 34; y < 132; y += 7) { g.fillRect(wx, y, 34 * open, 2); g.fillRect(wx + 68 - 34 * open, y, 34 * open, 2); }
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(wx - 6, 18, 80, 7);
    }
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(0, 150, 256, 8);
    g.strokeStyle = '#1b1714';
    g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
    for (let x = 4; x < 256; x += 10) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x, 150); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.15)';
    g.fillRect(0, 176, 256, 8);
  });
}

// Shop signs: College Street (0-7) and Burrabazar (8-15), 2 columns x 8 rows on one atlas
const SIGNS = [
  'বই ঘর', 'পুরনো বই', 'ছাপাখানা', 'চায়ের দোকান', 'দর্জি', 'ওষুধ', 'ফটো স্টুডিও', 'মিষ্টিমুখ',
  'কাপড়ের গদি', 'মশলা ভাণ্ডার', 'পাইকারি বাজার', 'শাড়ি ঘর', 'সোনার দোকান', 'ভাতের হোটেল', 'লোহা লক্কড়', 'মাছ ভাজা',
];
const SIGN_BG = ['#7a1f3d', '#5a3a1a', '#222222', '#1f6b4a', '#6a2a7a', '#1d4f8f', '#333333', '#c2762a', '#b3261e', '#8a4a10', '#0f6b6b', '#9a1f5a', '#6b5310', '#b3261e', '#3a3a3a', '#0f6b6b'];
function cellUV(k: number, cols: number, rows: number): Vector4 {
  const c = k % cols;
  const r = Math.floor(k / cols);
  return new Vector4(c / cols, 1 - (r + 1) / rows, (c + 1) / cols, 1 - r / rows);
}

function signAtlas(scene: Scene): DynamicTexture {
  return canvasTex('signs', 1024, 1024, scene, (g) => {
    SIGNS.forEach((txt, k) => {
      const x = (k % 2) * 512;
      const y = Math.floor(k / 2) * 128;
      g.fillStyle = SIGN_BG[k];
      g.fillRect(x, y, 512, 128);
      g.strokeStyle = '#f4ead8';
      g.lineWidth = 6;
      g.strokeRect(x + 8, y + 8, 496, 112);
      g.fillStyle = '#fff3d6';
      g.font = `700 66px ${BN_FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(txt, x + 256, y + 70, 470);
    });
  });
}

// Neon blade signs that stick out over the pavement: glowing tube lettering on a dark box
const NEON = ['হোটেল', 'বিরিয়ানি', 'লজ', 'সিনেমা', 'রেস্তোরাঁ', 'জুয়েলার্স', 'বস্ত্রালয়', 'মিষ্টান্ন ভাণ্ডার', 'কেবিন', 'পান', 'রিচার্জ', 'বার'];
const NEON_COL = ['#ff3b6b', '#3bf0ff', '#ffe03b', '#7dff5a', '#ff8a2b', '#c36bff'];
function neonAtlas(scene: Scene): DynamicTexture {
  return canvasTex('neon', 1024, 768, scene, (g) => {
    NEON.forEach((txt, k) => {
      const x = (k % 2) * 512;
      const y = Math.floor(k / 2) * 128;
      const col = NEON_COL[k % NEON_COL.length];
      g.fillStyle = '#0c0a10';
      g.fillRect(x, y, 512, 128);
      g.shadowColor = col;
      g.shadowBlur = 16;
      g.strokeStyle = col;
      g.lineWidth = 4;
      g.strokeRect(x + 14, y + 14, 484, 100);
      g.font = `700 64px ${BN_FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 7;
      g.strokeText(txt, x + 256, y + 68, 450);
      g.shadowBlur = 4;
      g.fillStyle = '#fff4f6';
      g.fillText(txt, x + 256, y + 68, 450);
      g.shadowBlur = 0;
    });
  });
}

/**
 * Original poster designs honouring Satyajit Ray and Mrinal Sen films: the Bangla title, director and year
 * on a graphic of our own (not the films' actual poster art), aged and torn like posters on a College Street wall.
 */
type Draw = (g: CanvasRenderingContext2D, x: number, y: number, r: () => number) => void;
interface Film { t: string; d: 'ray' | 'sen'; y: number; bg: string; fg: string; motif: Draw }
const FILMS: Film[] = [
  { t: 'পথের পাঁচালী', d: 'ray', y: 1955, bg: '#e8dcc0', fg: '#1d1a16', motif: (g, x, y, r) => {
    g.strokeStyle = '#6d6a50'; g.lineWidth = 2;
    for (let i = 0; i < 70; i++) { const px = x + 10 + r() * 236; g.beginPath(); g.moveTo(px, y + 300); g.quadraticCurveTo(px + 6, y + 250, px + 12 - r() * 24, y + 210 + r() * 30); g.stroke(); }
    g.fillStyle = '#1d1a16'; g.fillRect(x + 20, y + 196, 216, 3);
    g.fillStyle = 'rgba(40,40,40,0.5)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(x + 200 - i * 14, y + 180 - i * 6, 8 + i * 3, 0, 7); g.fill(); }
  } },
  { t: 'অপরাজিত', d: 'ray', y: 1956, bg: '#1e2a33', fg: '#f2e6cf', motif: (g, x, y) => {
    g.fillStyle = '#d9542b'; g.beginPath(); g.arc(x + 128, y + 190, 62, 0, 7); g.fill();
    g.strokeStyle = '#f2e6cf'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(x + 20, y + 262 + i * 10); g.bezierCurveTo(x + 90, y + 256 + i * 10, x + 160, y + 270 + i * 10, x + 236, y + 262 + i * 10); g.stroke(); }
  } },
  { t: 'অপুর সংসার', d: 'ray', y: 1959, bg: '#2b2420', fg: '#f4d9a0', motif: (g, x, y) => {
    g.strokeStyle = '#f4d9a0'; g.lineWidth = 6; g.strokeRect(x + 58, y + 130, 140, 170);
    g.beginPath(); g.moveTo(x + 128, y + 130); g.lineTo(x + 128, y + 300); g.moveTo(x + 58, y + 215); g.lineTo(x + 198, y + 215); g.stroke();
    g.fillStyle = '#ffcc55'; g.beginPath(); g.arc(x + 100, y + 172, 12, 0, 7); g.fill();
  } },
  { t: 'জলসাঘর', d: 'ray', y: 1958, bg: '#0e0c0a', fg: '#e4b04a', motif: (g, x, y) => {
    g.strokeStyle = '#e4b04a'; g.lineWidth = 3;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(x + 128, y + 170 + i * 26, 30 + i * 22, 8 + i * 3, 0, 0, 7); g.stroke(); }
    g.fillStyle = '#e4b04a'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(x + 128 + Math.cos(i) * (40 + (i % 4) * 18), y + 190 + (i % 4) * 26, 3, 0, 7); g.fill(); }
    g.fillRect(x + 126, y + 110, 4, 60);
  } },
  { t: 'চারুলতা', d: 'ray', y: 1964, bg: '#30513f', fg: '#f1ead6', motif: (g, x, y) => {
    g.strokeStyle = '#f1ead6'; g.lineWidth = 7; g.beginPath(); g.arc(x + 100, y + 200, 34, 0, 7); g.stroke(); g.beginPath(); g.arc(x + 160, y + 200, 34, 0, 7); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.moveTo(x + 40, y + 110); g.lineTo(x + 70, y + 290); g.moveTo(x + 216, y + 110); g.lineTo(x + 190, y + 290); g.stroke();
  } },
  { t: 'নায়ক', d: 'ray', y: 1966, bg: '#d8d2c4', fg: '#141414', motif: (g, x, y) => {
    g.fillStyle = '#141414'; g.fillRect(x + 10, y + 120, 236, 180);
    g.fillStyle = '#d8d2c4'; for (let i = 0; i < 9; i++) { g.fillRect(x + 16 + i * 26, y + 126, 14, 10); g.fillRect(x + 16 + i * 26, y + 284, 14, 10); }
    g.fillStyle = '#8a8a80'; for (let i = 0; i < 3; i++) g.fillRect(x + 30 + i * 70, y + 160, 56, 90);
    g.fillStyle = '#e2c46a'; g.beginPath(); g.arc(x + 128, y + 200, 18, 0, 7); g.fill();
  } },
  { t: 'সোনার কেল্লা', d: 'ray', y: 1974, bg: '#f2a12e', fg: '#3a1608', motif: (g, x, y) => {
    g.fillStyle = '#ffd36a'; g.beginPath(); g.arc(x + 190, y + 140, 26, 0, 7); g.fill();
    g.fillStyle = '#7a3a12'; g.fillRect(x + 30, y + 220, 196, 80);
    for (let i = 0; i < 9; i++) g.fillRect(x + 30 + i * 23, y + 206, 12, 16);
    g.fillRect(x + 70, y + 180, 40, 40); g.fillRect(x + 150, y + 170, 46, 50);
  } },
  { t: 'ভুবন সোম', d: 'sen', y: 1969, bg: '#9fd0d6', fg: '#13262a', motif: (g, x, y) => {
    g.fillStyle = '#13262a'; g.fillRect(x + 10, y + 270, 236, 4);
    g.strokeStyle = '#13262a'; g.lineWidth = 4;
    for (const [bx, by, s] of [[80, 160, 1.4], [150, 190, 1], [190, 140, 0.8], [120, 120, 0.6]]) { g.beginPath(); g.moveTo(x + bx - 20 * s, y + by); g.quadraticCurveTo(x + bx - 8 * s, y + by - 12 * s, x + bx, y + by); g.quadraticCurveTo(x + bx + 8 * s, y + by - 12 * s, x + bx + 20 * s, y + by); g.stroke(); }
  } },
  { t: 'ইন্টারভিউ', d: 'sen', y: 1971, bg: '#efe9dc', fg: '#111111', motif: (g, x, y) => {
    g.fillStyle = '#c0261c'; g.fillRect(x + 28, y + 120, 200, 18);
    g.fillStyle = '#111'; g.fillRect(x + 98, y + 150, 60, 120); g.fillRect(x + 78, y + 150, 100, 30);
    g.fillStyle = '#efe9dc'; g.beginPath(); g.moveTo(x + 128, y + 180); g.lineTo(x + 120, y + 200); g.lineTo(x + 128, y + 250); g.lineTo(x + 136, y + 200); g.fill();
  } },
  { t: 'কলকাতা ৭১', d: 'sen', y: 1972, bg: '#141414', fg: '#e8321e', motif: (g, x, y, r) => {
    g.fillStyle = '#e8321e'; for (let i = 0; i < 7; i++) { g.save(); g.translate(x + 30 + r() * 196, y + 120 + r() * 170); g.rotate(-0.5 + r()); g.fillRect(-40, -6, 80 + r() * 60, 12); g.restore(); }
    g.fillStyle = '#efe6d2'; g.font = `700 90px ${BN_FONT}`; g.textAlign = 'center'; g.fillText('৭১', x + 128, y + 250);
  } },
  { t: 'পদাতিক', d: 'sen', y: 1973, bg: '#b8231b', fg: '#f6eedd', motif: (g, x, y) => {
    g.strokeStyle = '#f6eedd'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.arc(x + 128, y + 140, 16, 0, 7); g.stroke();
    g.beginPath(); g.moveTo(x + 128, y + 158); g.lineTo(x + 122, y + 222); g.lineTo(x + 96, y + 284); g.moveTo(x + 122, y + 222); g.lineTo(x + 158, y + 280); g.moveTo(x + 126, y + 180); g.lineTo(x + 96, y + 210); g.moveTo(x + 126, y + 180); g.lineTo(x + 162, y + 200); g.stroke();
    g.lineCap = 'butt';
  } },
  { t: 'আকালের সন্ধানে', d: 'sen', y: 1980, bg: '#c9953e', fg: '#2a1a0a', motif: (g, x, y, r) => {
    g.strokeStyle = '#2a1a0a'; g.lineWidth = 2;
    for (let i = 0; i < 22; i++) { let px = x + 20 + r() * 216; let py = y + 120 + r() * 170; g.beginPath(); g.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (r() - 0.5) * 50; py += (r() - 0.5) * 50; g.lineTo(Math.max(x + 10, Math.min(x + 246, px)), Math.max(y + 110, Math.min(y + 300, py))); } g.stroke(); }
  } },
];

function posterAtlas(scene: Scene): DynamicTexture {
  const r = rand(1955);
  return canvasTex('posters', 1536, 768, scene, (g) => {
    FILMS.forEach((f, k) => {
      const x = (k % 6) * 256;
      const y = Math.floor(k / 6) * 384;
      g.save();
      g.beginPath(); g.rect(x, y, 256, 384); g.clip();
      g.fillStyle = f.bg; g.fillRect(x, y, 256, 384);
      f.motif(g, x, y, r);
      g.fillStyle = f.fg; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `700 ${f.t.length > 9 ? 34 : 44}px ${BN_FONT}`;
      g.fillText(f.t, x + 128, y + 70, 236);
      g.font = `600 19px ${BN_FONT}`;
      g.fillText(`পরিচালনা: ${f.d === 'ray' ? 'সত্যজিৎ রায়' : 'মৃণাল সেন'}`, x + 128, y + 340, 236);
      g.font = `600 16px ${BN_FONT}`;
      g.fillText(`${bnNum(f.y)} · বাংলা ছবি`, x + 128, y + 364);
      g.fillRect(x + 40, y + 88, 176, 2);
      // ageing: stains, fold creases, a torn corner
      for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(90,70,40,${0.06 + r() * 0.1})`; g.beginPath(); g.ellipse(x + r() * 256, y + r() * 384, 20 + r() * 50, 10 + r() * 40, r() * 3, 0, 7); g.fill(); }
      g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y + 192); g.lineTo(x + 256, y + 192); g.moveTo(x + 128, y); g.lineTo(x + 128, y + 384); g.stroke();
      g.fillStyle = '#5a5248';
      const cx = r() < 0.5 ? x : x + 256;
      const cy = r() < 0.5 ? y : y + 384;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + (cx === x ? 50 + r() * 30 : -50 - r() * 30), cy); g.lineTo(cx, cy + (cy === y ? 40 + r() * 40 : -40 - r() * 40)); g.fill();
      g.restore();
    });
  });
}

function specialAtlas(scene: Scene): DynamicTexture {
  // one-off signs: coffee house, Dada's tea, Howrah station, godown, bridge board, Burrabazar gate, College Street, ghat
  const items: [string, string, string][] = [['কফি হাউস', '#f3ead2', '#5a1e14'], ['দাদার চা', '#1f6b4a', '#fff3d6'], ['হাওড়া স্টেশন', '#8a2a1a', '#fff3d6'], ['গুদামঘর · ৭', '#3a3a34', '#f2c14a'], ['হাওড়া ব্রিজ', '#1a2a3a', '#fff3d6'], ['বড়বাজার', '#6b1f1f', '#ffe1a0'], ['কলেজ স্ট্রিট · বইপাড়া', '#2a2a2a', '#f4ead8'], ['ঘাট', '#3a5a5a', '#fff3d6']];
  return canvasTex('specials', 1024, 512, scene, (g) => {
    items.forEach(([t, bg, fg], k) => {
      const x = (k % 2) * 512;
      const y = Math.floor(k / 2) * 128;
      g.fillStyle = bg; g.fillRect(x, y, 512, 128);
      g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(x + 10, y + 10, 492, 108);
      g.fillStyle = fg; g.font = `700 60px ${BN_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(t, x + 256, y + 70, 470);
    });
  });
}

function stripeTexture(scene: Scene, a: string, b: string, name: string): DynamicTexture {
  return canvasTex(name, 128, 32, scene, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, 128, 32);
    g.fillStyle = b;
    for (let x = -32; x < 160; x += 32) { g.beginPath(); g.moveTo(x, 32); g.lineTo(x + 16, 32); g.lineTo(x + 32, 0); g.lineTo(x + 16, 0); g.fill(); }
  });
}

function booksTexture(scene: Scene): DynamicTexture {
  const r = rand(42);
  const cols = ['#7a1f1f', '#1f3f6b', '#d8c690', '#2f5a3a', '#6b4a1a', '#efe6d0', '#3a2a4a', '#b8732a', '#111'];
  return canvasTex('books', 256, 256, scene, (g) => {
    g.fillStyle = '#3a2614'; g.fillRect(0, 0, 256, 256);
    for (let shelf = 0; shelf < 4; shelf++) {
      let x = 0;
      const y = shelf * 64;
      while (x < 256) {
        const w = 5 + r() * 12;
        const h = 40 + r() * 20;
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        g.fillRect(x, y + 60 - h, w - 1, h);
        g.fillStyle = 'rgba(255,240,200,0.4)';
        g.fillRect(x + 1, y + 64 - h, w - 3, 2);
        x += w;
      }
      g.fillStyle = '#20140a'; g.fillRect(0, y + 60, 256, 4);
    }
  });
}

function shutterTexture(scene: Scene): DynamicTexture {
  return canvasTex('shutter', 128, 128, scene, (g) => {
    g.fillStyle = '#5d6166';
    g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, 128, 2);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, y + 3, 128, 2);
    }
    g.fillStyle = 'rgba(120,60,30,0.25)';
    g.fillRect(0, 96, 128, 32);
  });
}

function brickTexture(scene: Scene): DynamicTexture {
  const r = rand(9);
  return canvasTex('brick', 256, 256, scene, (g) => {
    g.fillStyle = '#5a2a20'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) for (let x = (y / 16) % 2 ? -16 : 0; x < 256; x += 32) {
      const v = 120 + r() * 40;
      g.fillStyle = `rgb(${v + 30},${v * 0.42},${v * 0.3})`;
      g.fillRect(x + 1, y + 1, 30, 14);
    }
    for (let x = 12; x < 256; x += 64) {
      g.fillStyle = '#e8c27a';
      g.beginPath(); g.moveTo(x, 200); g.lineTo(x, 120); g.arc(x + 20, 120, 20, Math.PI, 0); g.lineTo(x + 40, 200); g.fill();
      g.fillStyle = 'rgba(40,20,10,0.6)'; g.fillRect(x + 19, 100, 2, 100); g.fillRect(x, 150, 40, 2);
    }
  });
}

function corrugatedTexture(scene: Scene): DynamicTexture {
  return canvasTex('corrugated', 128, 128, scene, (g) => {
    g.fillStyle = '#6b6a60'; g.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 8) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, 0, 3, 128); g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x + 4, 0, 2, 128); }
    g.fillStyle = 'rgba(140,70,30,0.35)'; g.fillRect(0, 90, 128, 38);
  });
}

function stoneTexture(scene: Scene): DynamicTexture {
  const r = rand(31);
  return canvasTex('stone', 256, 256, scene, (g) => {
    g.fillStyle = '#7a7266'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) for (let x = 0; x < 256; x += 32) {
      const v = 100 + r() * 30;
      g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.86})`;
      g.fillRect(x + 1, y + 1, 30, 30);
    }
  });
}

function asphaltTextures(scene: Scene): { diffuse: DynamicTexture; spec: DynamicTexture } {
  const r = rand(5);
  const puddles: [number, number, number, number, number][] = [];
  for (let k = 0; k < 14; k++) puddles.push([r() * 512, r() * 512, 10 + r() * 34, 5 + r() * 14, r() * Math.PI]);
  const diffuse = canvasTex('asphalt', 512, 512, scene, (g) => {
    g.fillStyle = '#2b2a2a';
    g.fillRect(0, 0, 512, 512);
    for (let k = 0; k < 2600; k++) { const v = 30 + r() * 40; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * 512, r() * 512, 2, 2); }
    g.fillStyle = 'rgba(10,10,12,0.35)';
    for (const [x, y, w, h, a] of puddles) { g.beginPath(); g.ellipse(x, y, w, h, a, 0, Math.PI * 2); g.fill(); }
  });
  const spec = canvasTex('asphaltSpec', 512, 512, scene, (g) => {
    g.fillStyle = '#3a3a3a';
    g.fillRect(0, 0, 512, 512);
    g.fillStyle = '#f0f0f0';
    for (const [x, y, w, h, a] of puddles) { g.beginPath(); g.ellipse(x, y, w, h, a, 0, Math.PI * 2); g.fill(); }
  });
  return { diffuse, spec };
}

function mat(scene: Scene, name: string, color: string, opts: Partial<{ spec: number; emissive: string; tex: Texture; unlit: boolean }> = {}): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(color);
  m.specularColor = new Color3(opts.spec ?? 0.05, opts.spec ?? 0.05, opts.spec ?? 0.05);
  if (opts.emissive) m.emissiveColor = Color3.FromHexString(opts.emissive);
  if (opts.tex) m.diffuseTexture = opts.tex;
  if (opts.unlit) m.disableLighting = true;
  return m;
}

// ─── batching ──────────────────────────────────────────────────────────────────

/** Collects static meshes and merges them per material per 60 m of the avenue. */
class Batch {
  private groups = new Map<string, Mesh[]>();
  add<T extends Mesh>(m: T): T {
    const key = `${m.material!.uniqueId}:${Math.floor(m.position.z / 60)}`;
    if (!this.groups.has(key)) this.groups.set(key, []);
    this.groups.get(key)!.push(m);
    return m;
  }
  flush(): Mesh[] {
    const out: Mesh[] = [];
    for (const list of this.groups.values()) {
      for (const m of list) m.computeWorldMatrix(true);
      const merged = list.length === 1 ? list[0] : Mesh.MergeMeshes(list, true, true)!;
      merged.isPickable = false;
      merged.freezeWorldMatrix();
      out.push(merged);
    }
    this.groups.clear();
    return out;
  }
}

export interface City {
  /** Meshes that should receive the player's and car's shadows. */
  shadowReceivers: Mesh[];
  /** Per-frame animation (neon flicker). */
  update(dt: number): void;
}

export function buildCity(scene: Scene): City {
  const r = rand(2026);
  const batch = new Batch();
  const collider = (w: number, h: number, d: number, pos: Vector3, rotY = 0) => {
    const c = CreateBox('col', { width: w, height: h, depth: d }, scene);
    c.position.copyFrom(pos);
    c.rotation.y = rotY;
    c.isVisible = false;
    c.isPickable = false;
    new PhysicsAggregate(c, PhysicsShapeType.BOX, { mass: 0, friction: 0.8 }, scene);
    c.freezeWorldMatrix();
  };
  const box = (w: number, h: number, d: number, pos: Vector3, m: StandardMaterial, physics = false, faceUV?: Vector4[], rot?: Vector3) => {
    const b = CreateBox('b', { width: w, height: h, depth: d, faceUV, wrap: true }, scene);
    b.position.copyFrom(pos);
    if (rot) b.rotation.copyFrom(rot);
    b.material = m;
    if (physics) collider(w, h, d, pos, rot?.y ?? 0);
    return batch.add(b);
  };
  const plane = (w: number, h: number, pos: Vector3, facing: Vector3, m: StandardMaterial, uv?: Vector4, doubleSided = false) => {
    const p = CreatePlane('p', doubleSided
      ? { width: w, height: h, sideOrientation: Mesh.DOUBLESIDE, frontUVs: uv, backUVs: uv && new Vector4(uv.z, uv.y, uv.x, uv.w) }
      : { width: w, height: h, updatable: !!uv }, scene);
    if (uv && !doubleSided) p.setVerticesData(VertexBuffer.UVKind, [uv.x, uv.y, uv.z, uv.y, uv.z, uv.w, uv.x, uv.w]);
    p.material = m;
    p.position.copyFrom(pos);
    // a plane's front faces -z, so look away from the side it should be seen from
    p.lookAt(pos.subtract(facing));
    return batch.add(p);
  };

  // ── materials
  const { diffuse, spec } = asphaltTextures(scene);
  const roadMat = mat(scene, 'road', '#ffffff', { spec: 1, tex: diffuse });
  roadMat.specularTexture = spec;
  roadMat.specularPower = 96;
  const dirt = mat(scene, 'dirt', '#3a3226');
  const paveMat = mat(scene, 'pave', '#8b8478', { spec: 0.15 });
  const dash = mat(scene, 'dash', '#d8c36a', { spec: 0.3 });
  const zebra = mat(scene, 'zebra', '#e8e4d8');
  const facades = Array.from({ length: 8 }, (_, i) => mat(scene, `facade${i}`, '#ffffff', { tex: facadeTexture(scene, i) }));
  const shutterMat = mat(scene, 'shutter', '#ffffff', { tex: shutterTexture(scene), spec: 0.25 });
  const atlas = signAtlas(scene);
  const signMat = mat(scene, 'sign', '#ffffff', { tex: atlas });
  const signLit = mat(scene, 'signLit', '#ffffff', { tex: atlas, unlit: true });
  signLit.emissiveTexture = atlas;
  // three copies of the neon atlas so each tube group can flicker on its own (texture level = brightness)
  const neonMats = [0, 1, 2].map((i) => { const m = mat(scene, `neon${i}`, '#000000', { unlit: true }); m.emissiveTexture = neonAtlas(scene); return m; });
  const posterMat = mat(scene, 'poster', '#ffffff', { tex: posterAtlas(scene) });
  const specials = specialAtlas(scene);
  const specialMat = mat(scene, 'special', '#ffffff', { tex: specials, unlit: true });
  specialMat.emissiveTexture = specials;
  const awningMats = ['#7a2a22', '#24536b', '#5b6b2a', '#8a6a1a'].map((c, i) => mat(scene, `awning${i}`, c));
  const wood = mat(scene, 'wood', '#5a3a1e');
  const tarp = mat(scene, 'tarp', '#2a4a6a');
  const books = mat(scene, 'books', '#ffffff', { tex: booksTexture(scene) });
  const poleMat = mat(scene, 'pole', '#2a2622');
  const lampMat = mat(scene, 'lamp', '#000000', { emissive: '#ffcf7a', unlit: true });
  const steel = mat(scene, 'steel', '#3a4048', { spec: 0.2 });
  const brick = mat(scene, 'brick', '#ffffff', { tex: brickTexture(scene) });
  const corrugated = mat(scene, 'corrugated', '#ffffff', { tex: corrugatedTexture(scene), spec: 0.3 });
  const stone = mat(scene, 'stone', '#ffffff', { tex: stoneTexture(scene) });
  const cream = mat(scene, 'cream', '#e8dcc0');
  const warmGlow = mat(scene, 'warmGlow', '#000000', { emissive: '#a8742e', unlit: true });
  const stripes = mat(scene, 'stripes', '#ffffff', { tex: stripeTexture(scene, '#f2c400', '#141414', 'barStripes'), spec: 0.3 });
  const barGrey = mat(scene, 'barGrey', '#8a8a82', { spec: 0.4 });
  const cloth = ['#c2262a', '#e0a020', '#2a7a5a', '#6a2a8a', '#d85a8a', '#2a5ab0', '#f2efe4'].map((c, i) => mat(scene, `cloth${i}`, c));
  const sack = mat(scene, 'sack', '#8a7454');
  const crate = mat(scene, 'crate', '#7a5a34');
  const FRONT = WALK_OUT;

  // ── ground, river and roads
  box(800, 1, RIVER_S + 400, new Vector3(0, -0.5, (RIVER_S - 400) / 2), dirt, true);
  box(800, 1, 500, new Vector3(0, -0.5, RIVER_N + 250), dirt, true);
  box(800, 1, RIVER_N - RIVER_S + 2, new Vector3(0, -9, (RIVER_S + RIVER_N) / 2), dirt, true); // river bed
  const water = CreateBox('water', { width: 800, height: 0.1, depth: RIVER_N - RIVER_S }, scene);
  const waterMat = mat(scene, 'water', '#1c2a2c', { spec: 0.9 });
  waterMat.specularPower = 128;
  water.material = waterMat;
  water.position.set(0, WATER_Y, (RIVER_S + RIVER_N) / 2);
  water.isPickable = false;
  water.freezeWorldMatrix();
  for (const z of [RIVER_S, RIVER_N]) box(800, 3, 1.2, new Vector3(0, -1.5, z + (z === RIVER_S ? -0.6 : 0.6)), stone);

  const roadUV = (w: number, d: number) => Array.from({ length: 6 }, (_, f) => (f === 4 ? new Vector4(0, 0, w / 12, d / 12) : new Vector4(0, 0, 1, 1)));
  const southLen = BRIDGE_S - SOUTH_END;
  box(ROAD_W, 0.04, southLen, new Vector3(0, 0.02, (SOUTH_END + BRIDGE_S) / 2), roadMat, false, roadUV(ROAD_W, southLen));
  box(CROSS_HALF_LEN * 2, 0.04, ROAD_W, new Vector3(0, 0.025, 0), roadMat, false, roadUV(CROSS_HALF_LEN * 2, ROAD_W));
  const deckLen = BRIDGE_N - BRIDGE_S;
  box(ROAD_W, 0.04, deckLen, new Vector3(0, 0.03, (BRIDGE_S + BRIDGE_N) / 2), roadMat, false, roadUV(ROAD_W, deckLen));
  box(BRIDGE_HALF * 2, 1.2, deckLen, new Vector3(0, -0.6, (BRIDGE_S + BRIDGE_N) / 2), steel, true); // deck slab
  box(ROAD_W, 0.04, PLAZA.z0 - BRIDGE_N + 2, new Vector3(0, 0.02, (BRIDGE_N + PLAZA.z0) / 2), roadMat, false, roadUV(ROAD_W, PLAZA.z0 - BRIDGE_N));
  const pw = PLAZA.x1 - PLAZA.x0;
  const pd = PLAZA.z1 - PLAZA.z0 + 6;
  box(pw, 0.04, pd, new Vector3(0, 0.015, (PLAZA.z0 - 6 + PLAZA.z1) / 2), stone, false, Array.from({ length: 6 }, (_, f) => (f === 4 ? new Vector4(0, 0, pw / 8, pd / 8) : new Vector4(0, 0, 1, 1))));

  for (let z = SOUTH_END + 2; z < PLAZA.z0 - 4; z += 6) if (Math.abs(z) > ROAD_W / 2 + 3) box(0.18, 0.05, 2.6, new Vector3(0, 0.05, z), dash);
  for (let x = -CROSS_HALF_LEN; x < CROSS_HALF_LEN; x += 6) if (Math.abs(x) > ROAD_W / 2 + 3) box(2.6, 0.05, 0.18, new Vector3(x, 0.05, 0), dash);
  // zebra crossings at the College Street junction
  for (const s of [-1, 1]) for (let k = -5; k <= 5; k++) {
    box(0.5, 0.05, 2.4, new Vector3(k * 1.0, 0.05, s * 7.6), zebra);
    box(2.4, 0.05, 0.5, new Vector3(s * 7.6, 0.05, k * 1.0), zebra);
  }

  // pavements: avenue both sides (split at the crossing), crossing both sides, bridge footpaths, the lane
  for (const sx of [-1, 1]) {
    const cx = sx * (ROAD_W / 2 + WALK_W / 2);
    const seg = (z0: number, z1: number) => box(WALK_W, 0.18, z1 - z0, new Vector3(cx, 0.09, (z0 + z1) / 2), paveMat, true);
    seg(SOUTH_END, -ROAD_W / 2);
    seg(ROAD_W / 2, BRIDGE_S);
    seg(BRIDGE_N, PLAZA.z0 - 4);
    box(BRIDGE_HALF - ROAD_W / 2, 0.18, deckLen, new Vector3(sx * (ROAD_W / 2 + (BRIDGE_HALF - ROAD_W / 2) / 2), 0.09, (BRIDGE_S + BRIDGE_N) / 2), paveMat, true);
    for (const sz of [-1, 1]) {
      const len = CROSS_HALF_LEN - FRONT;
      box(len, 0.18, WALK_W, new Vector3(sx * (FRONT + len / 2), 0.09, sz * (ROAD_W / 2 + WALK_W / 2)), paveMat, true);
    }
  }
  box(LANE.x1 - LANE.x0, 0.03, LANE.z1 - LANE.z0, new Vector3((LANE.x0 + LANE.x1) / 2, 0.015, (LANE.z0 + LANE.z1) / 2), stone);

  // ── shophouse rows
  type Style = 'college' | 'bazaar' | 'howrah';
  const neonBlade = (pos: Vector3, axis: 'z' | 'x') => {
    const k = Math.floor(r() * NEON.length);
    const c = cellUV(k, 2, 6);
    const p = CreatePlane('neon', { width: 2.4, height: 0.6, sideOrientation: Mesh.DOUBLESIDE, frontUVs: c, backUVs: new Vector4(c.z, c.y, c.x, c.w) }, scene);
    p.material = neonMats[Math.floor(r() * 3)];
    p.position.copyFrom(pos);
    // blade signs stand perpendicular to the wall, readable from along the street
    if (axis === 'x') p.rotation.y = Math.PI / 2;
    batch.add(p);
    const armLen = 2.6;
    box(axis === 'z' ? armLen : 0.06, 0.06, axis === 'z' ? 0.06 : armLen, pos.add(new Vector3(0, 0.34, 0)), poleMat);
  };
  const posterCluster = (center: Vector3, facing: Vector3, along: Vector3, n: number) => {
    for (let i = 0; i < n; i++) {
      const k = Math.floor(r() * FILMS.length);
      const off = along.scale((i - (n - 1) / 2) * 0.86 + (r() - 0.5) * 0.12).add(new Vector3(0, (r() - 0.5) * 0.25, 0));
      plane(0.8, 1.2, center.add(off).add(facing.scale(0.03 + i * 0.012)), facing, posterMat, cellUV(k, 6, 2));
    }
  };

  /**
   * Row of buildings with fronts on the plane `front` (an x for axis 'z', a z for axis 'x'),
   * `out` pointing from the buildings to the street, spanning [from, to] along the axis.
   */
  const row = (axis: 'z' | 'x', front: number, out: 1 | -1, from: number, to: number, style: Style) => {
    let p = from;
    while (p < to - 3) {
      const w = Math.min(to - p, style === 'bazaar' ? 5 + Math.floor(r() * 4) : 7 + Math.floor(r() * 7));
      const floors = style === 'bazaar' ? 4 + Math.floor(r() * 3) : 3 + Math.floor(r() * 2);
      const h = floors * 3.6;
      const d = 12;
      const c = p + w / 2;
      const center = axis === 'z' ? new Vector3(front - out * d / 2, h / 2, c) : new Vector3(c, h / 2, front - out * d / 2);
      const fw = axis === 'z' ? d : w;
      const fd = axis === 'z' ? w : d;
      const uv = (a: number) => new Vector4(0, 0, a / 5, h / 3.6);
      box(fw, h, fd, center, facades[Math.floor(r() * facades.length)], true, [uv(fw), uv(fw), uv(fd), uv(fd), new Vector4(0, 0, 0.1, 0.1), new Vector4(0, 0, 0.1, 0.1)]);

      const outward = axis === 'z' ? new Vector3(out, 0, 0) : new Vector3(0, 0, out);
      const along = axis === 'z' ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0);
      const base = axis === 'z' ? new Vector3(front + out * 0.05, 0, c) : new Vector3(c, 0, front + out * 0.05);
      // ground floor: shutters in the middle, plaster pillars either side carry the posters
      const sw = Math.max(1.5, w - 2.2);
      box(axis === 'z' ? 0.12 : sw, 3.1, axis === 'z' ? sw : 0.12, base.add(new Vector3(0, 1.73, 0)), shutterMat);
      const signIdx = (style === 'bazaar' ? 8 : 0) + Math.floor(r() * 8);
      plane(Math.min(w - 0.6, 5.5), 1.25, base.add(outward.scale(0.14)).add(new Vector3(0, 4.05, 0)), outward, r() < 0.45 ? signLit : signMat, cellUV(signIdx, 2, 8));
      if (r() < (style === 'college' ? 0.8 : 0.5)) for (const sd of [-1, 1]) posterCluster(base.add(along.scale(sd * (w / 2 - 0.55))).add(new Vector3(0, 1.7, 0)), outward, along, 1);
      if (r() < 0.6) {
        const aw = box(axis === 'z' ? 1.6 : w - 0.8, 0.08, axis === 'z' ? w - 0.8 : 1.6, base.add(outward.scale(0.8)).add(new Vector3(0, 3.3, 0)), awningMats[Math.floor(r() * awningMats.length)]);
        aw.rotation = axis === 'z' ? new Vector3(0, 0, -out * 0.25) : new Vector3(out * 0.25, 0, 0);
      }
      if (r() < (style === 'bazaar' ? 0.55 : 0.3)) neonBlade(base.add(outward.scale(1.4)).add(new Vector3(0, 5.6 + r() * 2.2, 0)), axis);
      if (style === 'bazaar' && r() < 0.6) {
        // saris and cloth lengths hanging from the balconies
        for (let k = 0; k < 3; k++) plane(0.7, 2.2, base.add(outward.scale(0.25)).add(along.scale((k - 1) * 0.9)).add(new Vector3(0, 6.2 + r() * 1.5, 0)), outward, cloth[Math.floor(r() * cloth.length)]);
      }
      p += w;
    }
  };

  // College Street: avenue rows and the crossing, leaving room for the coffee house (x 12…32, south side)
  for (const s of [1, -1] as const) {
    row('z', s * FRONT, (-s) as 1 | -1, SOUTH_END, -FRONT, 'college');
    row('z', s * FRONT, (-s) as 1 | -1, FRONT, 80, 'college');
    // crossing rows stop one building depth (12 m) short of the avenue rows, or the corner blocks overlap and their walls z-fight
    row('x', s * FRONT, (-s) as 1 | -1, -CROSS_HALF_LEN, -FRONT - 12, 'college');
  }
  row('x', FRONT, -1, FRONT + 12, CROSS_HALF_LEN, 'college');
  row('x', -FRONT, 1, 34, CROSS_HALF_LEN, 'college');
  // Burrabazar: taller, narrower, packed; the market lane cuts west at z ≈ 135
  row('z', FRONT, -1, 80, BRIDGE_S - 6, 'bazaar');
  row('z', -FRONT, 1, 80, LANE.z0, 'bazaar');
  row('z', -FRONT, 1, LANE.z1, BRIDGE_S - 6, 'bazaar');
  row('x', LANE.z0, 1, LANE.x0, -FRONT - 12, 'bazaar');
  row('x', LANE.z1, -1, LANE.x0, -FRONT - 12, 'bazaar');
  box(4, 14, LANE.z1 - LANE.z0 + 2, new Vector3(LANE.x0 - 2, 7, (LANE.z0 + LANE.z1) / 2), facades[3], true); // lane dead end
  // Howrah: buildings down the forecourt's west side
  row('z', PLAZA.x0, 1, 326, PLAZA.z1, 'howrah');

  // Coffee house: tall cream building with arched windows on the crossing's south-east corner
  {
    const cx = 22;
    box(20, 14, 14, new Vector3(cx, 7, -FRONT - 7), cream, true);
    for (let i = 0; i < 5; i++) for (const y of [5.4, 9.6]) {
      box(1.6, 2.4, 0.1, new Vector3(cx - 8 + i * 4, y, -FRONT + 0.02), warmGlow);
      const arch = CreateCylinder('arch', { diameter: 1.6, height: 0.1, arc: 0.5, tessellation: 12 }, scene);
      arch.material = warmGlow;
      arch.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
      arch.position.set(cx - 8 + i * 4, y + 1.2, -FRONT + 0.02);
      batch.add(arch);
    }
    box(4, 3, 0.1, new Vector3(cx, 1.68, -FRONT + 0.03), warmGlow); // open doorway
    plane(7, 1.6, new Vector3(cx, 3.6, -FRONT + 0.15), new Vector3(0, 0, 1), specialMat, cellUV(0, 2, 4));
    posterCluster(new Vector3(cx - 6, 1.8, -FRONT + 0.05), new Vector3(0, 0, 1), new Vector3(1, 0, 0), 4);
    posterCluster(new Vector3(cx + 6, 1.8, -FRONT + 0.05), new Vector3(0, 0, 1), new Vector3(1, 0, 0), 4);
    plane(8, 1.4, new Vector3(-FRONT - 0.1, 6.5, 30), new Vector3(1, 0, 0), specialMat, cellUV(6, 2, 4));
  }

  // College Street book stalls: wooden kiosks crammed with books along the pavements
  {
    const parts: Mesh[] = [];
    const add = (m: Mesh, material: StandardMaterial) => { m.material = material; parts.push(m); return m; };
    add(CreateBox('k', { width: 2.4, height: 0.1, depth: 1.1 }, scene), wood).position.y = 0.8;
    add(CreateBox('k', { width: 2.4, height: 1.9, depth: 0.08 }, scene), books).position.set(0, 1.25, -0.5);
    add(CreateBox('k', { width: 2.3, height: 0.25, depth: 0.7 }, scene), books).position.set(0, 0.98, 0.05);
    for (const sx of [-1, 1]) add(CreateBox('k', { width: 0.08, height: 2.3, depth: 1.1 }, scene), wood).position.set(sx * 1.2, 1.15, 0);
    const roof = add(CreateBox('k', { width: 2.7, height: 0.06, depth: 1.6 }, scene), tarp);
    roof.position.set(0, 2.35, 0.15);
    roof.rotation.x = -0.18;
    add(CreateBox('k', { width: 2.4, height: 0.75, depth: 0.08 }, scene), wood).position.set(0, 0.4, 0.5);
    for (const p of parts) p.computeWorldMatrix(true);
    const kiosk = Mesh.MergeMeshes(parts, true, true, undefined, false, true)!;
    kiosk.isPickable = false;
    let first = true;
    const place = (x: number, z: number, yaw: number) => {
      const k = first ? kiosk : kiosk.createInstance('kiosk');
      first = false;
      k.position.set(x, 0.18, z);
      k.rotation.y = yaw;
      k.freezeWorldMatrix();
    };
    // the kiosk's open side faces +z, so turn it to face the street
    for (let x = 12; x < 62; x += 2.6) place(x, 9.3, Math.PI);
    for (let x = 36; x < 62; x += 2.6) place(x, -9.3, 0);
    for (let z = -60; z < -14; z += 2.6) place(9.3, z, -Math.PI / 2);
    collider(50, 2.4, 1.2, new Vector3(37, 1.2, 9.3));
    collider(26, 2.4, 1.2, new Vector3(49, 1.2, -9.3));
    collider(1.2, 2.4, 46, new Vector3(9.3, 1.2, -37));
  }

  // Dada's tea stall on the crossing's north-west pavement
  {
    const at = new Vector3(-26, 0.18, 9.2);
    box(2.8, 0.8, 0.9, at.add(new Vector3(0, 0.4, 0)), wood, true);
    box(3.2, 0.06, 1.8, at.add(new Vector3(0, 2.4, -0.3)), tarp).rotation.x = 0.15;
    for (const sx of [-1.4, 1.4]) box(0.08, 2.4, 0.08, at.add(new Vector3(sx, 1.2, -1.1)), wood);
    const kettle = CreateCylinder('kettle', { diameterTop: 0.18, diameterBottom: 0.3, height: 0.34, tessellation: 10 }, scene);
    kettle.material = mat(scene, 'kettle', '#a8a090', { spec: 0.8 });
    kettle.position.copyFrom(at.add(new Vector3(-0.8, 0.97, 0)));
    batch.add(kettle);
    const stove = CreateCylinder('stove', { diameter: 0.4, height: 0.14, tessellation: 10 }, scene);
    stove.material = mat(scene, 'ember', '#000000', { emissive: '#ff6a1a', unlit: true });
    stove.position.copyFrom(at.add(new Vector3(-0.8, 0.84, 0)));
    batch.add(stove);
    const clay = mat(scene, 'clay', '#a0522d');
    for (let i = 0; i < 6; i++) {
      const cup = CreateCylinder('bhaar', { diameterTop: 0.08, diameterBottom: 0.06, height: 0.09, tessellation: 8 }, scene);
      cup.material = clay;
      cup.position.copyFrom(at.add(new Vector3(0.2 + i * 0.14, 0.85, 0.1 + (i % 2) * 0.12)));
      batch.add(cup);
    }
    const bulb = CreateSphere('bulb', { diameter: 0.16, segments: 6 }, scene);
    bulb.material = lampMat;
    bulb.position.copyFrom(at.add(new Vector3(0.3, 2.15, 0.3)));
    batch.add(bulb);
    box(2.2, 0.08, 0.45, at.add(new Vector3(0, 0.45, -1.7)), wood, true); // bench
    plane(2.6, 0.65, at.add(new Vector3(0, 2.75, -1.25)), new Vector3(0, 0, -1), specialMat, cellUV(1, 2, 4));
  }

  // Burrabazar clutter: sacks and cloth bales on the pavement edge, handcarts at the kerb, banners overhead
  {
    const bale = (pos: Vector3) => {
      const n = 2 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        const lift = 0.25 + Math.floor(i / 2) * 0.45;
        if (r() < 0.5) {
          const s = CreateSphere('sack', { diameter: 0.7, segments: 6 }, scene);
          s.material = sack;
          s.scaling.set(1, 0.7, 0.8);
          s.position.copyFrom(pos.add(new Vector3((r() - 0.5) * 1.2, lift, (r() - 0.5) * 1.2)));
          batch.add(s);
        } else box(0.9, 0.5, 0.6, pos.add(new Vector3((r() - 0.5) * 1.2, lift, (r() - 0.5) * 1.2)), cloth[Math.floor(r() * cloth.length)]);
      }
    };
    const thela = (pos: Vector3, yaw: number) => {
      box(1.2, 0.08, 2.6, pos.add(new Vector3(0, 0.7, 0)), wood, true, undefined, new Vector3(0, yaw, 0));
      for (const sx of [-0.68, 0.68]) {
        const wheel = CreateCylinder('w', { diameter: 1.0, height: 0.08, tessellation: 12 }, scene);
        wheel.material = poleMat;
        wheel.rotation.set(0, yaw, Math.PI / 2);
        wheel.position.copyFrom(pos.add(new Vector3(Math.cos(yaw) * sx, 0.5, -Math.sin(yaw) * sx)));
        batch.add(wheel);
      }
      bale(pos.add(new Vector3(0, 0.75, 0)));
    };
    for (let z = 86; z < BRIDGE_S - 22; z += 5 + r() * 6) {
      for (const sx of [-1, 1]) {
        if (sx < 0 && z > LANE.z0 - 2 && z < LANE.z1 + 2) continue;
        if (r() < 0.7) bale(new Vector3(sx * 9.0, 0.18, z));
        if (r() < 0.2) thela(new Vector3(sx * 5.0, 0, z + 2), r() * 0.3);
      }
    }
    for (let x = LANE.x0 + 4; x < -FRONT - 2; x += 4 + r() * 4) for (const sz of [LANE.z0 + 0.9, LANE.z1 - 0.9]) if (r() < 0.75) bale(new Vector3(x, 0.03, sz));
    // cloth lines across the lane, banners across the avenue, and the Burrabazar gate
    for (let x = LANE.x0 + 3; x < -FRONT; x += 3) for (let k = 0; k < 3; k++) plane(0.5, 1.6, new Vector3(x + k * 0.6 - 0.6, 5.2 + r() * 0.6, (LANE.z0 + LANE.z1) / 2 + (r() - 0.5) * 3), new Vector3(1, 0, 0), cloth[Math.floor(r() * cloth.length)], undefined, true);
    for (let z = 96; z < BRIDGE_S - 14; z += 22) plane(12, 1.2, new Vector3(0, 7.6, z), new Vector3(0, 0, -1), signMat, cellUV(8 + Math.floor(r() * 8), 2, 8), true);
    plane(11, 2, new Vector3(0, 9, 84), new Vector3(0, 0, -1), specialMat, cellUV(5, 2, 4), true);
    box(0.3, 10, 0.3, new Vector3(-6.5, 5, 84), poleMat, true);
    box(0.3, 10, 0.3, new Vector3(6.5, 5, 84), poleMat, true);
  }

  // Lamp posts, and the tangle of overhead wires in the old town
  const tops: Vector3[][] = [[], []];
  for (let z = SOUTH_END + 6; z < BRIDGE_S - 4; z += 16) {
    if (Math.abs(z) < ROAD_W || Math.abs(z - 84) < 3) continue;
    [-1, 1].forEach((sx, si) => {
      const x = sx * (ROAD_W / 2 + 0.6);
      box(0.22, 7.5, 0.22, new Vector3(x, 3.75, z), poleMat, true);
      box(1.6, 0.1, 0.1, new Vector3(x - sx * 0.8, 7.2, z), poleMat);
      const l = CreateSphere('lamp', { diameter: 0.45, segments: 6 }, scene);
      l.material = lampMat;
      l.position.set(x - sx * 1.5, 7.0, z);
      batch.add(l);
      tops[si].push(new Vector3(x, 7.3, z));
    });
  }
  const wireLines: Vector3[][] = [];
  const sag = (a: Vector3, b: Vector3, drop: number) => Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return Vector3.Lerp(a, b, t).add(new Vector3(0, -Math.sin(t * Math.PI) * drop, 0));
  });
  for (const side of tops) for (let i = 0; i + 1 < side.length; i++) {
    if (side[i + 1].z - side[i].z > 20) continue;
    for (let k = 0; k < 3; k++) wireLines.push(sag(side[i].add(new Vector3(0, -k * 0.25, 0)), side[i + 1].add(new Vector3(0, -k * 0.3, 0)), 0.6 + k * 0.4));
  }
  for (let i = 0; i < tops[0].length; i += 2) wireLines.push(sag(tops[0][i], tops[1][i], 1.1));
  const wires = CreateLineSystem('wires', { lines: wireLines }, scene);
  wires.color = new Color3(0.06, 0.05, 0.05);
  wires.isPickable = false;
  wires.freezeWorldMatrix();

  // ── Howrah Bridge: a cantilever truss you drive through, towers near each bank
  {
    const beam = (a: Vector3, b: Vector3, t = 0.6) => {
      const len = Vector3.Distance(a, b);
      const m = CreateBox('truss', { width: t, height: t, depth: len }, scene);
      m.material = steel;
      m.position = Vector3.Center(a, b);
      m.lookAt(b.add(new Vector3(0.0001, 0, 0.0001)));
      batch.add(m);
    };
    const T1 = BRIDGE_S + 18;
    const T2 = BRIDGE_N - 18;
    const MID = (T1 + T2) / 2;
    const TOP = 46;
    // top chord height: low at the anchors, peaks at the towers, dips over the suspended middle
    const chord = (z: number) => {
      if (z <= T1) return 8 + (TOP - 8) * ((z - BRIDGE_S) / (T1 - BRIDGE_S));
      if (z >= T2) return 8 + (TOP - 8) * ((BRIDGE_N - z) / (BRIDGE_N - T2));
      const u = Math.abs(z - MID) / (MID - T1);
      return 16 + (TOP - 16) * u * u;
    };
    const zs: number[] = [BRIDGE_S];
    for (let z = BRIDGE_S + 6; z < T1; z += 6) zs.push(z);
    zs.push(T1);
    for (let z = T1 + 8; z < T2; z += 8) zs.push(z);
    zs.push(T2);
    for (let z = T2 + 6; z < BRIDGE_N; z += 6) zs.push(z);
    zs.push(BRIDGE_N);
    for (const sx of [-1, 1]) {
      const x = sx * (BRIDGE_HALF + 0.6);
      for (const tz of [T1, T2]) {
        beam(new Vector3(x, -1, tz - 3), new Vector3(x, TOP + 4, tz - 0.5), 1.4);
        beam(new Vector3(x, -1, tz + 3), new Vector3(x, TOP + 4, tz + 0.5), 1.4);
      }
      for (let i = 1; i < zs.length; i++) {
        const a = new Vector3(x, chord(zs[i - 1]), zs[i - 1]);
        const b = new Vector3(x, chord(zs[i]), zs[i]);
        beam(a, b, 0.9);
        beam(new Vector3(x, 1, zs[i]), b, 0.45);
        beam(new Vector3(x, 1, zs[i - 1]), b, 0.35);
      }
      beam(new Vector3(x, 1, BRIDGE_S), new Vector3(x, 1, BRIDGE_N), 0.9); // bottom chord
      box(0.12, 1.1, deckLen, new Vector3(sx * (BRIDGE_HALF - 0.05), 0.7, (BRIDGE_S + BRIDGE_N) / 2), steel, true); // railing
    }
    // overhead portals where the truss clears traffic, cross bracing up top, lamps on the railings
    zs.forEach((z, i) => {
      const y = chord(z);
      if (y > 9) beam(new Vector3(-BRIDGE_HALF - 0.6, y, z), new Vector3(BRIDGE_HALF + 0.6, y, z), 0.5);
      if (y > 14 && i + 1 < zs.length && i % 2 === 0) {
        beam(new Vector3(-BRIDGE_HALF - 0.6, y, z), new Vector3(BRIDGE_HALF + 0.6, chord(zs[i + 1]), zs[i + 1]), 0.3);
        beam(new Vector3(BRIDGE_HALF + 0.6, y, z), new Vector3(-BRIDGE_HALF - 0.6, chord(zs[i + 1]), zs[i + 1]), 0.3);
      }
      if (i % 2 === 0) for (const sx of [-1, 1]) {
        const l = CreateSphere('lamp', { diameter: 0.4, segments: 6 }, scene);
        l.material = lampMat;
        l.position.set(sx * (BRIDGE_HALF - 0.2), 5.2, z);
        batch.add(l);
        box(0.12, 5, 0.12, new Vector3(sx * (BRIDGE_HALF - 0.2), 2.6, z), poleMat);
      }
    });
    plane(9, 1.6, new Vector3(0, 9.4, BRIDGE_S + 1), new Vector3(0, 0, -1), specialMat, cellUV(4, 2, 4), true);
    for (const [bx, bz, yaw] of [[-40, 230, 0.3], [35, 270, -0.4], [-90, 260, 1.2], [70, 220, 0.9]]) {
      box(2.2, 0.7, 8, new Vector3(bx, WATER_Y + 0.25, bz), wood, false, undefined, new Vector3(0, yaw, 0));
      box(1.6, 1.0, 2.6, new Vector3(bx, WATER_Y + 1.0, bz), tarp, false, undefined, new Vector3(0, yaw, 0));
    }
  }

  // ── Howrah: red-brick station across the back of the forecourt, ghat on the river, godowns to the east
  {
    const sz = PLAZA.z1 + 16;
    const bu = (w: number, h: number) => [new Vector4(0, 0, w / 16, h / 16), new Vector4(0, 0, w / 16, h / 16), new Vector4(0, 0, 2, h / 16), new Vector4(0, 0, 2, h / 16), new Vector4(0, 0, 0.1, 0.1), new Vector4(0, 0, 0.1, 0.1)];
    box(130, 18, 30, new Vector3(0, 9, sz), brick, true, bu(130, 18));
    const slate = mat(scene, 'roofSlate', '#3a3430');
    for (const [tx, th] of [[-36, 34], [0, 42], [36, 34]]) {
      box(12, th, 12, new Vector3(tx, th / 2, sz - 12), brick, true, bu(12, th));
      const roof = CreateCylinder('roof', { diameterTop: 0, diameterBottom: 15, height: 6, tessellation: 4 }, scene);
      roof.material = slate;
      roof.rotation.y = Math.PI / 4;
      roof.position.set(tx, th + 3, sz - 12);
      batch.add(roof);
    }
    const clock = CreateCylinder('clock', { diameter: 5, height: 0.2, tessellation: 24 }, scene);
    clock.material = mat(scene, 'clockFace', '#000000', { emissive: '#b8ab8c', unlit: true });
    clock.rotation.x = Math.PI / 2;
    clock.position.set(0, 34, sz - 18.15);
    batch.add(clock);
    plane(22, 3, new Vector3(0, 13, sz - 15.2), new Vector3(0, 0, -1), specialMat, cellUV(2, 2, 4));
    for (let i = -5; i <= 5; i++) box(4, 6, 0.1, new Vector3(i * 10, 3, sz - 15.05), warmGlow);

    // taxi rank: parked Ambassadors in front of the station (instances with box colliders)
    const body = buildTaxiBody(scene);
    const wheel = buildTaxiWheel(scene, 0.33);
    let firstWheel = true;
    for (let i = 0; i < 7; i++) {
      const x = -27 + i * 9;
      const z = PLAZA.z1 - 10;
      const b = i === 0 ? body : body.createInstance('rankTaxi');
      b.position.set(x, 0.76, z);
      b.rotation.y = Math.PI / 2;
      b.freezeWorldMatrix();
      for (const [wx, wz] of [[-0.72, 1.35], [0.72, 1.35], [-0.72, -1.35], [0.72, -1.35]]) {
        const w = firstWheel ? wheel : wheel.createInstance('rankWheel');
        firstWheel = false;
        w.position.set(x + wz, 0.33, z - wx);
        w.rotation.set(0, Math.PI / 2, Math.PI / 2);
        w.freezeWorldMatrix();
      }
      collider(4.4, 1.5, 1.8, new Vector3(x, 0.75, z), Math.PI / 2);
    }

    // ghat: stone steps from the forecourt down into the river
    for (let k = 0; k < 7; k++) box(20, 0.3, 1.0, new Vector3(-32, -0.15 - k * 0.3, RIVER_N - 0.5 - k), stone, true);
    plane(4, 1, new Vector3(-32, 3.2, RIVER_N + 2.5), new Vector3(0, 0, -1), specialMat, cellUV(7, 2, 4), true);
    box(0.2, 3, 0.2, new Vector3(-34, 1.5, RIVER_N + 2.5), poleMat);
    box(0.2, 3, 0.2, new Vector3(-30, 1.5, RIVER_N + 2.5), poleMat);

    // godowns: corrugated sheds and a yard of crates where the deal goes down
    const shedDoor = mat(scene, 'shedDoor', '#151413');
    for (const [gz, gw] of [[320, 24], [348, 24], [376, 22]]) {
      box(28, 9, gw, new Vector3(PLAZA.x1 + 14, 4.5, gz + gw / 2 - 2), corrugated, true, [new Vector4(0, 0, 7, 2), new Vector4(0, 0, 7, 2), new Vector4(0, 0, gw / 4, 2), new Vector4(0, 0, gw / 4, 2), new Vector4(0, 0, 1, 1), new Vector4(0, 0, 1, 1)]);
      box(0.1, 5, 8, new Vector3(PLAZA.x1 - 0.02, 2.6, gz + gw / 2 - 2), shedDoor);
    }
    plane(6, 1.4, new Vector3(PLAZA.x1 - 0.1, 6.4, 330), new Vector3(-1, 0, 0), specialMat, cellUV(3, 2, 4));
    for (const [cx, cz, s] of [[26, 324, 1.4], [27.5, 324.2, 1.2], [42, 328, 1.4], [42, 342, 1.4], [40.6, 342, 1.2], [24, 344, 1.4], [25.4, 345, 1.4], [38, 322, 1.2]]) {
      box(s, s, s, new Vector3(cx, s / 2, cz), crate, true);
    }
  }

  // ── Barricades: yellow-and-black steel crowd barriers (instances, each with a thin collider)
  {
    const parts: Mesh[] = [];
    const add = (m: Mesh, material: StandardMaterial) => { m.material = material; parts.push(m); return m; };
    for (const sx of [-0.95, 0.95]) {
      add(CreateBox('bp', { width: 0.06, height: 1.1, depth: 0.06 }, scene), barGrey).position.set(sx, 0.55, 0);
      add(CreateBox('bf', { width: 0.06, height: 0.05, depth: 0.7 }, scene), barGrey).position.set(sx, 0.03, 0);
    }
    add(CreateBox('bt', { width: 1.96, height: 0.3, depth: 0.04 }, scene), stripes).position.set(0, 0.92, 0);
    add(CreateBox('bb', { width: 1.9, height: 0.05, depth: 0.05 }, scene), barGrey).position.set(0, 0.2, 0);
    for (let i = -6; i <= 6; i++) add(CreateBox('bv', { width: 0.025, height: 0.55, depth: 0.025 }, scene), barGrey).position.set(i * 0.14, 0.5, 0);
    for (const p of parts) p.computeWorldMatrix(true);
    const src = Mesh.MergeMeshes(parts, true, true, undefined, false, true)!;
    src.isPickable = false;
    let first = true;
    const bar = (x: number, z: number, yaw: number, y = 0) => {
      const b = first ? src : src.createInstance('barricade');
      first = false;
      b.position.set(x, y, z);
      b.rotation.y = yaw;
      b.freezeWorldMatrix();
      collider(1.96, 1.1, 0.25, new Vector3(x, y + 0.55, z), yaw);
    };
    // crossing: kerb barriers that funnel people to the zebra crossings
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      for (let k = 0; k < 3; k++) bar(sx * 6.3, sz * (11 + k * 2), Math.PI / 2, 0.18);
      for (let k = 0; k < 3; k++) bar(sx * (11 + k * 2), sz * 6.3, 0, 0.18);
    }
    // police checkpoint before the bridge: staggered across the road so you have to weave
    for (let k = 0; k < 3; k++) bar(-5 + k * 2, BRIDGE_S - 10, 0);
    for (let k = 0; k < 3; k++) bar(1 + k * 2, BRIDGE_S - 18, 0);
    // Howrah forecourt queue lines and the godown yard gate
    for (let k = 0; k < 6; k++) { bar(-14, 356 + k * 2, Math.PI / 2); bar(14, 356 + k * 2, Math.PI / 2); }
    for (let k = 0; k < 3; k++) bar(PLAZA.x1 - 22, 352 + k * 2, Math.PI / 2);
    // Burrabazar lane mouth
    bar(-FRONT - 1.2, LANE.z0 + 1, Math.PI / 2, 0.03);
    bar(-FRONT - 1.2, LANE.z1 - 1, Math.PI / 2, 0.03);
  }

  // Traffic podium with its umbrella at the College Street crossing
  {
    const pod = CreateCylinder('podium', { diameter: 1.4, height: 0.2, tessellation: 16 }, scene);
    pod.material = mat(scene, 'podium', '#ffffff', { tex: stripeTexture(scene, '#e8e4d8', '#1a1a1a', 'podStripes') });
    pod.position.set(0, 0.1, 0);
    batch.add(pod);
    box(0.06, 2.6, 0.06, new Vector3(0.5, 1.4, 0), poleMat);
    const um = CreateCylinder('umbrella', { diameterTop: 0, diameterBottom: 2.4, height: 0.6, tessellation: 8 }, scene);
    um.material = mat(scene, 'umbrella', '#ffffff', { tex: stripeTexture(scene, '#c0261c', '#f2efe4', 'umStripes') });
    um.position.set(0.5, 2.85, 0);
    batch.add(um);
    collider(1.4, 1, 1.4, new Vector3(0, 0.5, 0));
  }

  const merged = batch.flush();
  const receivers = merged.filter((m) => m.material === roadMat || m.material === paveMat || m.material === dirt || m.material === stone);
  for (const m of receivers) m.receiveShadows = true;

  // neon flicker: one tube set steady, one buzzes, one stutters off now and then
  let t = 0;
  return {
    shadowReceivers: receivers,
    update(dt: number) {
      t += dt;
      neonMats[1].emissiveTexture!.level = 0.85 + 0.15 * Math.sin(t * 37) * Math.sin(t * 11);
      const off = Math.sin(t * 1.7) > 0.93 && Math.sin(t * 23) > 0;
      neonMats[2].emissiveTexture!.level = off ? 0.12 : 1;
    },
  };
}
