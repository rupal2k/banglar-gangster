import { useSyncExternalStore } from 'react';
import { GAME_BN, GAME_PATTERNS } from './i18n-game';

// Bangla by default, English on toggle. t() looks up the English text; anything not in BN stays English.
export type Lang = 'bn' | 'en';
const KEY = 'banglar-gangster-lang';
let lang: Lang = (typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === 'en') ? 'en' : 'bn';
const subs = new Set<() => void>();

export function setLang(next: Lang): void {
  lang = next;
  try { localStorage.setItem(KEY, next); } catch { /* private mode */ }
  document.documentElement.lang = next;
  subs.forEach((f) => f());
}

export function useLang(): Lang {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => lang);
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export const num = (v: number | string): string =>
  lang === 'bn' ? String(v).replace(/[0-9]/g, (d) => BN_DIGITS[+d]) : String(v);

/**
 * t('Mission {i}/{n}', { i: 2, n: 12 }): placeholders are filled after translating.
 * Also translates run-time game text (GAME_BN) and templated lines (GAME_PATTERNS); in Bangla, digits become Bangla digits.
 */
export function t(en: string, vars?: Record<string, string | number>): string {
  let s: string;
  if (lang !== 'bn') {
    s = en;
  } else {
    s = BN[en] ?? GAME_BN[en] ?? patternBn(en) ?? en;
  }
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return num(s);
}

function patternBn(en: string): string | undefined {
  for (const [re, tpl] of GAME_PATTERNS) {
    const m = en.match(re);
    if (m) return tpl.replace(/\$(\d)/g, (_, i: string) => t(m[+i]));
  }
  return undefined;
}

const BN: Record<string, string> = {
  // Title & menu
  'Banglar Gangster': 'বাংলার গ্যাংস্টার',
  'Kolkata': 'কলকাতা',
  'Operation: Kolkata Takedown · 12-Mission Storyline': 'অপারেশন কলকাতা · ১২টা মিশনের গল্প',
  'Take down the Syndicate across 12 sequential missions—from downtown stealth, docks sabotage, and VIP escort to multi-vehicle races, airfield heists, rooftop blackouts, and the final skyscraper showdown.':
    'পরপর ১২টা মিশনে সিন্ডিকেটকে শেষ করো: গলিতে চুপিচুপি ঢোকা, ডকে নাশকতা, খবরিকে পাহারা দিয়ে পৌঁছে দেওয়া, গাড়ি-বাইক-হেলিকপ্টারের রেস, দমদমে এয়ারফিল্ড দখল, শহর অন্ধকার করা, আর শেষে ছাদের ওপর বসের সঙ্গে মোকাবিলা।',
  'Left Stick': 'বাঁ স্টিক', '— Walk, Run & Steer': '— হাঁটা, দৌড়, স্টিয়ারিং',
  'Right Drag': 'ডানদিকে টানো', '— Look & Aim': '— দেখা আর নিশানা',
  'Aim / Crouch / Lie': 'নিশানা / ঝোঁকা / শোয়া', '— Optics & Cover': '— স্কোপ আর আড়াল',
  'Board / Weapon': 'ওঠা / অস্ত্র', '— Vehicles & Loadout': '— গাড়ি আর অস্ত্র',
  '— Move, Crouch & Prone': '— চলা, ঝোঁকা, শোয়া',
  '— Guns & Optical Zoom': '— বন্দুক আর জুম',
  '— Bikes, Cars & Aircraft': '— বাইক, গাড়ি, প্লেন',
  'Beacons': 'আলোর খুঁটি', '— 12 Story Missions': '— গল্পের ১২টা মিশন',
  'Graphics:': 'গ্রাফিক্স:', 'Graphics': 'গ্রাফিক্স',
  'Low': 'কম', 'Medium': 'মাঝারি', 'High': 'বেশি',
  'Mission Select (replay any stage)': 'মিশন বাছো (যেকোনোটা আবার খেলা যায়)',
  'Mission {i}: {title}': 'মিশন {i}: {title}',
  'Start Story Campaign': 'রাস্তায় নামো',
  'Play Mission {i}: {title}': 'মিশন {i} খেলো: {title}',
  'Landscape': 'আড়াআড়ি',
  'Touch On': 'টাচ চালু', 'Touch Off': 'টাচ বন্ধ',
  'Language': 'ভাষা',

  // HUD
  'Health': 'জান', 'Hull': 'বডি', 'Wrecked': 'ভেঙে গেছে',
  'Prone': 'শুয়ে', 'Crouch': 'ঝোঁকো', 'Lie Down': 'শুয়ে পড়ো', 'Melee': 'হাতাহাতি',
  'Vehicles': 'গাড়ি', 'Close Vehicles': 'গাড়ির তালিকা বন্ধ',
  'Desktop': 'ডেস্কটপ', 'Lock': 'লক',
  'Scope': 'স্কোপ', 'Zoom On': 'জুম চালু', 'Aim': 'নিশানা',
  'Hide Controls (H)': 'কন্ট্রোল লুকাও (H)', 'Show Controls (H)': 'কন্ট্রোল দেখাও (H)',
  'Fists': 'ঘুষি', 'Pistol': 'পিস্তল', 'SMG': 'এসএমজি', 'Shotgun': 'শটগান', 'Sniper': 'স্নাইপার',
  'Bike': 'সাইকেল', 'Moto': 'বাইক', 'Car': 'গাড়ি', 'Plane': 'প্লেন', 'Heli': 'হেলিকপ্টার',
  'Wide': 'দূর থেকে', 'Close': 'কাছ থেকে', 'Muted': 'চুপ', 'Sound': 'শব্দ', 'Touch': 'টাচ', 'Pause': 'থামো',
  'W/S Throttle · Space Climb · C Dive · A/D Bank · Shift Boost · E Exit':
    'W/S গতি · Space ওপরে · C নিচে · A/D কাত · Shift জোরে · E নামো',
  'Space Ascend · C Descend · W/S Pitch · A/D Yaw · Q/Z Strafe · E Exit':
    'Space ওপরে · C নিচে · W/S সামনে-পেছনে · A/D ঘোরো · Q/Z পাশে · E নামো',
  'W/S Drive · A/D Steer · Shift Boost · Space Brake/Hop · E Exit':
    'W/S চালাও · A/D ঘোরাও · Shift জোরে · Space ব্রেক/লাফ · E নামো',
  'WASD Move · C Crouch · Z Lie Down · Space Jump · Click Shoot · Right-Click Optical Zoom · R Reload · E Vehicle':
    'WASD চলো · C ঝোঁকো · Z শোও · Space লাফ · ক্লিক গুলি · ডান-ক্লিক জুম · R রিলোড · E গাড়িতে ওঠো',

  'Pipegun': 'পাইপগান', 'Peto': 'পেটো', 'Throw': 'ছোড়ো', 'Shoot': 'গুলি', 'Punch': 'ঘুষি', 'Bell': 'ঘণ্টি', 'Boost': 'জোরে',
  'Ground': 'মাটি', 'Air': 'আকাশ', 'Hostile': 'শত্রু',
  '9mm Pistol': '৯এমএম পিস্তল', 'Carbine SMG': 'কারবাইন এসএমজি', 'Pump Shotgun': 'পাম্প শটগান', 'Bolt Sniper': 'বোল্ট স্নাইপার',
  'Rickshaw': 'রিকশা', 'Yellow Taxi': 'হলুদ ট্যাক্সি', 'City SUV': 'শহরের জিপ', 'Sport Coupe': 'স্পোর্টস কার', 'Road Bicycle': 'সাইকেল', 'Street Motorcycle': 'মোটরবাইক', 'Stunt Plane': 'স্টান্ট প্লেন', 'Rescue Helicopter': 'হেলিকপ্টার',
  // Pause & end screens
  'Paused': 'থেমে আছে',
  'Mission {i}/{n}': 'মিশন {i}/{n}',
  'Max FPS: 1x pixel ratio, fast contact shadows, bloom off.': 'সবচেয়ে মসৃণ: কম ছায়া, আলোর ঝলক বন্ধ।',
  'Balanced (mobile default): soft 1024px shadows, subtle bloom, capped pixel ratio.': 'মাঝামাঝি (ফোনে এটাই): নরম ছায়া, হালকা ঝলক।',
  'Full fidelity: crisp 2048px shadows, subtle bloom, rich reflections & sparks.': 'পুরো জৌলুস: ধারালো ছায়া, ঝলক, প্রতিফলন আর স্ফুলিঙ্গ।',
  'Audio Muted': 'শব্দ বন্ধ', 'Audio On': 'শব্দ চালু',
  'Resume': 'আবার চলো', 'Retry Stage': 'এই মিশন আবার', 'Restart Campaign from Mission 1': 'মিশন ১ থেকে আবার শুরু',
  'Mission Complete: {title}': 'মিশন শেষ: {title}',
  'Mission {i} Failed': 'মিশন {i} ফেল',
  'Next Mission': 'পরের মিশন', 'Replay': 'আবার খেলো', 'Retry Mission': 'আবার চেষ্টা করো',
  'You Saved Kolkata!': 'কলকাতা বাঁচালে!',
  'You dismantled every Syndicate operation from downtown alleys and docks to the darkened skyline helipad and defeated the Syndicate Crime Lord. All 12 missions cleared!':
    'গলি থেকে ডক, অন্ধকার ছাদের হেলিপ্যাড পর্যন্ত সিন্ডিকেটের সব কারবার ভেঙে দিয়েছ, বসকেও হারিয়েছ। ১২টা মিশনই শেষ!',
  'Replay Story': 'গল্প আবার খেলো', 'Respawn': 'আবার নামো',
  'Complete': 'শেষ', 'Missions Cleared': 'মিশন শেষ', 'Total Takedowns': 'মোট কাত', 'Knocked Out': 'কাত হয়ে গেছ',
  'You took down {n} opponents across Kolkata.': 'কলকাতা জুড়ে {n} জনকে কাত করেছ।',

  // Mission titles
  'Street Intel': 'রাস্তার খবর',
  'Ghost in the Alley': 'গলির ভূত',
  'Need for Speed': 'জোরে চালাও',
  'Sabotage': 'নাশকতা',
  'Highway Ambush': 'হাইওয়েতে হামলা',
  'VIP Escort': 'খবরিকে পাহারা',
  'Sky High': 'আকাশে',
  'Rooftop Sniping Drop': 'ছাদ থেকে নিশানা',
  'The Triathlon': 'তিন-রেস',
  'Airfield Takeover': 'দমদম দখল',
  'Blackout': 'অন্ধকার',
  'Final Showdown': 'শেষ লড়াই',
};
