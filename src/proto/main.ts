import {
  Color3, Color4, CreatePlane, CreateSphere, DirectionalLight, DynamicTexture, Engine, FreeCamera, GlowLayer, HavokPlugin, HemisphericLight, Mesh, PhysicsEngineV2, PhysicsRaycastResult, Scene, ShadowGenerator, StandardMaterial, Vector3,
} from './babylon';
import HavokPhysics from '@babylonjs/havok';
import havokWasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';
import '../fonts.css';
import { buildCity, WATER_Y } from './city';
import { Player } from './player';
import { Car } from './car';
import { CAST, goonSpec, pedestrianSpec, policeSpec } from './characters';
import { Fighter, Npc, World } from './npc';
import { BRIDGE_S, districtAt, PLACES, RIVER_N, RIVER_S } from './map';
import { CHAPTER, Game, L, Line, MISSIONS } from './story';
import { consume, consumeLook, input, pollInput, setupInput } from './input';

const bn = (v: number | string) => String(v).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[+d]);

async function main(): Promise<void> {
  const canvas = document.getElementById('c') as HTMLCanvasElement;
  const engine = new Engine(canvas, true, { stencil: false, powerPreference: 'high-performance' }, true);
  // Phones have 2.5–3x pixel density; 1.5x is sharp enough and much cheaper
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5));

  // Signs are drawn on canvases, so the Bangla font must be ready first
  await Promise.all([
    document.fonts.load("700 64px 'Hind Siliguri'"),
    document.fonts.load("600 16px 'Hind Siliguri'"),
  ]).catch(() => undefined);

  const scene = new Scene(engine);
  scene.clearColor = new Color4(0.42, 0.29, 0.25, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.0085;
  scene.fogColor = new Color3(0.48, 0.33, 0.29);
  scene.skipPointerMovePicking = true;

  const hk = await HavokPhysics({ locateFile: () => havokWasmUrl });
  // Fixed 60 Hz steps: stable springs and the same handling at any frame rate
  scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(false, hk));
  const STEP = 1 / 60;
  const physics = scene.getPhysicsEngine() as PhysicsEngineV2;
  physics.setTimeStep(STEP);

  // Dusk sky: dome with a vertical gradient, not fogged
  const skyTex = new DynamicTexture('sky', { width: 4, height: 256 }, scene, false);
  const g = skyTex.getContext() as unknown as CanvasRenderingContext2D;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#2a2140');
  grad.addColorStop(0.45, '#7a4a52');
  grad.addColorStop(0.62, '#e0874a');
  grad.addColorStop(0.72, '#7b5444');
  grad.addColorStop(1, '#3a2a24');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  skyTex.update();
  const sky = CreateSphere('sky', { diameter: 1600, segments: 12, sideOrientation: 1 }, scene);
  const skyMat = new StandardMaterial('skyMat', scene);
  skyMat.emissiveTexture = skyTex;
  skyMat.disableLighting = true;
  skyMat.fogEnabled = false;
  skyMat.backFaceCulling = false;
  sky.material = skyMat;
  sky.infiniteDistance = true;
  sky.isPickable = false;

  const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.55;
  hemi.diffuse = Color3.FromHexString('#9a8cb0');
  hemi.groundColor = Color3.FromHexString('#4a3426');
  hemi.specular = Color3.Black();
  // Low sun ahead, over the river, so the wet road glints toward the camera on the way north
  const sun = new DirectionalLight('sun', new Vector3(-0.25, -0.42, 1).normalize(), scene);
  sun.position = new Vector3(20, 40, -60);
  sun.intensity = 1.5;
  sun.diffuse = Color3.FromHexString('#ffb27a');
  sun.specular = Color3.FromHexString('#ffd2a0');

  const glow = new GlowLayer('glow', scene, { blurKernelSize: 32, mainTextureRatio: 0.35 });
  glow.intensity = 0.6;

  const city = buildCity(scene);
  // lit windows and doorways read as warm light without blooming into white sheets
  for (const m of scene.meshes) if (m.material?.name === 'warmGlow' || m.material?.name === 'clockFace') glow.addExcludedMesh(m as Mesh);

  // ── people
  const player = new Player(scene, PLACES.start);
  const taxi = new Car(scene, PLACES.taxiStart, 0);
  const parked = new Car(scene, new Vector3(-3.2, 1.0, 60), Math.PI);
  const cars = [taxi, parked];

  const npcs: Npc[] = [];
  const add = (n: Npc) => { npcs.push(n); return n; };
  const castNpc = (spec: typeof CAST.dada, role: 'cast' | 'ally' | 'boss' | 'police', at: Vector3, yaw: number) => {
    const n = add(new Npc(scene, spec, role, at, yaw));
    n.home = at.clone();
    return n;
  };
  const cast = {
    dada: castNpc(CAST.dada, 'cast', new Vector3(-26.6, 0.18, 9.95), Math.PI),
    joy: castNpc(CAST.joy, 'ally', new Vector3(-13, 0.03, 135), Math.PI / 2),
    riya: castNpc(CAST.riya, 'cast', new Vector3(22, 0.18, -9.3), 0),
    bhaskar: castNpc(CAST.bhaskar, 'boss', new Vector3(36, 0, 334), -Math.PI / 2),
    officer: castNpc({ ...policeSpec(99), id: 'officer', topColor: '#d8cfa8', legs: '#d8cfa8', cap: '#d8cfa8', held: 'none' }, 'police', new Vector3(6, 0, 352), Math.PI),
  };
    // traffic police: the crossing podium, the bridge checkpoint, the station forecourt
  for (const [i, at] of [[0, new Vector3(0, 0.2, 0)], [1, new Vector3(-7.6, 0.18, BRIDGE_S - 14)], [2, new Vector3(-12, 0, 352)], [3, new Vector3(12, 0, 366)]] as const) {
    castNpc(policeSpec(i), 'police', at, i === 0 ? 0 : Math.PI);
  }
  // bystanders strolling the pavements of each district
  const pedSpots = [
    [-8, -60], [8, -30], [-8, -18], [20, 8.4], [-40, -8], [52, 8], [-8, 40], [8, 66],
    [-8, 96], [8, 108], [-8, 150], [8, 170], [-30, 134], [-48, 136], [9, 124],
    [-20, 340], [20, 372], [-30, 320],
  ];
  pedSpots.forEach(([x, z], i) => add(new Npc(scene, pedestrianSpec(i), 'ped', new Vector3(x, 0.18, z), Math.random() * 6)));
  // Bhaskar's goons: a pool reused by every mission
  const pool: Npc[] = Array.from({ length: 8 }, (_, i) => {
    const n = add(new Npc(scene, goonSpec(i), 'goon', new Vector3(0, -50, 0)));
    n.body.setEnabled(false);
    return n;
  });
  const active = new Set<Npc>(npcs.filter((n) => !pool.includes(n)));

  // soft blob shadows under every NPC (one instanced disc), real shadows for Arjun and the cars
  const blobTex = new DynamicTexture('blob', { width: 64, height: 64 }, scene, false);
  const bctx = blobTex.getContext() as unknown as CanvasRenderingContext2D;
  const rg = bctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  rg.addColorStop(0, 'rgba(0,0,0,0.55)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  bctx.fillStyle = rg;
  bctx.fillRect(0, 0, 64, 64);
  blobTex.update();
  blobTex.hasAlpha = true;
  const blobMat = new StandardMaterial('blobMat', scene);
  blobMat.diffuseTexture = blobTex;
  blobMat.useAlphaFromDiffuseTexture = true;
  blobMat.disableLighting = true;
  blobMat.emissiveColor = Color3.Black();
  blobMat.zOffset = -2;
  const blobSrc = CreatePlane('blob', { size: 1.1 }, scene);
  blobSrc.rotation.x = Math.PI / 2;
  blobSrc.material = blobMat;
  blobSrc.isPickable = false;
  blobSrc.position.y = -100;
  const blobs = new Map<Npc, Mesh | ReturnType<Mesh['createInstance']>>();
  for (const n of npcs) blobs.set(n, blobSrc.createInstance('blob'));

  const shadows = new ShadowGenerator(1024, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.bias = 0.002;
  sun.autoCalcShadowZBounds = true;
  for (const mesh of [...player.meshes, ...taxi.meshes, ...parked.meshes]) shadows.addShadowCaster(mesh, false);
  for (const m of city.shadowReceivers) m.receiveShadows = true;

  // objective beacon: a tall soft column of light
  const beacon = CreatePlane('beacon', { width: 1.6, height: 40 }, scene);
  const beaconMat = new StandardMaterial('beaconMat', scene);
  beaconMat.emissiveColor = Color3.FromHexString('#f5b53d');
  beaconMat.disableLighting = true;
  beaconMat.alpha = 0.28;
  beaconMat.backFaceCulling = false;
  beaconMat.fogEnabled = false;
  beacon.material = beaconMat;
  beacon.billboardMode = Mesh.BILLBOARDMODE_Y;
  beacon.isPickable = false;

  const camera = new FreeCamera('cam', new Vector3(-8, 3, -52), scene);
  camera.minZ = 0.3; // 0.1 cost depth precision far away: posters and signs flickered at range
  camera.maxZ = 1200;
  camera.fov = 1.0;
  camera.inputs.clear();
  let camYaw = 0;
  let camPitch = 0.22;
  let camDist = 4.6;
  let lastLook = 0;
  const camRay = new PhysicsRaycastResult();

  // ── UI
  let lang: 'bn' | 'en' = (localStorage.getItem('bg-lang') as 'bn' | 'en') || 'bn';
  const tr = (l: L) => l[lang];
  const $ = (id: string) => document.getElementById(id)!;
  const BTN: Record<string, L> = {
    bPunch: { bn: 'ঘুসি', en: 'Punch' }, bBlock: { bn: 'ঠেকাও', en: 'Block' }, bJump: { bn: 'লাফ', en: 'Jump' },
    bCar: { bn: 'গাড়ি', en: 'Car' }, bRun: { bn: 'দৌড়', en: 'Run' }, bCrouch: { bn: 'ঝোঁকো', en: 'Crouch' },
  };
  const KEYS: L = { bn: 'WASD চলো · মাউস দেখো (ক্লিক) · F/বাঁ-ক্লিক ঘুসি · Q/ডান-ক্লিক ঠেকাও · Space লাফ · C ঝোঁকো · Shift দৌড় · E গাড়ি · Enter এগোও', en: 'WASD move · mouse look (click) · F/left click punch · Q/right click block · Space jump · C crouch · Shift run · E car · Enter next' };
  const applyLang = () => {
    for (const [id, l] of Object.entries(BTN)) $(id).textContent = tr(l);
    $('keys').textContent = tr(KEYS);
    $('bLang').textContent = lang === 'bn' ? 'EN' : 'বাং';
    document.documentElement.lang = lang;
    if (dialog) showLine();
  };
  $('bLang').addEventListener('pointerdown', (e) => { e.preventDefault(); lang = lang === 'bn' ? 'en' : 'bn'; localStorage.setItem('bg-lang', lang); applyLang(); });

  let dialog: { lines: Line[]; i: number; then?: () => void } | null = null;
  const showLine = () => {
    const ln = dialog!.lines[dialog!.i];
    $('who').textContent = tr(ln.who) + (ln.phone ? (lang === 'bn' ? ' · ফোনে' : ' · on the phone') : '');
    $('line').textContent = tr(ln.text);
    $('next').textContent = lang === 'bn' ? '▶ ছুঁয়ে বা Enter চেপে এগোও' : '▶ tap or press Enter';
  };
  let cardTimer = 0;
  const card = (title: L, sub: L, ms = 2600) => {
    const el = $('card');
    el.querySelector('h1')!.textContent = tr(title);
    el.querySelector('p')!.textContent = tr(sub);
    el.style.display = 'grid';
    cardTimer = ms / 1000;
  };
  let hintText: L | null = null;
  let timer: number | null = null;
  let boss: Npc | null = null;

  // ── story runner
  let missionIdx = 0;
  let riyaInCar = false;
  const stats = { knockouts: 0, started: performance.now() };
  let goonsOut: Npc[] = [];
  const game: Game = {
    player, taxi,
    get driving() { return driving; },
    cast,
    spawnGoons(points, hostile) {
      game.clearGoons();
      goonsOut = points.map((p, i) => {
        const n = pool[i];
        n.revive(p);
        n.home = p.clone();
        n.hostile = hostile;
        n.body.setEnabled(true);
        active.add(n);
        return n;
      });
      return goonsOut;
    },
    clearGoons() {
      for (const n of goonsOut) { n.body.setEnabled(false); n.hostile = false; n.feet.set(0, -50, 0); active.delete(n); }
      goonsOut = [];
    },
    say(lines, then) {
      dialog = { lines, i: 0, then };
      $('dialog').style.display = 'block';
      document.body.classList.add('talking');
      showLine();
    },
    card,
    hint(t) { hintText = t; },
    setTimer(s) { timer = s; },
    get timeLeft() { return timer; },
    bossBar(n) { boss = n; $('boss').style.display = n ? 'block' : 'none'; if (n) $('bossName').textContent = tr({ bn: 'ভাস্কর', en: 'Bhaskar' }); },
    teleportPlayer(at, yaw = 0) {
      if (driving) leaveCar();
      player.revive();
      player.teleport(at);
      player.yaw = yaw;
      camYaw = yaw;
    },
    get riyaInCar() { return riyaInCar; },
    set riyaInCar(v: boolean) { riyaInCar = v; },
    stats,
  };
  let chapterDone = false;
  const startMission = (retry: boolean) => {
    const m = MISSIONS[missionIdx];
    card({ bn: m.title.bn, en: m.title.en }, retry ? { bn: 'আবার চেষ্টা', en: 'Try again' } : { bn: `মিশন ${bn(missionIdx + 1)}/${bn(MISSIONS.length)}`, en: `Mission ${missionIdx + 1}/${MISSIONS.length}` });
    m.start(game, retry);
  };
  const failMission = (why: L) => {
    if (dialog) return;
    game.bossBar(null);
    timer = null;
    card({ bn: 'হেরে গেলে', en: 'You lost' }, why, 2400);
    failPending = 1.2;
  };
  let failPending = 0;

  // ── combat glue
  let heat = 0;
  let heatCalm = 0;
  let alarmT = 0;
  let alarmAt: Vector3 | null = null;
  let combo = 0;
  let comboT = 0;
  let lastHurtT = 0;
  const playerFighter: Fighter & { yaw: number } = {
    team: 'player',
    get feet() { return player.feet; },
    get knockedOut() { return player.knockedOut; },
    get yaw() { return player.yaw; },
    hurt(amount, from) {
      if (driving) return 0;
      lastHurtT = 0;
      alarmT = 4;
      alarmAt = player.feet.clone();
      return player.hurt(amount, from);
    },
  };
  const world: World = {
    player: playerFighter,
    fighters: [],
    cars,
    alarm: null,
    heat: 0,
    onHit(_attacker, victim) {
      // running people over: bystanders and police bring the police down on you
      if (victim.role === 'ped' || victim.role === 'police') { heat = 1; heatCalm = 0; }
      if (victim.knockedOut && victim.role === 'goon') stats.knockouts++;
    },
  };

  let driving: Car | null = null;
  const leaveCar = () => {
    if (!driving) return;
    driving.occupied = false;
    player.teleport(driving.exitPoint);
    player.setVisible(true);
    driving = null;
    document.body.classList.remove('driving');
  };
  setupInput(canvas);
  applyLang();

  // Physics-rate work: car forces before the step, everything else after it
  scene.onBeforePhysicsObservable.add(() => {
    const dt = STEP;
    const talk = !!dialog;
    for (const car of cars) car.step(dt, car === driving && !talk ? input.moveY : 0, car === driving && !talk ? input.moveX : 0, car === driving && talk);
  });

  scene.onAfterPhysicsObservable.add(() => {
    const dt = STEP;
    pollInput();

    if (dialog) {
      // any action button moves the conversation on
      if (consume('advance') || consume('jump') || consume('punch') || consume('car')) {
        dialog.i++;
        if (dialog.i >= dialog.lines.length) {
          const then = dialog.then;
          dialog = null;
          $('dialog').style.display = 'none';
          document.body.classList.remove('talking');
          then?.();
        } else showLine();
      }
      consume('crouch');
    }
    const talking = !!dialog;

    if (!talking && consume('car')) {
      if (driving) leaveCar();
      else {
        const near = cars.find((c) => Vector3.Distance(c.position, player.feet) < 3.6);
        if (near && !player.knockedOut) {
          driving = near;
          near.occupied = true;
          player.setVisible(false);
          camYaw = near.yaw;
          document.body.classList.add('driving');
        }
      }
    }

    if (!driving) {
      if (!talking && consume('crouch')) player.toggleCrouch();
      if (!talking && consume('jump')) player.jump();
      if (!talking && consume('punch')) {
        comboT = comboT > 0 ? comboT : 0;
        player.punch();
      }
      player.blocking = !talking && input.block && !player.knockedOut;
      player.update(dt, talking ? 0 : input.moveX, talking ? 0 : input.moveY, input.run, camYaw);
      // a landed punch hits whoever stands in front, the third quick punch in a row hits hard
      if (player.punchLanded) {
        combo = comboT > 0 ? combo + 1 : 1;
        comboT = 0.9;
        const heavy = combo >= 3;
        if (heavy) combo = 0;
        const fwd = new Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
        for (const n of active) {
          if (n.knockedOut) continue;
          const to = n.feet.subtract(player.feet);
          to.y = 0;
          const d = to.length();
          if (d > 1.55 || (d > 0.2 && Vector3.Dot(to.scale(1 / d), fwd) < 0.45)) continue;
          n.hurt(heavy ? 34 : 17, player.feet);
          if (heavy) n.feet.addInPlace(fwd.scale(0.6));
          if (n.role === 'goon' || n.role === 'boss') { n.hostile = n.hostile || n.role === 'goon'; if (n.knockedOut) stats.knockouts++; }
          if (n.role === 'ped' || n.role === 'police' || n.role === 'cast') { heat = 1; heatCalm = 0; }
          alarmT = 4;
          alarmAt = player.feet.clone();
        }
      }
      comboT = Math.max(0, comboT - dt);
    } else {
      consume('crouch');
      consume('jump');
      consume('punch');
      player.teleport(driving.position.add(new Vector3(0, 2.5, 0))); // ride along above the car so distance checks follow it
    }
    for (const car of cars) car.updateVisuals(dt);

    // NPCs: update the ones near the camera, hide the far ones
    world.fighters = [playerFighter, ...active];
    alarmT = Math.max(0, alarmT - dt);
    world.alarm = alarmT > 0 ? alarmAt : null;
    world.heat = heat;
    for (const n of npcs) {
      const blob = blobs.get(n)!;
      let on = active.has(n) && Vector3.DistanceSquared(n.feet, camera.position) < 75 * 75;
      if (n === cast.bhaskar && missionIdx !== MISSIONS.length - 1) on = false; // he only shows up at the godown
      const visible = on && !(n === cast.riya && riyaInCar);
      if (n.body.root.isEnabled() !== visible) n.body.setEnabled(visible);
      if (!on) { blob.position.y = -100; continue; }
      if (!(n === cast.riya && riyaInCar)) n.update(dt, world);
      blob.position.set(n.feet.x, n.feet.y + 0.02, n.feet.z);
    }
    if (riyaInCar) cast.riya.feet.copyFrom(game.taxi.position);

    // police heat: fades once you are well away from any officer
    if (heat > 0) {
      const copNear = npcs.some((n) => n.role === 'police' && !n.knockedOut && Vector3.Distance(n.feet, player.feet) < 30);
      heatCalm = copNear ? 0 : heatCalm + dt;
      if (heatCalm > 12) heat = 0;
    }

    // health comes back slowly when nobody is hitting you
    lastHurtT += dt;
    if (!player.knockedOut && lastHurtT > 4) player.health = Math.min(100, player.health + 6 * dt);

    // river: fall in and you wash up on the nearest bank
    if (player.feet.y < WATER_Y - 0.3 && !driving) {
      player.teleport(new Vector3(-8, 0.4, player.feet.z < (RIVER_S + RIVER_N) / 2 ? BRIDGE_S - 6 : RIVER_N + 10));
      card({ bn: 'গঙ্গায় পড়ে গেলে!', en: 'You fell in the Hooghly!' }, { bn: 'পাড়ে উঠে এলে', en: 'You climbed out on the bank' }, 1800);
    }
    for (const car of cars) if (car.position.y < WATER_Y - 0.5) {
      if (car === driving) leaveCar();
      car.reset(new Vector3(3, 1, car.position.z < 250 ? BRIDGE_S - 8 : RIVER_N + 14), car.position.z < 250 ? 0 : Math.PI);
    }

    // story
    if (cardTimer > 0) { cardTimer -= dt; if (cardTimer <= 0) $('card').style.display = 'none'; }
    if (failPending > 0) {
      failPending -= dt;
      if (failPending <= 0) { heat = 0; player.revive(); startMission(true); }
    } else if (!chapterDone) {
      if (timer !== null && !talking) {
        timer -= dt;
        if (timer <= 0) failMission({ bn: 'সময় শেষ, ভাস্করের লোকেরা রিয়াকে ধরে ফেলল', en: "Time's up: Bhaskar's men caught Riya" });
      }
      if (player.knockedOut && !talking) failMission(heat > 0 ? { bn: 'পুলিশ তোমায় ধরে ফেলল', en: 'The police got you' } : { bn: 'গুন্ডারা তোমায় কাবু করল', en: 'The goons beat you' });
      else if (MISSIONS[missionIdx].update(game, dt) === 'done') {
        missionIdx++;
        if (missionIdx >= MISSIONS.length) {
          chapterDone = true;
          missionIdx = MISSIONS.length - 1;
          const mins = Math.round((performance.now() - stats.started) / 60000);
          card({ bn: 'অধ্যায় শেষ', en: 'Chapter complete' }, { bn: `${bn(mins)} মিনিট · ${bn(stats.knockouts)} জন কাবু · দ্বিতীয় অধ্যায় আসছে…`, en: `${mins} min · ${stats.knockouts} knocked out · Chapter Two is coming…` }, 7000);
        } else startMission(false);
      }
    }

    // Dev test hook: a script can take over the camera for close-up shots
    if ((window as unknown as { __freeCam?: boolean }).__freeCam) return;
    // Third-person camera: free look, eases back behind the car when you stop looking
    const [lx, ly] = consumeLook();
    if (lx || ly) lastLook = performance.now();
    camYaw += lx * 0.0042;
    camPitch = Math.max(-0.35, Math.min(1.1, camPitch + ly * 0.0035));
    if (driving && performance.now() - lastLook > 1200 && Math.abs(driving.speed) > 2) {
      let d = driving.yaw - camYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      camYaw += d * Math.min(1, dt * 2.5);
    }
    const target = driving ? driving.position.add(new Vector3(0, 1.3, 0)) : player.feet.add(new Vector3(0, player.crouched ? 1.15 : 1.55, 0));
    const wantDist = driving ? 7.5 : player.crouched ? 3.6 : 4.6;
    camDist += (wantDist - camDist) * Math.min(1, dt * 4);
    const look = new Vector3(Math.sin(camYaw) * Math.cos(camPitch), -Math.sin(camPitch), Math.cos(camYaw) * Math.cos(camPitch));
    const side = driving ? Vector3.Zero() : new Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw)).scale(0.55);
    let want = target.add(side).subtract(look.scale(camDist));
    physics.raycastToRef(target, want, camRay, driving ? { ignoreBody: driving.aggregate.body } : undefined);
    if (camRay.hasHit) want = Vector3.Lerp(target, camRay.hitPointWorld, 0.9);
    camera.position = Vector3.Lerp(camera.position, want, Math.min(1, dt * 14));
    camera.setTarget(target.add(side).add(look.scale(4)));
  });

  let quality = 3;
  let slowFor = 0;
  const loadedAt = performance.now();

  // HUD: objective, health, heat, arrow to the goal, boss bar, timer (refreshed 8 times a second)
  let hudT = 0;
  scene.onAfterRenderObservable.add(() => {
    const dtMs = engine.getDeltaTime();
    city.update(dtMs / 1000);
    hudT += dtMs;
    if (hudT < 125) return;
    hudT = 0;
    const m = MISSIONS[missionIdx];
    const where = driving ? driving.position : player.feet;
    $('place').textContent = tr(districtAt(where));
    $('obj').textContent = chapterDone ? tr({ bn: 'অধ্যায় শেষ · শহর ঘুরে দেখো', en: 'Chapter complete · explore the city' }) : tr(m.objective(game));
    ($('bar').firstElementChild as HTMLElement).style.width = `${player.health}%`;
    const heatEl = $('heat');
    heatEl.style.display = heat > 0 ? 'block' : 'none';
    heatEl.textContent = tr({ bn: '★ পুলিশ তাড়া করছে! দূরে পালাও', en: '★ The police are after you! Get away' });
    const hint = $('hint');
    hint.style.display = hintText && !dialog ? 'block' : 'none';
    if (hintText) hint.textContent = tr(hintText);
    if (boss) ($('boss').querySelector('i') as HTMLElement).style.width = `${(boss.health / boss.maxHealth) * 100}%`;
    const fps = engine.getFps();
    $('fps').textContent = `FPS ${bn(fps.toFixed(0))} · ${bn(scene.getActiveMeshes().length)}`;
    // automatic quality: if the phone can't hold ~40 fps, drop the glow, then shadows, then resolution
    if (performance.now() - loadedAt > 6000) {
      slowFor = fps < 40 ? slowFor + 0.125 : 0;
      if (slowFor > 3 && quality > 0) {
        quality--;
        slowFor = 0;
        if (quality === 2) glow.isEnabled = false;
        else if (quality === 1) sun.shadowEnabled = false;
        else engine.setHardwareScalingLevel(1);
      }
    }
    // arrow to the objective, relative to the camera heading
    const tgt = chapterDone ? null : m.target(game);
    const arrow = $('arrow');
    if (tgt && !dialog) {
      const dx = tgt.x - where.x;
      const dz = tgt.z - where.z;
      const dist = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz) - camYaw;
      arrow.style.display = 'block';
      (arrow.firstElementChild as HTMLElement).style.transform = `rotate(${ang}rad)`;
      $('dist').textContent = lang === 'bn' ? `${bn(Math.round(dist))} মি` : `${Math.round(dist)} m`;
      beacon.setEnabled(dist > 20); // far goals get a light column; close ones (fights, people) only the arrow
      beacon.position.set(tgt.x, 20, tgt.z);
    } else {
      arrow.style.display = 'none';
      beacon.setEnabled(false);
    }
  });

  if (import.meta.env.DEV) Object.assign(window, { __proto: { scene, engine, player, cars, npcs, cast, game, Vector3, camera, get driving() { return driving; }, get mission() { return missionIdx; }, set mission(v: number) { missionIdx = v; startMission(true); } } });

  document.getElementById('loading')!.remove();
  card(CHAPTER.title, CHAPTER.sub, 3200);
  setTimeout(() => startMission(false), 3300);
  engine.runRenderLoop(() => scene.render());
  window.addEventListener('resize', () => engine.resize());
}

main().catch((e) => {
  document.getElementById('loading')!.textContent = `লোড হল না: ${String(e)}`;
  console.error(e);
});
