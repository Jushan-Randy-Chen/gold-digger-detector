# Contributing

Good jokes and small patches are welcome.

## The rule we won't bend

**Appearance never scores.** Points and tags come only from typed words and movement. A cue or rule may not use looks, clothes, gender, age, ethnicity, identity or any guess about them, including through a proxy. The app also never calls a tracked person a gold digger. Pull requests that cross this line get closed, however funny they are.

Keep "Parody / Simulated" on the page and in every exported image and clip.

## Add a cue

1. Add a lowercase phrase and its points to `weights` in `app/src/bio-parody.js`. Existing cues run from −10 to +12.
2. Case, spaces, hyphens, underscores, a plural `s` and compact hashtags are handled for you, so `soft life` also matches `#SoftLife`. If the phrase has other forms, or a plural that means something else, add a pattern to `forms` in the same file.
3. Gendered pairs share one cue: `founder spouse` covers wife, husband and spouse. Nationality is never a cue.
4. Check that it doesn't overlap an existing phrase. Both would count.
5. Add a test in `app/test/parody.test.js`. The three demo profiles must keep their scores: 88, 22 and 52.
6. Add it to the table in `app/README.md`.

Aim at startup and dating culture. No slurs, and no real people or companies as the punchline.

## Add a radar tag or rule

Both live in `app/src/rules.js`. They receive position, velocity, speed, time since the last stop and distance to the nearest person. They never receive pixels.

- **Tags** are the labels over people. Add an entry to `TAGS` with `text`, an `on` condition and a looser `keep` condition, which stops the label flickering. The first match wins, so order matters. Describe the walk, not the walker.
- **Rules** split people into two bracket colors. Add an entry to `RULES` with `id`, `a`, `b`, `margin` and `value`, then give the `id` a name in `titles` in `app/src/main.js`.

Add a test in `app/test/core.test.js` for either one.

## Before you open a pull request

From `app/`, on Node 22:

```sh
node --test
for f in src/*.js scripts/*.cjs; do node --check "$f" || exit 1; done
```

Please keep the app free of build steps, runtime dependencies, analytics and backends. Put user text on the page with `textContent`, `value` or canvas, never `innerHTML`. For UI changes, look at it at 1440 and 390 px wide. [VERIFY.md](app/VERIFY.md) covers the browser checks.
