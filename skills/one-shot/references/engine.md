# The engine

`film.js` imports everything from `one-shot`. The picture is always 1080 × 1920.

```js
import {T, camera, film, softboxes, slab, path, ramp, pulse, lerp, rnd} from 'one-shot';   // T is three.js

await film({
  duration: 12,
  fps: 30,
  brand: {ink: '#141414', paper: '#f4f3ee', accent: '#ff5a36', handle: '@you'},
  captions: ['nothing is allowed to *disappear*'],      // *stars* mark the heavy line
  samples: t => t > 3 && t < 4 ? 28 : 16,
  look: t => ({bright: 0}),
  world(t, jitter) { /* pose everything, including camera */ return {scene, portal: null, focus: 3, aperture: .01}; },
});
```

## What happens to a frame

`world` runs `samples` times per frame, at slightly different moments inside the shutter, and the results are averaged. Motion blur, depth of field, soft shadows and smooth edges all come from that one trick. So:

- `world(t)` must set **everything** it touches, every time. Never add to the previous value, never store state.
- More samples for faster motion: 16 normal, 28 fast, 56 violent. If you see separate ghosts instead of blur, raise it for those seconds.
- `focus` is the distance to what should be sharp. `aperture` 0 switches depth of field off; .01 to .03 is subtle.
- Move a light by `jitter.a` to `jitter.d` (0 to 1) for soft shadows.

`look(t)` returns `bright` (0 on dark scenes, 1 on light ones; captions change colour with it), and optionally `bloom` and `vignette`. `overlay(ctx, t)` draws 2D on top of everything.

## Captions

Captions don't have to carry every word. Leave out words, or whole sentences, by not writing them: each line finds its own timing in `words.json`, which always holds everything that is said.

```js
captions: ['*disappear*', 'a *door*', {text: '*nothing*', at: 12.5}],
```

Lines go in spoken order. If a phrase is said more than once, `at` tells it to look from that second on. Caption everything when people will watch muted and need every word to follow; caption only the words that land when the picture already tells the story.

## Time

| | |
|---|---|
| `ramp(t, a, b, ease.io)` | 0 to 1 between seconds a and b |
| `pulse(t, a, b, c, d)` | up between a and b, down between c and d |
| `path([[t, x, y, …], …])(t)` | smooth route through keys, for cameras and travelling objects |
| `ease.io / in / out / back / spring / lin` | leaving and arriving / falling / arriving / overshoot / settle / constant |
| `rnd(i)` | the same random number for i, every time |

A camera on one `path` with few keys feels like a person holding it. Many keys feel like a robot. Delete keys until it breaks, then put one back.

## Building

- `softboxes([[x, y, z, w, h, brightness], …], ambient)` makes studio light. Set it as `scene.environment`. Metal and glass look like whatever they reflect, so light with a few big soft panels, not many small lights.
- `slab(w, h, radius, depth, bevel)` and `roundedRect(w, h, r)` cover phones, cards, doors and tiles. The bevel is what catches light: never leave it at 0.
- `wordPoints('word', height, step)` returns points filling a word, for building it out of cubes or anything else. A dotless ı lets your thread be the dot.

## Recipes

**Fly through a surface.** Give a mesh `portalMaterial()`. Return the world behind it as `portal`, and raise `material.uniforms.open.value` from 0 to 1. Both scenes share the camera, so when the lens reaches the surface, return the other scene as `scene` and `portal: null`. The change is invisible if the surface fills the frame at that moment and `open` is 1.

**Many small things become another thing.** One `InstancedMesh`. Each piece has a home in every shape. Blend between homes with a `ramp` whose start is offset per piece by `rnd(i)` and by position, so it travels like a wave. Give the flight a curve: straight lines look like a spreadsheet.

**Reveal by sweeping.** Move a clipping plane through the new object while the old one is clipped by its opposite. Put the pieces right on the edge. The starter does this for the second card.

**Solid to drawing.** Scale one axis to nearly 0 while a line version appears in the same place.

**Rewind.** Keep two clocks. `story(t)` is what the world uses. To rewind, make `story` run back while `t` runs on. Use about 56 samples.

**A shape bends into another.** Give points on both shapes the same order, then blend positions. Lift the middle of the blend off the straight line a little.

## When it looks wrong

| You see | Try |
|---|---|
| Flat, grey metal | Fewer, brighter softboxes; lower `ambient`; rotate `scene.environmentRotation` |
| Black picture | Camera inside an object, or `focus` near 0 |
| Subject cropped | The frame is narrow: at 35° a 1-wide object needs about 3 units of distance |
| Flicker | Something depends on the previous frame, or two surfaces share one plane |
| A jump in `check` | A `visible` switch while the thing is still on screen. Shrink, sweep or merge it first |
| "Caption … is not spoken" | Spell it as in `words.json`, keep the spoken order, or check its `at` |
| Reflection not matching the scene | A material with its own `envMap` needs its own `envMapRotation` |

Pictures and models in the film folder load by path, for example `/logo.svg`. Only use ones the person has the right to use.
