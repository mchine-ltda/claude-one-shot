# Sound

`score.py` in the film folder makes the whole soundtrack from code: music, effects and mix. The toolkit is `engine/sound.py`. Nothing in it needs a licence.

## Rules

- **Every effect belongs to something on screen.** `cue()` asks for the reason in words. If you can't write one, delete the cue.
- **The thread has a sound.** One `ping`, always the same note family, whenever the accent changes job.
- **Weight before sparkle.** Big things get a `thump` and a slow `whoosh`; small things get a `tick`. Not every movement needs a sound.
- **Place the loudest part, not the start.** A `whoosh(d, …, peak=.6)` that should pass the lens at 3.0 s starts at `3.0 - .6 * d`.
- **Silence is an effect.** Take the music to 0 with `shape` for the strongest line, or for about a second right before an answer the viewer is waiting for, and bring it back slowly. No effects in that second either.
- **The voice wins.** `s.voice('voice.wav')` ducks the music under it. Keep music and effects lower than feels right.

## Toolkit

`whoosh(d, f0, f1)` air moving · `thump(f)` weight · `tick(f)` a small lock · `ping(note)` the accent · `metal(f)` solid on solid · `grains(d)` many pieces.

`s.chords([('D2', 'A3 C4 E4 F4'), …], shape=[(second, level), …])` plays one chord per bar with warm pad, soft piano and sub. A bar lasts `240 / bpm` seconds. Choose a bpm that makes the film a whole number of bars and the loop will be musical as well.

`s.write()` sets the level for social platforms: about −14 LUFS with peaks under −1.5 dB. If effects feel buried, use `s.write(fx=1.4)`; for louder music, `s.write(music=.7)`.

A licensed song or recorded effect can be mixed in, but only one the person has the rights to. Ask, and note the source next to the film.
