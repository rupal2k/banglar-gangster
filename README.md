# Banglar Gangster (বাংলার গ্যাংস্টার)

An open-world action game in the browser, set on the streets of Kolkata. Walk, fight and ride rickshaws, yellow taxis, bikes, planes and helicopters across a 12-mission story. A tram runs down the middle of one road, and the game is in Bangla with an English switch.

Built with React, Three.js and Vite. It started from [royshambo6/Open-world-crime](https://github.com/royshambo6/Open-world-crime).

## Run it

```sh
npm install --legacy-peer-deps
npm run dev        # http://localhost:3000
npm run build      # production build in dist/
```

Every push to `main` builds an Android debug APK in GitHub Actions (artifact `Banglar-Gangster-APK`).

## Where things are

- `src/game/engine.ts`: game loop, player, combat, camera
- `src/game/world.ts`: city layout, sky and lights
- `src/game/kolkata.ts`: shop signs, electric wires, bunting, the tram
- `src/game/models.ts`: people and vehicles (cycle-rickshaw, yellow taxi)
- `src/game/missions.ts`, `sideMissions.ts`: story and side missions
- `src/i18n.ts`: Bangla text. `t('English text')` returns the Bangla when Bangla is on.
