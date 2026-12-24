# Gold Digger Detector

**PARODY / SIMULATED** · A joke meter for Silicon Valley dating tropes. Tech bros get equity-split punchlines, vesting cliffs and prenup jokes. Talk Scan turns visible movement and optional fictional captions into deliberately silly bonuses. The app cannot detect fraud, judge character or tell why someone wants a second date.

## Run locally

From this directory, run `npm start` or use Python directly.

```sh
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000). The demo scenes, illustrated profiles, local photo picker, text scoring and simulated HUD work offline. No package install, build, account or API key is needed.

## Play

- **Radar Scan** — choose **Open Video** or **Use Webcam** on the stage or in Controls. COCO-SSD starts automatically. Wait for LIVE and a numbered bracket. The rooftop, valet and bottle service scenes are labeled **OFFLINE DEMO SCENE**. Click the scene name to cycle them. In Position mode, drag the divider or use the arrow keys. Press **1** or **2** to guess, **Reveal Rule** to see the answer, or **N** for a different rule.
- **Talk Scan** — choose **Open Interview Video** for a looping local file or **Use Webcam** for a muted feed. Center one well-lit face. MediaPipe starts automatically. Look for **478 PTS / LIVE MESH**, eye zooms and a lip outline. The first two seconds of lock animate the reticles. Switch modes to release the source.
- **Offline** — if model downloads fail, the video continues. Use **Retry Tracking** in Radar or **Retry Live Mesh** in Talk. **SIMULATED MESH (OFFLINE FALLBACK)** shows only a framing guide. Without a face, Talk clears the traces and movement bonuses. A typed joke still works.
- **Selfie & Bio** starts with a fictional profile. Try Series A Chloe (88), Bootstrapped Dana (22) and Side Project Maya (52). Replace “vesting cliff” with “split equity fairly” to drop the raw total by 16 points. Try the same text with a different picture to see the score stay put.
- **REC** captures the composed display in the browser. Keep the tab visible while it records. REC restarts the opening animation and saves after 20 seconds. Press it again to save early. Switching modes or radar sources also ends the clip. The silent 1600 × 900 export needs canvas capture and a compatible MediaRecorder encoder. WebM is preferred, with MP4 available in some browsers. A recording includes any visible image and caption text, so check the file before sharing.

## What drives the display

Radar uses the original tracker to associate boxes over time. The demo supplies synthetic detections. For other footage, the optional detector runs locally. [The motion rules](src/rules.js) receive positions, velocities, speeds, stop history and distances between tracks. The screen divider uses horizontal position. L/R mark the two zones. Other rules use A/B. The chart shows group counts over the last 12 seconds, and the radar shows two seconds of screen movement. The footer counts tracked targets and describes the motion rule. Distance estimates depend on apparent box size, so camera motion, occlusion and cropping can confuse the tracker.

[The bio scorer](src/bio-parody.js) takes one input, the typed text. Start at **50 = Dutch-Treat Neutral**, add each occurrence's weight, then clamp the final score to 0–100. Below 50 reads **Splits the Check** and above 50 reads **Champagne-Funded**.

| Cue | Points |
| --- | ---: |
| Series A fiancée (also fiancee) | +10 |
| Unicorn wedding | +9 |
| Vesting cliff, liquidity event | +8 each |
| Founder wife | +7 |
| Equity split, stock options, cap table | +6 each |
| RSU or RSUs, board seat | +5 each |
| Soft cliff | +4 |
| Prenup | +3 |
| Passenger princess | +12 |
| Private jet | +10 |
| Rolex, first class | +7 each |
| Yacht, bottle service, spoiled | +6 each |
| Treat me right, soft life, designer, sugar | +5 each |
| Venmo, CashApp, espresso martini | +4 each |
| Brunch | +3 |
| Rooftop views | +2 |
| 💎 🥂 🛥️ 💸 🛍️ ✈️ 🍾 👜 | +1 each |
| Three or more hashtags on one line | +4 once per qualifying line |
| Book club, hiking, library, splits Uber | −3 each |
| Meal prep, thrift | −4 each |
| Coffee walk, potluck | −5 each |
| Dutch (including Dutch treat) | −6 |
| Farmer’s market | −7 |
| Split equity fairly | −8 |
| Ramen profitable dating | −9 |
| Split the bill | −10 |

Matching ignores case and accepts compact hashtags like `#SoftLife`. The breakdown groups repeats. The top three lines are ranked by the absolute size of their net change before clamping. Ties keep the original order. Lines that net to zero drop out. The “science” tags are punchlines.

### Talk Scan timing

[The joke meter](src/talk-timing.js) starts at 50. Each blink adds 6 and each mouth opening adds 3 over a rolling two-second window. A sideways nose offset relative to the cheeks adds up to 16 pivot points. The optional typed caption adds its bio score minus 50. The result stays between 0 and 100. “Our first date has a vesting cliff” adds 8. All weights and verdicts are fictional.

The eight-second chart shows eye closure and mouth opening. These approximate measurements can miss fast movements, glasses, profiles or poorly lit faces. A head turn is an uncalibrated relative offset. Face loss or a file loop resets the counts. **SIMULATED SIGHTLINE** is a visual gag. The app never requests a microphone, transcribes speech, reads words from lips or detects lies.

## Record a real-footage clip

Use your own interview with permission. No third-party interviews are included. In Talk Scan, wait for face lock and type “Is the prenup on the cap table?” Press **REC** while the speaker is in view. The zoom and counters restart over the current playback position. Moving the mouth or turning the head changes the joke cues. The export includes up to 58 characters of typed copy. Keep **PARODY / SIMULATED** and **SIMULATED SIGHTLINE** in frame.

For a Radar clip, load a street video, wait for numbered tracks and press **REC**. Follow one ID across the divider. The rule reveals at 15 seconds. Both modes use the current feed. Leave the tab visible until the automatic stop at 20 seconds, or press Stop to save early.

## Privacy and limits

This is 100% parody. The app cannot predict character, intentions or identity. It makes no attractiveness, age, gender or ethnicity predictions. There is no social-media lookup or scraping. Photos, video frames and text stay in the browser. The eye zoom, sightline, blink and saccade graphics are visual jokes. Only Talk Scan uses movement for joke points. Selfie & Bio scores text alone.

Only opt-in features need remote assets. In Radar Scan, opening a video or starting the camera loads TensorFlow.js and COCO-SSD from public hosts. Starting Talk Scan video or enabling the Selfie mesh loads MediaPipe Face Landmarker, its runtime and model. These downloads need connectivity and expose ordinary request metadata to the hosts. Camera access needs browser permission and a secure context such as localhost or HTTPS. Use your own material with consent.

## Verify

```sh
node --test
for file in src/*.js; do node --check "$file" || exit 1; done
```

The original suite checks geometry, tracking and the motion-only boundary. The parody tests cover scoring, signal attribution, line ranking, clamping, determinism and One Euro smoothing. Live tests cover blink and mouth transitions, head offset, rolling bonuses, caption deltas and Radar video coordinates. See [VERIFY.md](VERIFY.md) for the real-footage capture hook.

## Credits and licenses

- Built with Codex CLI (`gpt-6.3-astra`, medium effort).
- [defimaren/hidden-rule](https://github.com/defimaren/hidden-rule) supplied the base app, tracker, rules, detector, geometry and recorder. Its [MIT license](LICENSE) is preserved.
- [SuperHappycat/lookat-we](https://github.com/SuperHappycat/lookat-we) supplied the One Euro filter and reference patterns for browser landmarks and the eye HUD. Its MIT notice follows below. The filter is based on work by Casiez, Roussel and Vogel (2012).
- Creative references include [blitzandres/lie-detector](https://github.com/blitzandres/lie-detector) for the detector presentation, [@0x_kern](https://x.com/0x_kern) for the lines that moved the meter, and [@ektelligence](https://x.com/ektelligence) for the simulated sightline gag.
- The bundled Big Shoulders Display and Geist Mono fonts use the [SIL Open Font License](https://openfontlicense.org/).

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
