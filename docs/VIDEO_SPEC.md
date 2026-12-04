# What the reference video actually shows (frame by frame, 41 s)

Source: YouTube Short 6944PYgRuVM. The frames were extracted at 1 fps and studied on 2026-12-03.

## Hardware / layout
- Two touch panels side by side. The **left (main) panel is wide** and has a dark slate background with a soft gradient: lighter blue-grey at the top-left (~#5a6672), darker towards the bottom (~#3c454e). The **right panel is narrower and darker** (~#2f363d). Thin white corner brackets mark its writing area.
- Top-left of the main panel shows two text tabs, small, light grey, with icons: **"板书同步模式" | "多点书写模式"** ("board-sync mode" | "multi-touch writing mode").
- Along the right edge of the main panel runs a **thin vertical rail of tiny coloured icons** (pen colours and tools). A small **yellow pill** sits at its bottom.
- The right panel has its own **small rail of 6 tiny square icons** on its right edge.
- Bottom centre of the main panel: a **white rounded toolbar**, with 4 square icon buttons, then a wider segment, then a light grey pill.
- Floating near the lower middle is a **white round button**. At first it's a small pen icon (0:00–0:17). Later it's the **"AI" orb**: a white disc ~60 px across with "AI" in the centre and 6 tiny tool icons in a ring around it.

## Ink
- Thin white handwriting, about 2 px, crisp, with no glow. **Writing always stays as handwriting**; it is never replaced by typeset text.
- **Board sync:** what is written on the left (`y=x²-3`) appears, scaled down, on the right panel at the same relative position.

## Graph flow (0:06–0:24)
1. Write `y = x² − 3`, then `y = A sin x + B` underneath.
2. Tap the AI orb, then circle/lasso the writing. A **translucent white rounded rectangle** shows the lasso area.
3. A selection box appears: **thin white border with round white corner handles**. A **white floating toolbar** (about 10 small grey icons) appears just below it.
4. Choose "graph". A **graph panel appears where the writing was**, overlapping its left part (the handwriting stays visible to the right):
   - Dark background with a **white/grey square grid**, white axes, and small tick labels.
   - **Red parabola** for y=x²−3 and **light blue sine** for y=A sin x+B.
   - **Two small sliders inside the graph, top-right**, labelled `A=1`, `B=0.6`. Dragging them changes the sine live (the amplitude grows).
   - Small dotted handle "⠿⠿" under the graph, plus a small white toolbar under it (3 icons).
   - The graph has white corner handles (it is the selected object).

## 3D solid flow (0:24–0:41)
1. Draw a rough cube freehand (square, then top, then sides).
2. It **turns into a clean wireframe cube**: thin white lines, with the hidden edges dashed and a slight perspective.
3. Select it. The **vertices show as white dots** and the white toolbar appears below, with a **green button at its right end**.
4. Tap points on the edges (they show as **pink/red dots**). The **section fills in translucent bright blue (#2b8cff)**.
5. The **true shape slides out to the left of the cube**, filled in the same blue, with **angle labels at its corners** (60°, then 120°, 112°, 133°…). Sections go triangle → rhombus → irregular hexagon.
6. Finally an **inscribed sphere** is shown inside the cube: a blue shaded ball with a **red great circle** (vertical) and a **green/yellow equator ring**. The cube's vertices stay visible.

## Feel
- A calm, minimal, Apple-like UI: white rounded toolbars, small grey icons, no neon and no glow. The "high tech" comes from smooth transformations (sketch → clean shape, writing → graph, sections sliding out) rather than flashy decoration.
