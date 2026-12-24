# Browser checks

`node --test` covers scoring, tracking and timing. These scripts cover what needs a browser. They start their own server.

## Set up

Install `playwright-core` outside this repository, so the app stays free of dependencies.

```sh
mkdir -p ~/gdd-tools && npm install --prefix ~/gdd-tools playwright-core
export PLAYWRIGHT_CORE=~/gdd-tools/node_modules/playwright-core
```

The scripts use installed Chrome. To use another Chromium, set `CHROME_PATH` to its executable. `CHROME_ARGS` adds browser flags, for example to turn on the GPU in headless mode. Files go to `../verify/`, which git ignores, or to `VERIFY_OUT`.

## Demo check: no camera, network or video

```sh
node scripts/verify-live.cjs demo
```

It fails on a page error or a request to another site. It checks that:

- Radar counts people, and the Talk demo plays by itself and records a clip
- a known bio gets its score, and the share dialog builds a 1600 px wide image
- the bio link restores the same text on a 390 px screen, where no mode overflows
- the `#talk` link opens with the parody badge in view

Then look at the `demo_*` files. The script can't tell whether a joke is legible or whether "Parody / Simulated" is visible in the clip.

## Live check: your own footage

These download the tracking models, so they need a connection. The frames stay in the browser.

```sh
node scripts/verify-live.cjs talk path/to/face.mp4
node scripts/verify-live.cjs radar path/to/street.mp4
node scripts/verify-live.cjs photo path/to/face.jpg
```

Talk waits for a tracked face, a blink and a mouth opening. Radar waits for at least one tracked person. Each then saves a screenshot and a 7-second clip. Photo waits for a face mesh and checks that the score didn't change. Check that the mesh and brackets sit on the right places.

No footage ships with this repository. The last run used trimmed copies of these Wikimedia Commons clips. If you share anything made from them, follow their licenses.

| Used for | Clip | License |
| --- | --- | --- |
| Talk and photo | [Sjoukje speaking West Frisian](https://commons.wikimedia.org/wiki/File:WIKITONGUES-_Sjoukje_speaking_West_Frisian.webm), Wikitongues, Guillem Belmar | CC BY-SA 4.0 |
| Radar | [Calle Preciados, Madrid](https://commons.wikimedia.org/wiki/File:Calle_Preciados_Madrid.ogv), OsvaldoGago | CC BY-SA 3.0 |
| Radar, portrait | [Pyrkon 2026, ambient flow of people](https://commons.wikimedia.org/wiki/File:Pyrkon_2026_-_ambient_flow_of_people_1.webm), Rose Abrams | CC BY 4.0 |

## Record the demo GIF

Needs `ffmpeg`. The optional argument writes somewhere other than `docs/demo.gif`.

```sh
node scripts/capture-demo.cjs /tmp/demo.gif
```

It films the built-in Talk, Radar and Selfie & Bio demos for about 12 seconds and fails if the GIF is over 5 MB.

## Last run

24 December 2026, headless Chromium on Linux (WSL, integrated GPU):

- **Unit tests and syntax checks:** 109 of 109 tests passed, and every file parsed.
- **Demo:** every check passed.
- **Talk:** passed on a landscape and a portrait clip. The mesh sat on the face in both screenshots.
- **Radar:** passed on a landscape and a portrait clip. Brackets sat on people in both screenshots, though not on everyone.
- **Photo:** passed on a photo with the face off center.
- **Full Talk recording:** a 19.9-second, 1600 × 900 H.264 MP4 with 584 frames. The first frame, the punchline and the end card were checked by eye.
- **Demo GIF:** 720 px wide, 12.7 seconds, 4.1 MB. Its frames were checked by eye.

Not checked in this run: Firefox, WebKit, a physical webcam. Never checked: real phones, Safari itself, uploading to X, the deployed site.
