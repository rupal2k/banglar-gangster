import { Vector3 } from './babylon';
import type { Car } from './car';
import type { Npc } from './npc';
import type { Player } from './player';
import { PLACES } from './map';

// Chapter one, "Tola" (protection money). Bhaskar's syndicate squeezes College Street and Burrabazar
// shopkeepers so it can clear them out for a mall deal. Arjun, a taxi driver, starts with Dada's tea stall.

export interface L { bn: string; en: string }
export interface Line { who: L; text: L; phone?: boolean }

export interface Game {
  player: Player;
  /** The car Riya rides in (the taxi unless she was picked up in another car). */
  taxi: Car;
  readonly driving: Car | null;
  cast: { dada: Npc; joy: Npc; riya: Npc; bhaskar: Npc; officer: Npc };
  /** Place idle goons from the pool; they turn on Arjun when `hostile`. */
  spawnGoons(points: Vector3[], hostile: boolean): Npc[];
  clearGoons(): void;
  say(lines: Line[], then?: () => void): void;
  card(title: L, sub: L, ms?: number): void;
  hint(text: L | null): void;
  setTimer(seconds: number | null): void;
  readonly timeLeft: number | null;
  bossBar(npc: Npc | null): void;
  teleportPlayer(at: Vector3, yaw?: number): void;
  riyaInCar: boolean;
  stats: { knockouts: number; started: number };
}

export interface Mission {
  title: L;
  objective(g: Game): L;
  /** `retry` = starting again after a failure: put everyone back at the checkpoint. */
  start(g: Game, retry: boolean): void;
  update(g: Game, dt: number): 'done' | null;
  target(g: Game): Vector3 | null;
}

const N = {
  arjun: { bn: 'অর্জুন', en: 'Arjun' },
  dada: { bn: 'দাদা', en: 'Dada' },
  joy: { bn: 'জয়', en: 'Joy' },
  riya: { bn: 'রিয়া', en: 'Riya' },
  bhaskar: { bn: 'ভাস্কর', en: 'Bhaskar' },
  officer: { bn: 'অফিসার দত্ত', en: 'Officer Dutta' },
  goon: { bn: 'গুন্ডা', en: 'Goon' },
};
const line = (who: L, bn: string, en: string, phone = false): Line => ({ who, text: { bn, en }, phone });
const bnNum = (v: number) => String(v).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[+d]);
const near = (a: Vector3, b: Vector3, d: number) => Vector3.Distance(new Vector3(a.x, 0, a.z), new Vector3(b.x, 0, b.z)) < d;

let goons: Npc[] = [];
let done = false;
let talked = false;
const down = () => goons.filter((n) => n.knockedOut).length;

export const CHAPTER: { title: L; sub: L } = {
  title: { bn: 'বাংলার গ্যাংস্টার', en: 'Banglar Gangster' },
  sub: { bn: 'প্রথম অধ্যায় · তোলা', en: 'Chapter One · Tola' },
};

export const MISSIONS: Mission[] = [
  {
    title: { bn: 'দাদার চা', en: "Dada's tea" },
    objective: () => ({ bn: 'কলেজ স্ট্রিটে দাদার চায়ের দোকানে যাও', en: "Go to Dada's tea stall on College Street" }),
    start(g, retry) {
      talked = false;
      done = false;
      if (retry) g.teleportPlayer(PLACES.start);
      g.hint({ bn: 'জয়স্টিক বা WASD দিয়ে হাঁটো · ডান দিক টেনে চারপাশ দেখো', en: 'Walk with the stick or WASD · drag the right side to look around' });
    },
    update(g) {
      if (done) { done = false; return 'done'; }
      if (!talked && near(g.player.feet, g.cast.dada.feet, 3.6)) {
        talked = true;
        g.hint(null);
        g.say([
          line(N.dada, 'এসেছিস অর্জুন? ভাস্করের ছেলেরা আবার তোলা চাইছে। এবার দশ হাজার।', "There you are, Arjun. Bhaskar's boys want tola again. Ten thousand this time."),
          line(N.arjun, 'দশ হাজার? একটা চায়ের দোকান থেকে?', 'Ten thousand? From a tea stall?'),
          line(N.dada, 'শুধু আমার না রে। গোটা বইপাড়া, বড়বাজার, সব দোকান ওরা মলের জন্য খালি করাতে চায়।', 'Not just me. All of Boipara, all of Burrabazar. They want every shop emptied for a mall.'),
          line(N.dada, 'ওই দেখ, বইয়ের দোকানগুলোয় আবার ঝামেলা পাকাচ্ছে।', "Look, they're making trouble at the book stalls again."),
        ], () => { done = true; });
      }
      return null;
    },
    target: (g) => g.cast.dada.feet,
  },
  {
    title: { bn: 'বইপাড়ার ঝামেলা', en: 'Trouble in Boipara' },
    objective: () => ({ bn: `বইয়ের দোকানে গুন্ডাদের থামাও (${bnNum(down())}/২)`, en: `Stop the goons at the book stalls (${down()}/2)` }),
    start(g, retry) {
      talked = false;
      done = false;
      if (retry) g.teleportPlayer(PLACES.teaStall.add(new Vector3(0, 0.1, -2.5)));
      goons = g.spawnGoons([new Vector3(36, 0.18, -7.6), new Vector3(39, 0.18, -8)], false);
      g.hint({ bn: 'ঘুসি: F বা ঘুসি বোতাম · ঠেকাও: Q বা ঠেকাও বোতাম ধরে রাখো · পরপর তিন ঘুসিতে জোরালো আঘাত', en: 'Punch: F or the punch button · Block: hold Q or the block button · three quick punches land a heavy blow' });
    },
    update(g) {
      if (done) { done = false; return 'done'; }
      if (goons.some((n) => !n.hostile) && near(g.player.feet, PLACES.bookStalls, 14)) for (const n of goons) n.hostile = true;
      if (down() === goons.length && !talked) {
        talked = true;
        g.hint(null);
        g.say([
          line(N.goon, 'ভাস্করদা ছাড়বে না… কাগজপত্র সব বড়বাজারের গলিতে…', "Bhaskar-da won't let this go… the papers are all in the Burrabazar lane…"),
          line(N.arjun, 'কাগজ? দাদার দোকানের লিজের কাগজ! জয় তো বড়বাজারেই মুটে খাটে।', "Papers? Dada's shop lease! Joy works as a porter in Burrabazar."),
        ], () => { done = true; });
      }
      return null;
    },
    target: () => PLACES.bookStalls,
  },
  {
    title: { bn: 'বড়বাজার', en: 'Burrabazar' },
    objective: () => ({ bn: 'বড়বাজারের গলির মুখে জয়কে খোঁজো', en: 'Find Joy at the mouth of the Burrabazar lane' }),
    start(g, retry) {
      talked = false;
      done = false;
      g.clearGoons();
      if (retry) g.teleportPlayer(PLACES.bookStalls.add(new Vector3(-4, 0, 2)));
      g.hint({ bn: 'দূর অনেক: ট্যাক্সিতে চড়ো (E বা গাড়ি বোতাম)', en: "It's a long way: take the taxi (E or the car button)" });
    },
    update(g) {
      if (done) { done = false; return 'done'; }
      if (!talked && near(g.player.feet, g.cast.joy.feet, 4) && !g.driving) {
        talked = true;
        g.hint(null);
        g.say([
          line(N.joy, 'অর্জুন! ভাস্করের লোকেরা গলির ভেতরে, কুলিদের মারধর করছে।', "Arjun! Bhaskar's men are inside the lane, beating up the porters."),
          line(N.arjun, 'দাদার লিজের কাগজ ওদের কাছে। চল জয়, আজ হিসেব মিটিয়ে দিই।', "They've got Dada's lease. Come on, Joy. Let's settle it today."),
        ], () => { done = true; });
      } else if (!talked && g.driving && near(g.player.feet, g.cast.joy.feet, 12)) g.hint({ bn: 'গাড়ি থেকে নামো (E বা গাড়ি বোতাম)', en: 'Get out of the car (E or the car button)' });
      return null;
    },
    target: (g) => g.cast.joy.feet,
  },
  {
    title: { bn: 'গলির লড়াই', en: 'Fight in the lane' },
    objective: () => ({ bn: `জয়ের সঙ্গে গলির গুন্ডাদের হারাও (${bnNum(down())}/৪)`, en: `Beat the lane goons with Joy (${down()}/4)` }),
    start(g, retry) {
      talked = false;
      done = false;
      if (retry) g.teleportPlayer(new Vector3(-11, 0.05, 133));
      g.cast.joy.revive(new Vector3(-14, 0.03, 135));
      goons = g.spawnGoons([new Vector3(-34, 0.03, 133.5), new Vector3(-37, 0.03, 136.5), new Vector3(-41, 0.03, 134), new Vector3(-45, 0.03, 136)], true);
    },
    update(g) {
      if (done) { done = false; return 'done'; }
      if (down() === goons.length && !talked) {
        talked = true;
        g.say([
          line(N.joy, 'এই নে, দাদার লিজের কাগজ। আর এই খাতাটা… ভাস্করের হিসেবের খাতা মনে হচ্ছে।', "Here, Dada's lease. And this book… looks like Bhaskar's account ledger."),
          line(N.riya, 'অর্জুন? আমি রিয়া, খবরের কাগজ থেকে। দু’বছর ধরে ভাস্করের পেছনে লেগে আছি।', "Arjun? It's Riya, from the paper. I've been after Bhaskar for two years.", true),
          line(N.riya, 'ওই খাতায় পুলিশকে দেওয়া ঘুষের হিসেব আছে। আমি কফি হাউসে, ওর লোকেরা বাইরে ঘুরঘুর করছে। আমায় তুলে নাও।', "That ledger lists his police bribes. I'm at the coffee house and his men are circling outside. Come and get me.", true),
          line(N.joy, 'তোর ট্যাক্সি গলির মুখে রেখে এসেছি। যা!', 'I brought your taxi to the lane mouth. Go!'),
        ], () => { done = true; });
      }
      return null;
    },
    target: () => (goons.find((n) => !n.knockedOut)?.feet ?? null),
  },
  {
    title: { bn: 'কফি হাউস', en: 'The coffee house' },
    objective: (g) => (g.driving ? { bn: 'কফি হাউসের সামনে রিয়াকে তোলো', en: 'Pick up Riya outside the coffee house' } : { bn: 'ট্যাক্সিতে চড়ে কফি হাউসে যাও', en: 'Take the taxi to the coffee house' }),
    start(g, retry) {
      talked = false;
      done = false;
      g.clearGoons();
      if (retry || Vector3.Distance(g.taxi.position, g.player.feet) > 40) g.taxi.reset(PLACES.laneTaxi, Math.PI);
      if (retry) g.teleportPlayer(new Vector3(-8, 0.2, 131));
      goons = g.spawnGoons([new Vector3(16, 0.18, -8), new Vector3(28, 0.18, -7.5)], false);
    },
    update(g) {
      if (done) { done = false; return 'done'; }
      if (goons.some((n) => !n.hostile) && near(g.player.feet, PLACES.coffeeHouse, 16)) for (const n of goons) n.hostile = true;
      if (!talked && g.driving && near(g.driving.position, g.cast.riya.feet, 8)) {
        talked = true;
        g.taxi = g.driving;
        g.riyaInCar = true;
        g.say([
          line(N.riya, 'হাওড়া স্টেশন, জলদি! ওখানে একজন সৎ অফিসার অপেক্ষা করছেন।', 'Howrah station, quick! An honest officer is waiting there.'),
          line(N.riya, 'ভাস্কর আজ রাতে গুদামঘরে মলের ডিল সই করবে। প্রমাণ পৌঁছালে ওর খেল খতম।', "Bhaskar signs the mall deal at the godown tonight. If the proof gets through, he's finished."),
        ], () => { done = true; });
      }
      return null;
    },
    target: (g) => (g.driving ? g.cast.riya.feet : g.taxi.position),
  },
  {
    title: { bn: 'হাওড়া ব্রিজ', en: 'Howrah Bridge' },
    objective: (g) => ({ bn: `রিয়াকে হাওড়া স্টেশনে পৌঁছে দাও${g.timeLeft !== null ? ` · ${bnNum(Math.ceil(g.timeLeft))} সেকেন্ড` : ''}`, en: `Get Riya to Howrah station${g.timeLeft !== null ? ` · ${Math.ceil(g.timeLeft)} s` : ''}` }),
    start(g, retry) {
      talked = false;
      done = false;
      g.clearGoons();
      if (retry) {
        g.riyaInCar = true;
        g.taxi.reset(new Vector3(3, 1, -4), 0);
        g.teleportPlayer(new Vector3(7, 0.3, -4));
      }
      // a roadblock of goons on the bridge: drive through or around them
      goons = g.spawnGoons([new Vector3(-3, 0.03, 236), new Vector3(1, 0.03, 238), new Vector3(4, 0.03, 236.5)], true);
      g.setTimer(150);
    },
    update(g) {
      if (done) { done = false; return 'done'; }
      if (!talked && near(g.taxi.position, PLACES.forecourt, 14)) {
        talked = true;
        g.setTimer(null);
        g.riyaInCar = false;
        g.cast.riya.home = g.cast.officer.feet.add(new Vector3(-1.4, 0, -0.6));
        g.cast.riya.feet.copyFrom(g.taxi.position.add(new Vector3(-2, 0, 0)));
        g.say([
          line(N.officer, 'আপনিই রিয়া? খাতাটা দিন। এটা দিয়েই অর্ধেক থানা সাফ হবে।', "You're Riya? Give me the ledger. This will clean out half the station house."),
          line(N.officer, 'ভাস্কর গুদামঘর সাতে। আমার লোকেরা আসতে দশ মিনিট লাগবে।', "Bhaskar's at Godown 7. My men are ten minutes out."),
          line(N.arjun, 'দশ মিনিট অনেক সময়। আমি যাচ্ছি।', "Ten minutes is a long time. I'm going."),
        ], () => { done = true; });
      }
      return null;
    },
    target: () => PLACES.forecourt,
  },
  {
    title: { bn: 'গুদামঘর', en: 'The godown' },
    objective: (g) => (g.cast.bhaskar.hostile ? { bn: 'ভাস্করকে হারাও', en: 'Defeat Bhaskar' } : { bn: 'গুদামঘর সাতে ভাস্করের মুখোমুখি হও', en: 'Face Bhaskar at Godown 7' }),
    start(g, retry) {
      talked = false;
      done = false;
      g.clearGoons();
      if (retry) g.teleportPlayer(new Vector3(12, 0.1, 340));
      const b = g.cast.bhaskar;
      b.revive(new Vector3(36, 0, 334));
      b.hostile = false;
      goons = g.spawnGoons([new Vector3(32, 0, 330), new Vector3(33, 0, 339)], false);
    },
    update(g) {
      if (done) { done = false; return 'done'; }
      const b = g.cast.bhaskar;
      if (!talked && !b.hostile && near(g.player.feet, b.feet, 9)) {
        talked = true;
        g.say([
          line(N.bhaskar, 'ট্যাক্সিওয়ালা! কলকাতা কেনা যায় রে অর্জুন। তোর দাদার চায়ের দোকানও।', "The taxi driver! Kolkata can be bought, Arjun. Even your Dada's tea stall."),
          line(N.arjun, 'কলকাতা বিক্রি হয় না, ভাস্কর।', "Kolkata isn't for sale, Bhaskar."),
        ], () => {
          talked = false;
          b.hostile = true;
          for (const n of goons) n.hostile = true;
          g.bossBar(b);
        });
      }
      if (b.hostile && b.knockedOut && !talked) {
        talked = true;
        g.bossBar(null);
        g.cast.officer.home = b.feet.add(new Vector3(-2.5, 0, -1));
        g.cast.riya.home = b.feet.add(new Vector3(-3.5, 0, 0.6));
        g.say([
          line(N.officer, 'ভাস্কর, তুমি গ্রেফতার। ঘুষের খাতা এখন আদালতে যাবে।', 'Bhaskar, you are under arrest. The bribe ledger goes to court.'),
          line(N.riya, 'কাল সকালের কাগজে প্রথম পাতা।', 'Front page, tomorrow morning.'),
          line(N.arjun, 'চল, দাদার দোকানে এক ভাঁড় চা খেয়ে আসি।', "Come on, let's go have a cup of tea at Dada's."),
        ], () => { done = true; });
      }
      return null;
    },
    target: (g) => g.cast.bhaskar.feet,
  },
];

