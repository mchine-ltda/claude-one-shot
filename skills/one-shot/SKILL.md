---
name: one-shot
description: Make a short vertical video as one continuous coded 3D shot that never cuts, using three.js, with captions, synthesised sound and a seamless loop. Use when someone asks for a one-shot video, a video that never cuts, a coded 3D reel or motion piece, a looping 3D animation, or types /one-shot. Not for editing existing footage or for screen recordings.
---

# One shot

The sentence this skill exists for: **make a video that never cuts.**

One rule makes it work: **nothing is allowed to disappear. It has to become something else.** Every object, light, word and sound on screen came from the one before it. If you are about to fade something out, cut, or add something "for energy", stop and ask what it could turn into.

A film is one function of time. Give it a second, it poses the whole world for that second. That is why it can be rendered in any order, run backwards, and loop perfectly.

`SKILL` below means the folder this file is in. The command line is `node SKILL/engine/cli.mjs`; run it from inside the film folder.

## Before anything else

1. If `SKILL/engine/node_modules` is missing, run `npm install --prefix SKILL/engine`.
2. The machine needs Node 20+, Chrome or Edge, and ffmpeg. Sound also needs Python 3 with numpy and scipy. If one is missing, say which and how to install it. Ask before installing anything system-wide.

## The work

### 1. Agree on the idea (no code yet)

Read [references/directing.md](references/directing.md). Ask only what you can't work out: what the film is about, who it is for, whether there will be a voice, brand colours, length. Then write, and show the person:

- **The one thing**: what a viewer should remember tomorrow, and the single word in the film that gets highlighted.
- **The thread**: one small thing the eye can follow from first frame to last (a dot, a light, a line).
- **The chain**: what becomes what, one line per link. Each link must fit the words spoken over it.
- **The world**: what surrounds the subject in each link, near and far, and what keeps moving there.
- **The captions**: whole script or key moments, your call, with the reason in one line (see "Whole script or key moments?" in the directing guide).
- **The loop**: why the last frame is the first frame.
- **The script**, if there is a voice, with the open question in the first three seconds, written the way a person talks (see "Sound like a person").

Get a yes before building. Changing a chain on paper takes a minute; changing it in 3D does not.

### 2. Get the voice, if there is one

The person records or generates it. Get word timings with any tool that gives them, for example:

```bash
whisper voice.mp3 --word_timestamps True --output_format json
node SKILL/engine/cli.mjs words voice.json
```

Read `words.json` against the script and fix misheard words. The words are the clock: anchor every change on screen to a word.

### 3. Build

```bash
node SKILL/engine/cli.mjs new my-film
```

This copies a finished 12-second film. Read its `film.js` first: it shows every technique in use. It is deliberately bare, so take its techniques and not its emptiness. Then replace the world with your own. The API and recipes are in [references/engine.md](references/engine.md).

Build one link of the chain at a time and look at it before starting the next:

```bash
node SKILL/engine/cli.mjs stills 0,0.8,1.6,2.4,3.2,4
```

Open `out/stills.jpg` and look hard. Is the subject big enough? Is there something in front of it and behind it, or is it alone on an empty background? Can you tell what it is at phone size? Is anything cropped, black, blown out, or under the caption? Then take stills *between* the poses, because that is where the transformations are, and where they break.

### 4. Sound

Read [references/sound.md](references/sound.md), edit `score.py`, run `python3 score.py`. If Python can't find the toolkit, set `ONE_SHOT_ENGINE` to `SKILL/engine`.

### 5. Render and check

```bash
node SKILL/engine/cli.mjs video --samples 6     # draft
node SKILL/engine/cli.mjs video --jobs 2        # final
node SKILL/engine/cli.mjs finish
node SKILL/engine/cli.mjs check
```

`check` lists frames that jump like a cut, compares the last frame with the first, and measures length and loudness. Look at every moment it lists: a flash you wrote is fine, anything else is a bug. Then make a contact sheet of the whole film, twice a second, and read it like a viewer.

Use one job on a computer with 8 GB of memory or less if it struggles. Long films take minutes, so run the final render in the background.

### 6. Hand over

Say which caption style you chose and that it can be switched. If the person overrules it, before or after the film is finished, do it without arguing: change only `captions` in `film.js`, take stills of the new lines to check nothing important sits under them, then run `video`, `finish` and `check` again. The voice, sound and animation stay as they are.

Give the person `out/film.mp4`. It is the only video to deliver, already at full quality: don't make a second, smaller copy or a separate master, because Instagram and TikTok compress every upload anyway. If it goes to another folder, move it there. Make a lighter version only if the person asks for one.

Then say what you could not judge. You can measure sound but not hear it, so ask them to listen once with headphones.

## Never

- Cut, crossfade, or fade to black between ideas.
- `Math.random()`, `Date.now()`, or anything that remembers the previous frame. Use `rnd(i)` and `t`.
- Claim in the video something that isn't true of it. "Nothing here was filmed" only works if nothing was.
- Highlight more than one word, or illustrate a word with its icon. Show what happened.
- Copy another creator's film. Learn the pacing, invent the objects.
- Publish or post the result. That is the person's decision.
