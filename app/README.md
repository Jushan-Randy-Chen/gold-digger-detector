# Gold Digger Detector: app notes

**PARODY / SIMULATED**. This is the long version. For the short one, see the [main README](../README.md).

## Run locally

From this directory, run `npm start`, or use Python directly.

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). The app needs a web server because it uses JavaScript modules. There is no package install, build, account or API key.

It needs a current browser. The phrase matching uses lookbehind patterns, so Safari has to be 16.4 or later. See [Limits](#limits) for what has been tried where.

## Modes

`#talk`, `#radar` and `#bio=…` at the end of the address open a mode directly.

### Talk

With no video open, Talk plays a 20-second scripted demo. An illustrated portrait delivers five fictional lines, and each line's points come from the same scorer as Selfie & Bio. The chart in the corner shows up to 20 seconds of score. The small button pauses it. If your system asks for reduced motion, the demo waits on a still frame until you press **Play demo**.

**Open video** loads a local file and loops it, muted. The buttons under it turn the sound on and add subtitles, and the one on the picture pauses it. **Use webcam** uses the camera, muted. MediaPipe then looks for one face, in landscape or portrait video. Light it well and keep it reasonably large. Without a face there are no movement points, but a typed caption still scores. If the model can't load, the video keeps playing and **Retry tracking** appears.

The caption box is under **Details**. Whatever you type becomes the subtitle.

**Add subtitles** takes an `.srt` or `.vtt` file, up to 1 MB. The app does not transcribe anything, so the words have to come from that file. Each line shows at its time and scores with the same phrase list as everything else. Bad entries are skipped, and formatting is dropped. Opening another video clears the subtitles, and a typed caption takes over while there is one.

How spoken points work:

- They land when the line reaches its last scoring phrase, judged by where that phrase sits in the text.
- Gains add up from line to line. A line that loses points wipes the gains before it, so a closing "split the bill" takes you to 40, plus any movement.
- Each line counts for 20 seconds. The points depend only on the video time, so pausing, looping or jumping around gives the same result.

[The meter](src/talk-timing.js) starts at 50. In the last two seconds of video:

| Signal | Points |
| --- | ---: |
| Each blink | +6 |
| Each mouth opening | +3 |
| Turning the head | up to about +30, by how far it turns |
| Typed caption | its bio score minus 50 |
| Subtitles, if no caption is typed | the running total described above |

For the face, only movement pays. A head held at any angle earns nothing, and neither does losing the face and finding it somewhere else.

80 and up reads "Unicorn wedding", 51 to 79 "Prenup in beta", and 50 or less "Dutch by design". The scripted demo has no head-turn points and takes 8 points off for the slower closing line.

### Radar

Radar opens on an animated rooftop, paused if your system asks for reduced motion. The settings button has two more scenes, bracket colors, and **Compare two groups**, which splits people by screen position or a motion rule. In position mode, drag the divider or use the arrow keys.

With your own video or webcam, COCO-SSD finds people and [the tracker](src/tracker.js) follows them between frames. The headline is a steadied count, so it can trail the picture by a second or two. Its second line is a joke for the drawn guests only. Real people get "Quiet right now", "Light foot traffic" or "Heavy foot traffic". Tags appear on both and come from [the motion rules](src/rules.js). The first match wins:

| Tag | Appears when |
| --- | --- |
| Merger talks | someone else is within 1.3 m |
| Vesting | nearly standing still |
| Late to the pitch | faster than 1.25 m/s |
| Cleared the cliff | just started moving again after a stop |
| Exit strategy | moving away from the camera |
| Closing the round | moving toward the camera |
| Pivoting | moving sideways |
| Solo founder | nobody within 4 m |
| Burning runway | none of the above |

A tag must hold for 0.6 seconds before it changes. Tags that would overlap are left out. On portrait video they sit in the side bars with a line to each person, four at most.

### Selfie & Bio

Type a bio, press **Surprise me**, or pick a profile under **Details**. The profiles score 88 (Series A Chloe), 22 (Bootstrapped Dana) and 52 (Side Project Maya). **Open photo** or **Use webcam** changes the picture and nothing else. MediaPipe looks for a face in your photo and draws a mesh on it. If it finds none, you get the photo without a mesh. Swap the picture under the same text and the score stays put.

## Bio scoring

[The scorer](src/bio-parody.js) takes one input, the typed text. It starts at 50, adds the points for every match, then keeps the result between 0 and 100.

| Points | Cues |
| ---: | --- |
| +12 | passenger prince or princess |
| +10 | Series A fiancé or fiancée, private jet |
| +9 | unicorn wedding |
| +8 | vesting cliff, liquidity event, GPU rich |
| +7 | founder wife, husband or spouse, Rolex, first class, exit strategy, acquihire |
| +6 | equity split, stock options, cap table, yacht, bottle service, spoiled, term sheet, angel investor |
| +5 | RSU or RSUs, board seat, treat me right, soft life, designer goods, sugar, tasting menu, bridge round |
| +4 | soft cliff, Venmo, Cash App, espresso martini, founder mode |
| +4 | three or more hashtags on one line, once per line |
| +3 | prenup, brunch |
| +2 | rooftop views |
| +1 | each 💎 🥂 🛥️ 💸 🛍️ ✈️ 🍾 👜 |
| −3 | splits Uber, book club, hiking, library |
| −4 | meal prep, thrift, touch grass, shared spreadsheet, leftovers |
| −5 | coffee walk, potluck, open source, public transit |
| −6 | Dutch treat or going Dutch, GPU poor |
| −7 | farmer’s market, free tier |
| −8 | split equity fairly, go halves |
| −9 | ramen profitable dating |
| −10 | split the bill |

How matching works:

- Case, accents typed in different ways, and spaces, hyphens or underscores between words don't matter. `equity-split`, `#SoftLife` and `soft life` all count.
- Plurals and common forms count, such as "yachts", "splitting the bill" and "went Dutch".
- A phrase has to stand on its own. "Pursuit" is not an RSU. Hashtags get some slack, so `#yachtlife` counts.
- Designer needs an object, such as a designer bag. A UX designer scores nothing.
- Gendered pairs share one cue and the same points. Nationality never counts, so "I am Dutch" stays at 50.

The app shows the three lines with the biggest net change. Lines that net to zero are left out.

| Score | Verdict |
| --- | --- |
| 90–100 | Post-Money Soulmate |
| 75–89 | Champagne-Funded |
| 56–74 | Seed-Stage Soft Life |
| 45–55 | Dutch-Treat Neutral |
| 30–44 | Ramen Profitable |
| 15–29 | Splits the Check |
| 0–14 | Brought Exact Change |

## Record and share

**Record** captures a 1600 × 900 clip and stops at 20 seconds. A full clip ends with a 2.5-second result card. Press **Stop** to save early without the card. Recording the Talk demo starts the script from the top.

A video with subtitles also starts from the top. It plays once, for up to 20 seconds, and the result card comes after it, so that clip can reach 22.5 seconds. The card shows the score at the end of the footage.

Clips of a video opened in Talk include that video's sound when the browser can encode it, even with the speakers off. Otherwise the clip is silent. The demos, Radar and webcam clips are always silent. MP4 sound is AAC where the browser has it. Some builds, including the Linux Chromium we tested, use Opus instead, and the app tells you when that happens because X may not take it.

The app asks for MP4 (H.264) first and falls back to WebM, which X won't accept until you convert it. Chromium saved MP4 and Firefox saved WebM in our tests, so record in Chrome if the clip is for X. Browsers without MediaRecorder say so when you press **Record**. Switching modes or hiding the tab ends the recording.

**Share** makes a 1600 × 900 PNG to download or copy, a link, and a prefilled X post. X's post link can't carry an image, so download or copy it first. In Selfie & Bio the link holds up to 500 characters of the bio you typed, and anyone who has it can read them.

Clips and cards include whatever picture and text are on the stage. Check the file before you post it, use your own footage, and get permission from anyone in it.

## Limits

- Nothing here detects gold diggers, lies, intentions, character or compatibility.
- Live tracking has only been run in desktop Chromium. The demos also ran in Firefox and a Linux build of WebKit. Real phones and Safari itself are untested.
- Small faces in wide shots are often not found.
- Blinks and mouth openings can be missed with fast movement, glasses, side profiles or poor light. The head turn is a rough offset, not an angle.
- Radar guesses distance from box height, assuming everyone is 1.7 m tall. Camera movement, cropping and people passing in front of each other confuse it.
- In a dense crowd Radar counts far fewer people than you see. On a slow machine, detection runs only a few times a second, so live clips look choppy. Someone who leaves can keep a bracket for about a second, or longer on slow machines.
- Subtitles are only as good as their timing. The app doesn't check them against the speech.
- Recorded sound is delayed slightly to match the picture. Test clips stayed within about 65 ms, and a very slow machine could do worse.
- Recording needs canvas capture and MediaRecorder. The camera needs permission and a secure page (localhost or HTTPS).

## Privacy

Photos, frames, sound, subtitles and text stay in the browser. There is no backend, analytics, microphone access, transcription or profile lookup. The only sound a clip can contain is the track in a video you opened in Talk. The built-in demos make no requests to other sites.

| When you | The browser downloads | From |
| --- | --- | --- |
| open a video or webcam in Radar | TensorFlow.js 4.22.0, its WASM backend, COCO-SSD 2.2.3 | `cdn.jsdelivr.net` |
| | the COCO-SSD weights, about 18 MB | `storage.googleapis.com` |
| open a video or webcam in Talk, or a photo or webcam in Selfie & Bio | MediaPipe Tasks Vision 0.10.14 | `cdn.jsdelivr.net` |
| | the Face Landmarker model | `storage.googleapis.com` |

Radar runs on WASM and falls back to WebGL, which can freeze the page for several seconds while it starts. The TensorFlow.js files are checked against fixed hashes. The model weights and MediaPipe are pinned to a version but not hash-checked.

Those hosts see an ordinary web request, never your pictures. **Post on X** opens X with the post text and link filled in.

## Check your changes

```sh
node --test
for f in src/*.js scripts/*.cjs; do node --check "$f" || exit 1; done
```

[VERIFY.md](VERIFY.md) covers the browser checks and re-recording the demo GIF. [CONTRIBUTING.md](../CONTRIBUTING.md) covers new cues and rules.

## Credits and licenses

- Built with Codex CLI (`gpt-6.3-astra`, medium effort) and Claude Code.
- [defimaren/hidden-rule](https://github.com/defimaren/hidden-rule) supplied the base app, tracker, rules, detector, geometry and recorder. Its [MIT license](LICENSE) is preserved.
- [SuperHappycat/lookat-we](https://github.com/SuperHappycat/lookat-we) supplied reference patterns for browser landmarks. Earlier versions also used its One Euro filter, based on work by Casiez, Roussel and Vogel (2012), and its patterns for an eye HUD. Its MIT notice follows below.
- Creative references include [blitzandres/lie-detector](https://github.com/blitzandres/lie-detector) for the detector presentation, [@0x_kern](https://x.com/0x_kern) for the lines that moved the meter, and [@ektelligence](https://x.com/ektelligence) for the simulated sightline gag in an earlier version.

### lookat-we license notice

```text
MIT License

Copyright (c) 2026 Nate (SuperHappycat) and noppakron175

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

```
