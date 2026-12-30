# Doom Wants a Banana Split: 3D recreation

A full 3D rebuild of the reel, 2:21 long at 1.2x speed, 1080x1920, with captions and cleaned audio.
Every frame is drawn in code (Three.js) with a real physics engine (Rapier). No footage from the original is used, only its audio.

## Render it on your computer

1. Install **Node.js 20 or newer** (the LTS version) from https://nodejs.org
2. Unzip the project and open a terminal in this folder.
   - Windows: open the folder, click the address bar, type `cmd`, press Enter.
   - Mac: right-click the folder, then New Terminal at Folder.
3. Install the parts it needs (once; this downloads a copy of Chrome and FFmpeg):
   ```
   npm install
   ```
4. Watch it first if you like. It opens in your browser, with a bar to scrub:
   ```
   npm run preview
   ```
5. Render the final video:
   ```
   npm run render
   ```

Your video is saved as `out/doom-banana-split.mp4`.

The first lines printed show which GPU is used. If it says "SwiftShader" it is drawing on the CPU and will be very slow: update your graphics driver, and on a laptop plug in the charger.
If you stop halfway, run `npm run render -- --resume` and it carries on from the last finished shot.

### Options

| Command | What you get |
| --- | --- |
| `npm run draft` | quick 540x960 check |
| `npm run render -- --fps 60` | 60 fps, twice the render time |
| `npm run render -- --width 1440` | 1440x2560 |
| `npm run render -- --workers 2` | two shots at once, for a strong GPU |
| `npm run render -- --from 60 --to 75` | only that part, in final-video seconds |
| `npm test` | checks the physics engine against textbook formulas |

## The physics

Simulation runs in final playback time, so things fall at 9.81 m/s² in the sped-up video and not 20% too fast. It steps 240 times a second, and restarts at every cut.

| What you see | How it is simulated |
| --- | --- |
| Cherries, sprinkles, nuts, banana slices, slam debris | rigid bodies (Rapier) with mass, friction, bounce and spin |
| Doom's cape | cloth: point masses, stretch limits, gravity, wind, body collision |
| Doom's tunic | seven hinged panels with spring and damping, blended across the cloth |
| Chain and necklace | rope with fixed-length links that hangs as a catenary |
| Closed sign | damped pendulum, solved with 4th-order Runge-Kutta |
| Banana toss | a ballistic throw: launch speed solved so it lands in the hand |
| Arms and heads | mass-spring-damper followers, so they overshoot and settle |

Gestures and expressions are animated by hand, not simulated.

## Audio

`assets/audio.wav` is the reel's own sound, sped up 1.2x with the pitch kept. It is already finished, so you don't need to do anything here.

The voices were split from everything else with a neural voice separator, then mixed back with the background turned down 20 dB under speech and 5 dB between lines. The song is left as it was. To rebuild it (needs Python, and FFmpeg with rubberband on your PATH):
```
pip install onnxruntime numpy scipy soundfile
python tools/separate_voice.py recording.mp4 vocals.wav
python tools/clean_audio.py recording.mp4 --vocals vocals.wav
```

The audio is not in the git repository because the repository is public and the sound belongs to its creator. It is in the project zip.

## Credit

Original reel: `_elsewherestudios` on Instagram. Doctor Doom and Thanos are Marvel characters. This is a fan recreation: ask the creator and credit them before you post it. The sung part may trigger a copyright claim.
