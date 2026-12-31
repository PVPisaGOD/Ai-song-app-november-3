# The Midnight Lamp

An original 53-second vertical short (9:16). The lamp dies at a lighthouse ice cream parlour on the night of Lord Mothwick's party, and the only other light around is attached to Admiral Glimm.

Characters, sets, story, voices, music and effects were all made in code for this project.

## Render it on your computer

Needs [Node.js](https://nodejs.org) 20 or newer.

    npm install
    npm run draft      # quick 540x960 check
    npm run render     # 1080x1920, 30 fps -> out/midnight-lamp.mp4
    npm run preview    # watch and scrub in your browser

Options go after `--`, for example `npm run render -- --fps 60 --workers 2` or `--from 36 --to 42`.

## Physics

- **Sundae:** 12 rigid scoops plus a cherry (Rapier). They fall under 9.81 m/s2, stack by friction, and three wind gusts knock the tower over onto Glimm.
- **Sea:** seven deep-water waves, each following the real dispersion relation w2 = g k.
- **Wings:** hinged strips joined by torsion springs with air damping, driven at the shoulder.
- **Lure:** a sprung stalk with the lamp hanging from it as a pendulum.
- **Antennae, bunting, dock ropes, necklace, hanging bulb:** damped springs, ropes and a pendulum.

`npm test` checks the physics engine against theory.

## Change things

- `src/shots.js`: the 12 shots, cameras and acting
- `src/critters.js`, `src/people.js`: the characters
- `src/places.js`: sets and the sundae
- `tools/make_sound.py`: lines, voices, music and effects (Python with numpy, scipy and soundfile). Run `npm run impacts` first if you change the sundae, so the splats stay in sync, then `npm run sound`.
