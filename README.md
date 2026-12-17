# Sugarslope

An isometric rolling-ball race for the browser. Roll **Pip the gumball** down six candy courses made of cake terraces, frosting ramps and wafer bridges, and reach each gold ribbon before the clock runs out. Whatever time you have left carries over to the next course.

Plain HTML, CSS and JavaScript. No build step, no libraries, no downloads.

## Play

Open `index.html` in a browser. That's it.

If your browser blocks scripts on `file://` pages, serve the folder instead:

```
npx http-server .
```

or

```
python3 -m http.server
```

and open the address it prints.

## Controls

| | |
|---|---|
| **Mouse** | Roll it like a trackball. A quick flick gives a strong push. Click the game to hold the pointer, Esc to let go. |
| **Keys** | Arrow keys or WASD push Pip across the screen. |
| **Touch** | Put a finger anywhere on the game and drag. |
| **Gamepad** | Left stick. |
| **P** or **Esc** | Pause. The game also pauses when you switch tabs. |
| **M** | Sound on or off (remembered). |
| **Enter** | Start, or play again. |

Up on the screen is always up for Pip, whichever way the course turns.

## The courses

1. **Frosting Steps** (40 s): a practice run with gentle ramps.
2. **Taffy Terraces** (35 s): sticky taffy, slippery mint and pacing gumdrop guards.
3. **Licorice Loop** (40 s): licorice sweepers swing across the path.
4. **Fizzwater Falls** (40 s): fizz vents throw you into the air; sprinkle strips speed you up.
5. **Wafer Wharf** (45 s): wafer bridges crumble if you linger, then grow back.
6. **Peppermint Peak** (45 s): the last climb down, with everything at once.

## Things to watch for

- **Edges.** Roll off the side and you lose a moment while Pip is put back at the last safe spot. The clock keeps running.
- **Big drops.** Rolling off a tall cliff cracks Pip open. Ramps and small ledges are fine.
- **Gold stars:** +250 points and +2 seconds.
- **Gumdrop guards** pace back and forth and shove you.
- **Marshmallow bumpers** bounce you away.
- **Licorice sweepers** turn slowly and knock you aside.
- **Fizz vents** puff on and off and launch you upward.

## Scoring

- Each course cleared: 1,000 times the course number, plus 50 points per second left.
- Finishing the last course: a 5,000 point bonus plus 200 points per second left.
- The top five scores are kept in the browser (`localStorage`).

## Tests

```
npm test
```

Uses Node's built-in test runner (Node 18 or later), no packages to install. The tests cover the course builder, the rolling physics, the hazards, scoring, the game rules, input handling and drawing. A computer player rolls every course to prove each one can be finished in time, and a page test loads `index.html`'s scripts in a stand-in browser and plays through the title screen, pausing, muting, touch and the high-score form.

Other tools:

```
npm run inspect      # prints each course's layout and how the computer player did
npm run build        # writes dist/sugarslope.html, one file with everything inlined
```

## How it's put together

| File | What it does |
|---|---|
| `src/iso.js` | Isometric projection between the world and the screen |
| `src/course.js` | Tiles, slopes and the course builder |
| `src/courses.js` | The six course layouts |
| `src/physics.js` | Rolling, slopes, walls, ledges, drops and falls |
| `src/hazards.js` | Stars, guards, bumpers, sweepers and vents |
| `src/game.js` | Game states, the clock, scoring and respawns |
| `src/autopilot.js` | The computer player for the title-screen demo and tests |
| `src/scores.js` | The top-five table |
| `src/input.js` | Mouse, keyboard, touch and gamepad |
| `src/audio.js` | Sound effects and music, made with Web Audio |
| `src/render.js` | Drawing on the canvas |
| `src/main.js` | Wires it all to the page |

## Hosting on GitHub Pages

Pages is not switched on for this repository. To turn it on, go to **Settings > Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The game would then be at `https://klongshore.github.io/Marble-Madness/`.

## About

Sugarslope is an original game in the isometric marble-racing genre. Its name, characters, courses, art and sounds were all made for this project.
