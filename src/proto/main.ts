import {
  Color3, Color4, DirectionalLight, DynamicTexture, Engine, FreeCamera, GlowLayer, HavokPlugin, HemisphericLight,
  MeshBuilder, PhysicsEngineV2, PhysicsRaycastResult, Scene, ShadowGenerator, StandardMaterial, Vector3,
} from '@babylonjs/core';
import HavokPhysics from '@babylonjs/havok';
import havokWasmUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url';
import '../fonts.css';
import { buildCity } from './city';
import { Player } from './player';
import { Car } from './car';
import { consume, consumeLook, input, pollInput, setupInput } from './input';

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

  const hk = await HavokPhysics({ locateFile: () => havokWasmUrl });
  // Fixed 60 Hz steps: stable springs and the same handling at any frame rate
  scene.enablePhysics(new Vector3(0, -9.81, 0), new HavokPlugin(false, hk));
  const STEP = 1 / 60;
  (scene.getPhysicsEngine() as PhysicsEngineV2).setTimeStep(STEP);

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
  const sky = MeshBuilder.CreateSphere('sky', { diameter: 1600, segments: 12, sideOrientation: 1 }, scene);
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
  // Low sun behind the bridge, so the wet road glints toward the camera
  const sun = new DirectionalLight('sun', new Vector3(-0.25, -0.42, -1).normalize(), scene);
  sun.position = new Vector3(20, 40, 60);
  sun.intensity = 1.5;
  sun.diffuse = Color3.FromHexString('#ffb27a');
  sun.specular = Color3.FromHexString('#ffd2a0');

  const glow = new GlowLayer('glow', scene, { blurKernelSize: 32, mainTextureRatio: 0.35 });
  glow.intensity = 0.55;

  const city = buildCity(scene);
  for (const m of city.shadowReceivers) m.receiveShadows = true;

  const player = new Player(scene, new Vector3(-3.5, 0.2, -30));
  const taxi = new Car(scene, new Vector3(3, 1.0, -24), 0);
  const parked = new Car(scene, new Vector3(-4.2, 1.0, 14), Math.PI);
  const cars = [taxi, parked];

  const shadows = new ShadowGenerator(1024, sun);
  shadows.usePercentageCloserFiltering = true;
  shadows.bias = 0.002;
  sun.autoCalcShadowZBounds = true;
  for (const mesh of [...player.meshes, ...taxi.meshes, ...parked.meshes]) shadows.addShadowCaster(mesh, false);

  const camera = new FreeCamera('cam', new Vector3(0, 3, -36), scene);
  camera.minZ = 0.1;
  camera.maxZ = 2000;
  camera.fov = 1.0;
  camera.inputs.clear();
  let camYaw = 0;
  let camPitch = 0.22;
  let camDist = 4.6;
  let lastLook = 0;
  const camRay = new PhysicsRaycastResult();

  let driving: Car | null = null;
  setupInput(canvas);

  // Physics-rate work: car forces before the step, character after it
  scene.onBeforePhysicsObservable.add(() => {
    const dt = STEP;
    for (const car of cars) car.step(dt, car === driving ? input.moveY : 0, car === driving ? input.moveX : 0, false);
  });

  scene.onAfterPhysicsObservable.add(() => {
    const dt = STEP;
    pollInput();

    if (consume('car')) {
      if (driving) {
        driving.occupied = false;
        player.teleport(driving.exitPoint);
        player.setVisible(true);
        driving = null;
      } else {
        const near = cars.find((c) => Vector3.Distance(c.position, player.feet) < 3.6);
        if (near) {
          driving = near;
          near.occupied = true;
          player.setVisible(false);
          camYaw = near.yaw;
        }
      }
    }

    if (!driving) {
      if (consume('crouch')) player.toggleCrouch();
      if (consume('jump')) player.jump();
      player.update(dt, input.moveX, input.moveY, input.run, camYaw);
    } else {
      consume('crouch');
      consume('jump');
    }
    for (const car of cars) car.updateVisuals(dt);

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
    // shoulder offset when on foot
    const side = driving ? Vector3.Zero() : new Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw)).scale(0.55);
    let want = target.add(side).subtract(look.scale(camDist));
    (scene.getPhysicsEngine() as PhysicsEngineV2).raycastToRef(target, want, camRay, driving ? { ignoreBody: driving.aggregate.body } : undefined);
    if (camRay.hasHit) want = Vector3.Lerp(target, camRay.hitPointWorld, 0.9);
    camera.position = Vector3.Lerp(camera.position, want, Math.min(1, dt * 14));
    camera.setTarget(target.add(side).add(look.scale(4)));
  });

  // HUD
  const hud = document.getElementById('hud')!;
  const bn = (v: number | string) => String(v).replace(/[0-9]/g, (d) => '০১২৩৪৫৬৭৮৯'[+d]);
  let hudT = 0;
  scene.onAfterRenderObservable.add(() => {
    hudT += engine.getDeltaTime();
    if (hudT < 250) return;
    hudT = 0;
    const near = !driving && cars.some((c) => Vector3.Distance(c.position, player.feet) < 3.6);
    hud.innerHTML =
      `<b>বাংলার গ্যাংস্টার</b> · Babylon প্রোটোটাইপ<br>` +
      `FPS ${bn(engine.getFps().toFixed(0))} · মেশ ${bn(scene.getActiveMeshes().length)}<br>` +
      (driving ? `ট্যাক্সি · ${bn(Math.round(Math.abs(driving.speed) * 3.6))} কিমি/ঘণ্টা` : player.crouched ? 'ঝুঁকে আছ' : near ? 'E / গাড়ি: ট্যাক্সিতে ওঠো' : 'পায়ে হেঁটে');
  });

  if (import.meta.env.DEV) Object.assign(window, { __proto: { scene, engine, player, cars, Vector3, get driving() { return driving; } } });

  document.getElementById('loading')!.remove();
  engine.runRenderLoop(() => scene.render());
  window.addEventListener('resize', () => engine.resize());
}

main().catch((e) => {
  document.getElementById('loading')!.textContent = `লোড হল না: ${String(e)}`;
  console.error(e);
});
