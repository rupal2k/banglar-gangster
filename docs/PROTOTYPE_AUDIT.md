# Babylon prototype: gameplay audit (2026-12-03)

Scope: the Babylon.js prototype on branch `babylon-prototype` (`proto.html`, `src/proto/`), played on desktop
(headless browser, scripted) and on the Samsung S21 FE (APK, 2026-12-03 first build).

## What the first prototype had

A single College Street crossing with box people, one taxi you could drive, walk/run/jump/crouch. It ran at 60 FPS
on the S21 FE and was playable, but there was nothing to do: no goal, no other people, no fights, no reason to drive.

## Findings and what changed

| # | Finding | Severity | Change |
|---|---------|----------|--------|
| 1 | No goal or story: nothing to do after a minute | High | Chapter One "তোলা" (Tola): 7 missions across the map, Bangla/English dialogue, title cards, chapter-complete screen |
| 2 | Empty streets | High | 18 bystanders who stroll pavements and flee fights, 5 police (traffic podium, bridge checkpoint, station), goons, the 5 story characters |
| 3 | No combat, though the concept art is built around street fights and a boss fight | High | Punch (F / left click / button), block (Q / right click / hold button), third quick punch is a heavy blow; goons wind up visibly before hitting, circle, keep apart; Bhaskar guards about half of the punches; boss health bar |
| 4 | No consequence system | Medium | Hitting or running over bystanders or police brings the police after you; heat fades once you are 30 m clear of officers for 12 s |
| 5 | Driving had no purpose | Medium | Missions need the taxi (long distances, Riya pickup, a timed bridge run past a goon roadblock); a staggered police barricade before the bridge makes you weave |
| 6 | Only one district | Medium | College Street, Burrabazar (with a market lane), Howrah Bridge over the river, Howrah station, ghat and godowns |
| 7 | No wayfinding | Medium | Direction arrow with distance, light column over far goals, current district name in the HUD |
| 8 | Dying or failing had no handling | Medium | Knocked out, arrested or out of time: "You lost" card, the mission restarts at its own checkpoint; health regenerates after 4 s without damage |
| 9 | Falling off the map | Low | The river and the bridge have railings; if you still fall in the Hooghly you wash up on the nearest bank, cars too |
| 10 | Performance risk from many more meshes | Medium | Static city merged per material in 60 m chunks; people built from at most 2 draw calls per body part (vertex colours); NPCs beyond 75 m hidden and not simulated; blob shadows for NPCs; automatic quality drop (glow, then shadows, then resolution) below about 40 FPS |
| 11 | Touch layout had only 4 buttons | Medium | Punch (largest, bottom-right corner), block, jump, car, run, crouch; fight buttons hide while driving; tap the dialogue box to continue |
| 12 | Language | Low | EN/বাং toggle (remembered); all dialogue, objectives, hints and buttons in both |

## Bugs found by the scripted playthrough (all fixed)

- Every conversation replayed and every other mission was skipped (the dialogue's "done" callback reset the talk flag in the same frame).
- Bhaskar was excluded from the active NPC list, so he never fought.
- Joy and the police would chase enemies across the whole map (now 25 m and 50 m).
- Lit windows and the station clock bloomed into white sheets (excluded from the glow layer).
- Missing `InstancedMesh` side-effect import stopped the page loading.

## Still open

- Real frame rate on the phone with the bigger city (the last measured build was the small one: 60 FPS).
- Melee weapons (pipegun, peto) from the main game are not ported to the prototype yet.
- No traffic cars, rickshaws or trams in the prototype yet.
- No saving: the chapter restarts on every launch.
- 3D models are code-built stand-ins for the concept art.
