# InkLab Smart Board · 智慧黑板

An interactive classroom smart board that runs entirely in the browser: no install, no account, no server, no paid APIs. Everything (including handwriting recognition) happens on the device, and boards are saved in the browser.

## What it does

| | |
|---|---|
| 📝 **Notes + playground** (default) | Right side: your notes. Switch between ✏ **Draw** (mouse / pen / touch) and ⌨ **Type** (type anywhere, Enter for the next line, click a line to edit). Left side: a playground that keeps up with you. Equations you write or type are graphed, solids you name or sketch appear in 3D, and phrases like *hexagon cross-section*, *net*, *split it*, *parabola* or *sine wave* drive it. Works with Chinese too (圆柱, 展开图, 截面…). Undo in the notes also undoes what that note made. |
| ✍ **Handwriting → graph** | Write `y = x² − 3` or `y = A sin x + B` with the Smart pen. Pause briefly and the equation is recognized and plotted on a graph next to your writing. Several lines share one graph. |
| 🎚 **Parameters** | Letters like `A`, `B`, `k` become sliders. ▶ animates them so students can see how a parameter changes the curve. |
| 📈 **Graphing** | Explicit `y = f(x)`, vertical `x = c`, implicit relations (`x² + y² = 9`), `f(x) = …` notation, trig, logs, roots, abs. Pan, zoom, hover to trace, show roots, extrema, intercepts and intersections. |
| 🧊 **Sketch → 3D solid** | Sketch a cube, cuboid, triangular prism, square pyramid, tetrahedron, cylinder, cone or sphere and it becomes a 3D model drawn textbook-style (dashed hidden edges). Drag to rotate, flick to spin. |
| ◩ **Cross-sections** | A cutting plane shows the section in blue, plus its true shape beside the solid, named and measured (e.g. *Regular hexagon 正六边形*). Presets for triangle, quadrilateral, pentagon and hexagon. Drag the green dot to slide the plane. |
| ✂ **Split & ⧉ Net** | Split the solid along the plane, or animate it unfolding into its net (prisms, pyramids, cylinder, cone, frustum…). |
| ⓘ **Measurements** | Volume, surface area, V − E + F, adjustable dimensions. |
| ▢ **Shape cleanup** | Rough circles, rectangles, triangles and lines snap to clean shapes. |
| 🖥 **Two boards** | Notes, Single, Dual (two independent boards side by side) or Sync (both screens show the same board). |
| ⚖ **Move the math** | Type `2x + 3 = 7` and a balance scale shows it. Drag terms across the `=` to solve step by step; steps you type yourself are checked. |
| 🍕 **Fractions** | Type `1/4`, `2÷8` or `=.25`: a pizza, chocolate bar, clock, hundred grid, number line, everything equal to it (2/8, 25%, 15 min, 25¢) and a 3D cake cut at that amount. Each line gets a bar; equal amounts line up. |
| 🔬 **Science diagrams** | Write a topic (cell, mitosis, neuron, DNA, heart, photosynthesis, food chain, wave, EM spectrum, magnet, pendulum, projectile, forces, lens, states of matter, pH scale, Pythagoras, unit circle, Earth's layers, rock cycle, water cycle, seasons, solar system, moon phases, life of a star, timeline of the universe, micro to macro) and a labelled, moving diagram appears. A drawn cell (outline with a nucleus) is read too. History: eras you name (Ancient Egypt to the Space Age) light up on a world-history timeline, and dated sentences pin their years; people and places also get picture cards and map pins. |
| ⚗ **Chemistry** | Reactions are tidied, checked and balanced, with atoms regrouping on the left; molecules spin in 3D; elements are drawn shell by shell. |
| ⚛ **Quantum** | Particle in a box, oscillator, orbitals and more as live simulations. |
| 🐾 **Living drawings** | Draw shapes joined by arrows and dots flow along them (cycles, food chains, flowcharts); circuits light up; number lines act out their hops. A sum with its answer gets a ✓ or the right answer. |
| ◉ **Tool orb** | A ring of 11 kinds of tools (152 in all) with search. Pin tools with ☆; pinned and most-used ones gather under ★ Mine. |
| ⏳ **Answers when you pause** | The playground shows *Loading…* while you write and answers once the notes have been quiet for a few seconds (adjustable in Settings). |
| 📷 **Read a picture** | 📷 in the top bar, or drop / paste an image: the text in it is read on the device (no upload) and added to your notes line by line, so the playground acts on it like typed notes. |
| 🖨 **Print** | 🖨 in the top bar prints every page of the board on white paper (or saves it as a PDF). |
| 📄 **Classroom basics** | Pages, pen and highlighter, eraser (partial), lasso select / move / scale / duplicate, text, undo/redo, backgrounds (slate, chalk green, black, white, grid, lines), PNG export, save/open `.json`, radial menu, keyboard shortcuts, full screen, works offline (PWA). |
| ✍ **Teach my handwriting** | Write a few samples of your own symbols and recognition adapts to your handwriting. |

## Run locally

It's a static site with no build step. Serve the folder with any static server:

```
python -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly as a file won't work, because browsers block ES modules on `file://`.

## Publish on GitHub Pages

Push this folder to a repository, then go to **Settings → Pages → Deploy from a branch → `main` / root**. All paths are relative, so it also works under `username.github.io/repo-name/`.

## How it works

- `js/recognizer.js`: $P point-cloud glyph recognizer plus layout analysis (lines, symbol grouping, superscripts, fractions) and beam-search decoding with a small math language model.
- `js/mathparse.js`: equation parser (implicit multiplication, `Asinx`, `sin2x`), compiler and pretty printer.
- `js/shapes.js`: 2D shape snapping and 3D sketch classification.
- `js/solid.js`: convex polyhedra, hidden-line rendering, plane sections, clipping and unfolding.
- `js/graph.js`: graph panel, adaptive plotting, marching squares, key points.
- `js/follow.js`: reads the notes (typed text, recognized equations, sketches) and drives the playground.
- `js/science.js`, `js/cell.js`: science diagrams and cells.
- `js/fraction.js`, `js/algebra.js`, `js/chem.js`, `js/quantum.js`: the fraction, balance, chemistry and quantum panels.
- `js/tools.js`: the tool orb's toolkit; `js/trace.js` and `js/paper.js`: reading pictures.
- `dev/`: test harnesses (`selftest.js` presses every tool and board command, `sloppy.js` for handwriting and shapes, `pictest.js` for pictures), run from the browser console.
- `js/board.js` and `js/app.js`: the board, tools, pages, history, UI and persistence.

## Credits

- Physics engine: [Matter.js](https://brm.io/matter-js/) 0.20 by Liam Brummitt (MIT), in `vendor/`.
- Sketch recognition model trained on Google's [Quick, Draw! dataset](https://github.com/googlecreativelab/quickdraw-dataset) (CC BY 4.0).
- Picture reading: [Tesseract.js](https://github.com/naptha/tesseract.js) 5.1.1 with the English model from tessdata (Apache-2.0), in `vendor/tesseract/`, loaded only when a picture is read.
- Handwritten-letter model trained on [EMNIST](https://www.nist.gov/itl/products-and-services/emnist-dataset) (NIST).
- Whole-word handwriting model: [xournalpp-htr-online-htr](https://huggingface.co/PellelNitram/xournalpp-htr-online-htr) by Martin Lellep (MIT), trained on IAM-OnDB (research-use terms), run with [onnxruntime-web](https://github.com/microsoft/onnxruntime) (MIT).
- Handwritten math symbols (π θ ÷ ≤ ≥) from the [Detexify](https://github.com/kirel/detexify-data) training data by Daniel Kirsch, under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/); `models/symbols.json` is a derived database under the same licence.
- Picture cards use the free [Wikipedia](https://www.wikipedia.org/) and [Wikidata](https://www.wikidata.org/) APIs; text and images keep their original licences.
