# Local verification

The following clips stay in `../verify/` for local testing only. Neither clip ships with the app.

| Mode | Local file | Source | License |
| --- | --- | --- | --- |
| Talk Scan | `pexels_talking_8814086.mp4` (1920×1080, 14.12 s) | [Pexels 8814086](https://www.pexels.com/video/8814086/) | [Pexels License](https://www.pexels.com/license/), free to use |
| Radar Scan | `pexels_street_32724916.mp4` (3840×2160, 14.40 s) | [Pexels 32724916](https://www.pexels.com/video/busy-city-street-with-pedestrians-walking-32724916/) | [Pexels License](https://www.pexels.com/license/), free to use |

The old `interview_sample.mp4` was a pan and zoom over a still photo. It cannot verify speech movement or blinks. The street sample replaces a screen recording with baked-in overlays.

## Checks

From the app directory, run the tests and start the local server.

```sh
node --test
for f in src/*.js; do node --check "$f"; done
npm start
```

With Chrome and Playwright Core installed, run these commands in another terminal. Live modes need network access to load their models. Frames stay in the browser.

```sh
node scripts/verify-live.cjs fonts
node scripts/verify-live.cjs talk
node scripts/verify-live.cjs radar
```

- Inspect `../verify/mono.png` for SIMULATED and MIMI at 34 px. Each weight (500 then 700) has a DOM row and a canvas row. Check the center vertex of each M.
- Talk must reach live MediaPipe tracking and both counters must advance before recording. Check that the mesh and lip outline follow the face on the letterboxed image. The script checks for decreasing totals through REC and a playback loop. Opening a new source starts fresh counts.
- Radar must reach live COCO-SSD tracking with a positive pedestrian count. Check that only the app's own brackets and labels appear over the street.
- Review `../verify/live_talk.png`, `../verify/live_radar.png` and their corresponding WebM exports for PARODY / SIMULATED labels. Scores are fictional.

## Verification limits for this update

Local checks covered both clip headers with ffprobe, both replacement font weights with FreeType, and the Node tests and syntax checks. The sandbox blocked Chrome startup and access to model hosts. Browser rendering, real landmark values, tracking and REC exports remain unverified here. Earlier captures do not establish results for these clips.
