<p align="center"><img src="app/docs/banner.svg" alt="Gold Digger Detector. It can’t detect gold diggers. Parody / Simulated." width="100%"></p>

# Gold Digger Detector

**Your first date has a vesting cliff. We gave it 8 points.**

There is a new AI detector on X every week. They find lies, read lips and track eyes. This one can’t even detect gold diggers, and says so at the bottom of the page. It scores startup dating jokes from 0 to 100 and draws a very serious chart about it.

**[Try it in your browser](https://jushan-randy-chen.github.io/gold-digger-detector/)**. No webcam, account or install needed.

![Talk mode climbs to a high score, then drops when the portrait asks to split the bill. Radar tags silhouettes by how they walk. Selfie & Bio opens a share card.](app/docs/demo.gif)

## Run it

```sh
git clone https://github.com/Jushan-Randy-Chen/gold-digger-detector.git && cd gold-digger-detector/app && python3 -m http.server 8000
```

Then open [localhost:8000](http://localhost:8000). It is plain JavaScript with no build step and nothing to install. Chrome is the best-tested browser. Safari needs 16.4 or later.

## Three modes

- **Talk** plays a 20-second scripted pitch as soon as you open it. The portrait blinks, the points pop, and the last line ruins everything. Pause it whenever you like. You can also open a video, use your webcam or type your own caption. Add an `.srt` or `.vtt` file to a video and each line scores as it is spoken.
- **Radar** follows people and tags them by how they move. Standing still is "Vesting". Walking away is "Exit strategy". Two people close together are in "Merger talks". It opens on an animated rooftop, so nobody real is involved until you add a video. Real people get a plain headcount and the walking tags, not the date jokes.
- **Selfie & Bio** scores a made-up dating bio. Write one, or press **Surprise me**. Add a photo and it gets a face mesh, which is decoration. The score never looks at the picture.

**Record** saves a 20-second clip. A video you open in Talk keeps its sound, and everything else is silent. With subtitles, the clip starts at the top of the video. Use Chrome if it’s going on X: it saved MP4 in our tests, while Firefox saves WebM, which X doesn’t accept. **Share** makes an image card, and in Selfie & Bio a link to your bio as well.

## How points work

Everyone starts at 50. Phrases move you up or down, and the result stays between 0 and 100.

| You write | You get |
| --- | ---: |
| passenger princess | +12 |
| private jet | +10 |
| vesting cliff | +8 |
| prenup | +3 |
| free tier | −7 |
| split the bill | −10 |

Pairs like fiancé and fiancée score the same, and saying you are Dutch scores nothing. Going Dutch costs you 6.

Subtitle lines use the same list. Their points add up until a line loses some, which wipes the gains before it. Talk also adds points for blinks, mouth movement and turning your head. Holding still earns nothing. Radar gives tags and a head count, but no points. The [app notes](app/README.md) have every cue, tag and known limit.

## How it differs from a real detector

It admits it is fake. That is most of it.

- The scores are a word list and some counting. You can read [the whole thing](app/src/bio-parody.js) in a few minutes.
- The face and person tracking is real, off-the-shelf software. It tells the app where a face or a person is. The meaning we attach to that is invented.
- Points come from typed or subtitled words and movement. It doesn’t listen to the audio. Looks, gender, age, ethnicity and identity are never inputs.
- "Parody / Simulated" is on the page and on every exported image and clip.

Please don't use it to judge an actual person. It has no idea.

## Privacy

Photos, video, sound, subtitles and text are processed in your browser. There is no backend and no analytics. The app never asks for a microphone: the only sound it can record is the track already in a video you opened in Talk.

The built-in demos load nothing from other sites. When you open a photo or video, or turn on the webcam, the browser downloads the tracking software from `cdn.jsdelivr.net` and `storage.googleapis.com`. Those hosts see an ordinary web request. Your pictures and frames are not sent.

A Selfie & Bio share link contains the bio text you typed, so anyone with the link can read it. It never contains your photo. Nothing is posted to X unless you press the button and then post it there yourself.

## Add a cue or a rule

A cue is one line in the `weights` list in [`app/src/bio-parody.js`](app/src/bio-parody.js):

```js
'vesting cliff': 8,
```

Radar tags and grouping rules live in [`app/src/rules.js`](app/src/rules.js) and only ever receive motion. [CONTRIBUTING.md](CONTRIBUTING.md) has the steps and the one rule we won't bend.

## Credits

- [defimaren/hidden-rule](https://github.com/defimaren/hidden-rule) (MIT) is the base app: tracker, rules, detector, geometry and recorder.
- [SuperHappycat/lookat-we](https://github.com/SuperHappycat/lookat-we) (MIT) supplied reference patterns for browser face landmarks. An earlier version also used its One Euro filter, based on work by Casiez, Roussel and Vogel (2012).
- Creative references: [blitzandres/lie-detector](https://github.com/blitzandres/lie-detector) for the detector presentation, [@0x_kern](https://x.com/0x_kern) for the lines that moved the meter, and [@ektelligence](https://x.com/ektelligence) for the simulated sightline gag in an earlier version.
- Tracking uses [TensorFlow.js](https://github.com/tensorflow/tfjs) with [COCO-SSD](https://github.com/tensorflow/tfjs-models/tree/master/coco-ssd) and [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker).
- Built with Codex CLI (`gpt-6.3-astra`, medium effort) and Claude Code.

None of them endorse this. The code is [MIT licensed](LICENSE), and the full upstream notices are in [`app/LICENSE`](app/LICENSE) and [`app/README.md`](app/README.md#lookat-we-license-notice).
