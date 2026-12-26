<p align="center">
  <img src="docs/reel.jpg" alt="Eight moments from one continuous shot: a phone in the dark, the same phone as a wireframe, the word epic with a lime dot on the i, the letters breaking into cubes, a door opening, a room of letters, the film's own source code, and an eye." width="100%" />
</p>

<h1 align="center">One Shot</h1>

<p align="center">
  <b>A Claude Code skill for coded 3D videos that never cut.</b><br />
  No camera, no Blender, no footage. One continuous shot, written in three.js, that ends where it began.
</p>

<p align="center"><code>/one-shot</code></p>

---

## The sentence that started it

> **make a video that never cuts.**

And the rule that makes it work: **nothing is allowed to disappear. It has to become something else.**

The frames above are from the reel we made that way. This skill is the engine and the method behind it, cleaned up so you can make your own.

## Install

You need [Claude Code](https://claude.com/claude-code), [Node.js 20+](https://nodejs.org), Google Chrome or Edge, and [ffmpeg](https://ffmpeg.org/download.html). For sound, also Python 3 with `numpy` and `scipy`.

```bash
git clone https://github.com/mchine-ltda/claude-one-shot.git
```

```bash
cd claude-one-shot && node install.mjs
```

The installer copies the skill to `~/.claude/skills/one-shot`, installs its two packages there, and tells you if anything is missing. To update, pull and run it again.

## Use

Open a new Claude Code session in any folder:

```
/one-shot make a video that never cuts, about my coffee shop
```

Claude agrees the idea with you first: the one small thing the eye follows, what becomes what, and why the end is the beginning. Then it builds, looks at its own frames, makes the sound, renders and checks the result.

A prompt with enough to start on:

```
/one-shot Make a video that never cuts, about [subject], for [audience].
Nothing is allowed to disappear: everything has to become something else.
The thread is [a small thing from my logo or product].
30 seconds, vertical, and the last frame is the first frame.
Colours: [ink, paper, accent].
Show me the chain and the script before you build anything.
```

## The starter film

<p align="center"><img src="docs/starter.gif" alt="The starter film: a glass card becomes a window, the camera flies through it, dust gathers into the word film, and the word breaks into cubes that build the next card." width="270" /></p>

Every new film starts as a copy of this one: 12 seconds, no cuts, and the last frame is the first. [Watch it with sound](docs/starter.mp4). To make it yourself without Claude:

```bash
node ~/.claude/skills/one-shot/engine/cli.mjs new my-film
```

```bash
cd my-film && python3 score.py
```

```bash
node ~/.claude/skills/one-shot/engine/cli.mjs video
```

```bash
node ~/.claude/skills/one-shot/engine/cli.mjs finish
```

## What's inside

- **An engine**, where a film is one function of time. Every frame is the average of 16 or more moments inside the shutter, which gives real motion blur, depth of field and soft shadows.
- **Portals**, so the camera can fly through a surface into another world without a cut.
- **Captions** that rise in on the spoken word, from word timings. Claude judges whether your film needs the whole script or only key moments, and you can overrule it, even after it's finished.
- **A sound toolkit** that writes music and effects from code, ducks them under a voice, and sets the level for social platforms.
- **A checker** that finds anything that looks like a cut, tests the loop, and measures loudness.
- **A directing guide**: finding the chain, filling the frame, choosing the one word to highlight, holding attention honestly, writing a script that sounds like a person.

## Good to know

- The voice is yours to record or generate. The skill does not make one.
- It makes motion pieces. It does not edit footage.
- Tested on macOS with Apple silicon. It is written to run on Windows and Linux too, but has not been tested there.
- Rendering uses your graphics card. The 12-second starter took about 40 seconds on an 8 GB M3, using `video --jobs 2`.

## Licence

[MIT](LICENSE), made by [MCHINE](https://www.instagram.com/mchineltda/). The Geist typeface and the npm packages keep their own licences: see [THIRD_PARTY.md](THIRD_PARTY.md).
