"""Sound for the starter film. Every effect belongs to something you can see."""
import os, sys
from pathlib import Path
here = Path(__file__).resolve().parent
sys.path[:0] = [os.environ.get('ONE_SHOT_ENGINE', ''), str(here.parent / 'engine'), str(Path.home() / '.claude/skills/one-shot/engine')]
from sound import *

s = Score(12, bpm=80, seed=3)   # 4 bars of 3 seconds: the music loops with the picture
s.chords([('D2', 'A3 C4 E4 F4'), ('Bb1', 'A3 C4 D4 F4'), ('F2', 'G3 A3 C4 E4'), ('C2', 'G3 B3 D4 E4')], shape=[(0, .8), (3, .7), (8, 1.1), (12, .8)])

s.cue(thump(48), .02, .3, 'first light on the card')
s.cue(whoosh(2.0, 220, 1300, .62), 1.1, .16, 'through the glass')
s.cue(thump(44, 1.2), 2.6, .3, 'the lens is inside')
s.cue(grains(1.9), 3.7, .10, 'dust gathers into letters')
s.cue(ping('D6'), 5.55, .09, 'the dot lands on the i')
s.cue(whoosh(1.7, 1400, 260, .4, .5, -.3), 6.9, .13, 'the word lets go')
s.cue(grains(1.5, rise=False), 7.0, .10, 'cubes in the air')
s.cue(thump(56), 8.55, .32, 'the wall of cubes locks')
s.cue(whoosh(1.2, 500, 2200, .5, -.2, .2), 8.8, .08, 'the card is uncovered')
s.cue(metal(320, 1.4), 9.95, .07, 'the edge closes')
s.write(here / 'audio/mix.wav')
