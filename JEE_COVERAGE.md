# InkLab × JEE Main 2027 (Paper 1) coverage map

A map of the official syllabus against what InkLab does today. Nothing has been built for this yet.

## Source

- **Official PDF:** "Syllabus for JEE (Main) - 2027", linked as *Syllabus* on the jeemain.nta.nic.in home page (fetched 2026-12-04):
  `https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2026/10/20261024683680768.pdf` (48 pages, Paper 1 at the start).
- **Unit counts confirmed:** Mathematics 14, Physics 20, Chemistry 20 (Physical 1–8, Inorganic 9–12, Organic 13–20).
- **"Unchanged from 2026":** not checked line by line. The 2027 PDF has the same unit titles and counts as the reports describe.

## What InkLab handles today

| Area | File | What it does |
|---|---|---|
| Graphs | `graph.js`, `mathparse.js`, `follow.js` | Plots explicit `y = f(x)`, `x = c`, implicit relations (circle, ellipse, `x²+y²=9`), trig/log/exp/roots/abs and inequality shading. Letters become sliders that can animate. Shows roots, extrema, intercepts and intersections, with hover tracing. Named curves ("parabola", "sine wave", "hyperbola", "ellipse") pop up an example. |
| Movable algebra | `algebra.js` | Drag terms across "=", divide out coefficients, combine like terms, and check typed steps, with a balance scale for one-unknown equations. |
| Number line | `numberline.js` | Hops along a drawn number line, with a frog acting out sums. |
| 3D solids | `solid.js`, `shapes.js` | Prisms, pyramids, cylinder, cone, sphere, frustum and octahedron with hidden-line rendering. Plane cross-sections, splitting, nets, and V/SA/Euler numbers. |
| Reactions | `chem.js` | Parses formulas (brackets, hydrates, charges, states) and balances exactly, ionic charge included. Checks atoms, shows a tally and mass check, names the reaction type (combustion, neutralisation, synthesis, decomposition, replacement, oxidation/reduction half-reactions) and animates the atoms regrouping. |
| Molecules and crystals | `chem.js` | About 120 named species plus any formula, in 3D, with VSEPR shape, bond angle, lone pairs, polarity/dipole and molar mass. Includes XeF₄, XeF₂, ClF₃, SF₄, PCl₅, BF₃, SF₆, organics (alkanes to benzene, alcohols, acids, ethers, esters, amines), glucose, sucrose, amino acids and nucleobases. Ionic compounds become a rock-salt lattice or formula unit. |
| Atoms | `chem.js` | Elements and ions drawn shell by shell, with electron configuration (Madelung order including the Cr/Cu-type exceptions) and group. |
| Quantum | `quantum.js` | Particle in a box, quantum harmonic oscillator, wave packet (Schrödinger, Crank–Nicolson), tunnelling (including alpha decay), single and double slit, hydrogen orbitals (s/p/d/f, quantum numbers), Bohr energy levels with photon colours and Lyman/Balmer/Paschen lines, de Broglie matter waves, uncertainty principle, qubit on a Bloch sphere, entanglement, any ψ(x). |
| Living physics | `living.js` (Matter.js) | Drawn shapes become rigid bodies with gravity (Earth/Moon/space), friction, collisions, ramps and wheels on axles. An arrow sets launch velocity and draws a trail (projectile). Arrows between shapes make flow diagrams. |
| Circuits | `circuit.js` | Drawn battery, bulbs and wires are solved with Kirchhoff/nodal analysis: series dims and parallel stays bright, plus short and open circuits and tap-to-add switches. |
| Other | `topics.js`, `sketch.js`, `doodles.js`, `buddy.js` | Wikipedia picture cards and timeline, doodle recognition, and the Inky buddy. None of these are syllabus-specific. |

**Legend.** **Covered:** the core of the unit can be explored interactively today. **Partly:** some subtopics work and the core gaps are named. **Missing:** nothing in InkLab addresses the unit yet.

## Mathematics (14 units)

| # | Unit | Status | InkLab demo, or a suggested one |
|---|---|---|---|
| 1 | Sets, relations and functions | Partly | Graph panel plots functions. *Missing:* sets and relations. Suggested: Venn diagrams from "A ∪ B", "A ∩ Bᶜ", plus an arrow diagram flagging one-one/onto and composing f∘g. |
| 2 | Complex numbers and quadratic equations | Partly | `y = ax²+bx+c` with sliders shows roots and their nature. *Missing:* Argand plane. Suggested: points/vectors for `z = a+ib` with modulus, argument, and multiplication as rotate-and-scale. |
| 3 | Matrices and determinants | Missing | Suggested: a 2×2/3×3 matrix shown as a grid transformation, the determinant as signed area/volume, and a linear system as intersecting lines/planes (consistent, inconsistent, infinite solutions). |
| 4 | Permutations and combinations | Missing | Suggested: a tile-arranger where "5P3" or "C(6,2)" lays out every arrangement or selection and counts them, with and without order. |
| 5 | Binomial theorem | Missing | Suggested: "(a+b)^n" builds Pascal's triangle and highlights the general term T(r+1) and the middle term as n slides. |
| 6 | Sequence and series | Missing | (`numberline.js` hops are a start.) Suggested: an AP/GP written in notes becomes bars or hops with a running sum, and AM ≥ GM shown geometrically. |
| 7 | Limit, continuity and differentiability | Partly | Graph panel plots the function and finds extrema. *Missing:* derivative, tangent and limits. Suggested: draggable tangent, f′ overlay, ε–δ zoom near a point, and kinks/holes flagged as non-differentiable or discontinuous. |
| 8 | Integral calculus | Missing | Suggested: "∫ from a to b" shades the area with a Riemann-sum slider, plus area between two curves and the numeric value. |
| 9 | Differential equations | Missing | Suggested: "dy/dx = …" draws a slope field. Tap a point to trace the solution curve, and use the constant as a slider. |
| 10 | Coordinate geometry | Partly | Graph panel plots lines, circles and conics in standard and implicit form, with intersections and sliders. *Missing:* focus/directrix, tangents and normals, distance/section formula, triangle centres. |
| 11 | Three-dimensional geometry | Missing | (`solid.js` already renders 3D.) Suggested: 3D axes with points and lines from vector or symmetric form, direction cosines, angle between lines, and the shortest distance between skew lines drawn. |
| 12 | Vector algebra | Missing | Suggested: draggable vectors in 2D/3D with sum, components, dot product as projection and cross product as an area-normal arrow. |
| 13 | Statistics and probability | Missing | Suggested: typed data becomes a histogram with mean/median/mode/SD markers; a dice/coin/urn simulator; a Bayes tree. |
| 14 | Trigonometry | Partly | Graphs of sin/cos/tan with A/B sliders, and both sides of an identity plotted to compare. *Missing:* unit circle and inverse-trig principal ranges. |

**Mathematics: 0 covered + 5 partly + 9 missing = 14.**

## Physics (20 units)

| # | Unit | Status | InkLab demo, or a suggested one |
|---|---|---|---|
| 1 | Units and measurements | Missing | Suggested: a dimensional-analysis checker. A typed formula is reduced to [M L T …] and both sides are compared, with significant-figure and error propagation. |
| 2 | Kinematics | Partly | Living physics: an arrow-launched projectile with a trail under Earth/Moon gravity. *Missing:* numbers and graphs. Suggested: live x-t/v-t plots, range/height readouts and relative velocity. |
| 3 | Laws of motion | Partly | Living physics has gravity, friction, ramps and collisions. *Missing:* free-body diagrams, a friction coefficient slider, and a banked road. |
| 4 | Work, energy and power | Partly | Living physics collisions. *Missing:* KE/PE bars, a spring, a vertical circle, a restitution slider for elastic vs inelastic. |
| 5 | Rotational motion | Partly | Living physics: wheels on axles roll. *Missing:* torque, moment of inertia, centre-of-mass marker, rolling races (ring vs disc vs sphere). |
| 6 | Gravitation | Missing | (Gravity toggle only.) Suggested: an orbit sandbox showing Kepler's laws, orbital/escape speed, and g against height and depth. |
| 7 | Properties of solids and liquids | Missing | Suggested: Bernoulli tube, Stokes terminal velocity, capillary rise, stress–strain curve, calorimetry mixing. |
| 8 | Thermodynamics | Missing | Suggested: a PV-diagram piston with isothermal, adiabatic, isobaric and isochoric processes, shaded work and Q/ΔU/W bookkeeping. |
| 9 | Kinetic theory of gases | Missing | Suggested: a particle box whose pressure and temperature come from collisions, a Maxwell speed histogram and v_rms. |
| 10 | Oscillations and waves | Partly | Animated `y = A sin x + B` and the *quantum* harmonic oscillator. *Missing:* classical SHM (spring, pendulum), travelling and standing waves, organ pipes, beats. |
| 11 | Electrostatics | **Covered** | `electro.js`: draggable point charges with field lines, a potential map, equipotentials, Coulomb forces and an E/V probe; a dipole swinging in a uniform field (τ, U); Gauss's law for a point charge, shell, sphere, line and sheet; a parallel-plate capacitor with dielectric and battery on or off. *Still missing:* capacitors in series and parallel, conductors and polarisation. |
| 12 | Current electricity | Partly | `circuit.js` solves Kirchhoff for drawn batteries, bulbs and wires. *Missing:* resistor values, emf and internal resistance, ammeter/voltmeter readings, Wheatstone/metre bridge. |
| 13 | Magnetic effects of current and magnetism | Missing | Suggested: B field of a wire, loop and solenoid, and a charge in B (circle/helix) with the Lorentz force. |
| 14 | EMI and alternating currents | Missing | Suggested: a magnet through a coil with flux, EMF and Lenz direction; an LCR phasor diagram with resonance. |
| 15 | Electromagnetic waves | Missing | (Bohr photons already show visible colours.) Suggested: a spectrum strip with a wavelength slider and a 3D E⊥B wave. |
| 16 | Optics | Partly | The quantum double and single slit give Young's fringes and the central maximum. *Missing:* ray optics. Suggested: an optical bench with mirrors, lenses, prism and TIR, a draggable object and live image formula. |
| 17 | Dual nature of matter and radiation | Partly | de Broglie matter wave, electron double slit, photons. *Missing:* photoelectric effect (frequency/intensity sliders, stopping potential, KE vs ν graph). |
| 18 | Atoms and nuclei | Partly | Bohr energy levels and the hydrogen spectrum series; alpha decay as tunnelling. *Missing:* Rutherford scattering, binding energy per nucleon curve, fission/fusion, decay. |
| 19 | Electronic devices | Missing | Suggested: drawn logic gates with truth tables, and a diode I-V curve with a rectifier output. |
| 20 | Experimental skills | Missing | Suggested: virtual vernier and screw gauge readings; metre bridge and resonance tube reusing units 10 and 12. |

**Physics: 1 covered + 9 partly + 10 missing = 20.**

## Chemistry (20 units)

| # | Unit | Status | InkLab demo, or a suggested one |
|---|---|---|---|
| 1 | Some basic concepts in chemistry | Partly | Reactions: exact balancing, atom tally, mass check and molar mass. *Missing:* mole/limiting-reagent arithmetic, empirical formula from % composition. |
| 2 | Atomic structure | **Covered** | Atoms with shells and configuration (Aufbau, exceptions); hydrogen orbitals s/p/d with quantum numbers; Bohr levels and spectrum; de Broglie; uncertainty. (Photoelectric effect missing, see Physics 17.) |
| 3 | Chemical bonding and molecular structure | Partly | Molecule viewer with VSEPR shape, bond angle, lone pairs, dipole/polarity; ionic lattice. *Missing:* hybridisation labels, MO diagram with bond order and magnetism, resonance structures. |
| 4 | Chemical thermodynamics | Missing | Suggested: a Hess's-law energy ladder from typed ΔH steps; ΔG = ΔH − TΔS plotted against T with the spontaneity crossover. |
| 5 | Solutions | Missing | Suggested: a Raoult's law vapour-pressure plot (ideal and deviations); colligative sliders with the van't Hoff factor. |
| 6 | Equilibrium | Missing | Suggested: a reacting particle box that shifts under Le Chatelier; a titration curve and pH scale with buffer and K_sp. |
| 7 | Redox reactions and electrochemistry | Partly | The balancer handles charged species and half-reactions with e⁻. *Missing:* oxidation numbers per atom, a galvanic cell with E°, Nernst and electron flow. |
| 8 | Chemical kinetics | Missing | Suggested: concentration-time curves for zero and first order with half-life markers; an Arrhenius slider on an energy profile. |
| 9 | Periodicity | Partly | Any element gives its atom, configuration and group. *Missing:* an interactive periodic table with trend heatmaps (radius, IE, EA, EN). |
| 10 | p-block elements | Partly | VSEPR shapes of XeF₄, XeF₂, ClF₃, SF₄, PCl₅, BF₃, SO₃, O₃, PH₃. *Missing:* group trends and the unique behaviour of the first element. |
| 11 | d- and f-block elements | Partly | Transition-metal configurations with Cr/Cu exceptions, and KMnO₄ in the molecule list. *Missing:* oxidation-state and colour/magnetism trends, lanthanoid contraction. |
| 12 | Coordination compounds | Missing | Suggested: [Co(NH₃)₆]³⁺ in 3D (octahedral/tetrahedral/square planar), geometric and optical isomers, CFT d-orbital splitting with electrons filling and the spin-only μ. |
| 13 | Purification and characterisation of organic compounds | Missing | Suggested: animated chromatography and distillation; % composition → empirical formula calculator. |
| 14 | Some basic principles of organic chemistry | Partly | 3D organic molecules from SMILES. *Missing:* IUPAC name ↔ structure, isomer explorer, inductive/resonance/hyperconjugation arrows, carbocation stability. |
| 15 | Hydrocarbons | Partly | Alkanes, ethene, ethyne, benzene, toluene, cyclohexane in 3D, and combustion balancing. *Missing:* Newman/sawhorse rotation of ethane, mechanism steps (Markovnikov, electrophilic substitution). |
| 16 | Organic compounds containing halogens | Partly | Chloroform, CCl₄ and chloromethane in 3D. *Missing:* an SN1/SN2 mechanism animation (Walden inversion). |
| 17 | Organic compounds containing oxygen | Partly | Alcohols, phenol, ether, formaldehyde, acetone, acids and esters in 3D. *Missing:* named reactions such as aldol and Cannizzaro, and acidity comparisons. |
| 18 | Organic compounds containing nitrogen | Partly | Methylamine, urea and HCN in 3D. *Missing:* aniline/diazonium, 1°/2°/3° amine identification, basicity order. |
| 19 | Biomolecules | Partly | Glucose, sucrose, glycine, alanine and DNA/RNA bases in 3D. *Missing:* open-chain ↔ ring forms, peptide bond formation, protein structure levels. |
| 20 | Principles related to practical chemistry | Missing | Suggested: a virtual titration (indicator colour change, KMnO₄ end point) and a salt-analysis flowchart for the listed cations and anions. |

**Chemistry: 1 covered + 12 partly + 7 missing = 20.**

## Totals

| Subject | Covered | Partly | Missing | Units |
|---|---|---|---|---|
| Mathematics | 0 | 5 | 9 | 14 |
| Physics | 1 | 9 | 10 | 20 |
| Chemistry | 1 | 12 | 7 | 20 |
| **All** | **2** | **26** | **26** | **54** |

Most "partly" rows reach the unit's *pictures* but not the *JEE problem* (numbers, formulas, edge cases). That is why so little is fully covered even though several demos are deep.

## Top 10 gaps to build first

Ranked by how often the topic shows up in JEE Main papers and how well it suits a live board. Question counts are rough per-paper figures from common past-paper analyses (25 questions per subject). They were not verified in this pass.

| Rank | Gap (units) | ~Qs/paper | Why it fits the board |
|---|---|---|---|
| 1 | ✅ *Built 2026-12-04* **Electrostatics sandbox**: charges, field lines, equipotentials, dipole, capacitors (Phys 11) | 3–4 | The heaviest physics unit and an invisible concept, so dragging charges and seeing fields is what a board does best. |
| 2 | **Calculus on the graph**: area under/between curves, definite integrals, tangent/derivative, maxima (Math 7, 8) | 5–7 | The largest math block, and it extends `graph.js` directly (shading and key points already exist). |
| 3 | **Conics toolkit**: focus, directrix, eccentricity slider, tangents/normals, chords (Math 10) | 4–5 | Conics already plot. Adding their geometry turns plots into JEE-style problems. |
| 4 | **Vectors and 3D lines**: dot/cross products, direction cosines, skew-line shortest distance (Math 11, 12) | 3–4 | Reuses the `solid.js` 3D renderer, and spatial intuition is exactly what students lack here. |
| 5 | **Thermo and gases**: PV-diagram piston plus particle box, ΔH/ΔG ladder (Phys 8, 9; Chem 4) | 3–4 across both subjects | One engine serves three units in two subjects. |
| 6 | **Magnetism, induction and AC**: B fields, charge in B, Lenz, LCR phasors (Phys 13, 14) | 3–4 | Dynamic, directional ideas that static textbook figures handle badly. |
| 7 | **Coordination compounds and CFT**: 3D complexes, isomers, d-splitting, spin-only μ (Chem 12) | 2–3 | Builds on the molecule viewer and electron configurations already present. Questions on it come up very reliably. |
| 8 | **Ray optics bench**: mirrors, lenses, prism, TIR with live formula (Phys 16) | 2–3 | Drag the object and watch the image move. This is very visual and pairs with the existing slit demo. |
| 9 | **Equilibrium and pH**: Le Chatelier box, titration curve, buffers (Chem 6) | 2–3 | Shifting equilibria and titration curves are naturally animated. Also covers practical chemistry (Chem 20). |
| 10 | **Matrices and determinants**: grid transforms, det as area, systems as planes (Math 3) | 2–3 | Turns symbol-heavy rules into geometry. Any typed matrix can drive it. |

**Runners-up:** MO diagrams and hybridisation labels on the molecule viewer (Chem 3, cheap to add), photoelectric effect (Phys 17), kinetics curves (Chem 8), probability simulator (Math 13), classical SHM and standing waves (Phys 10).

Each of these should follow InkLab's rule of *general input*: the demo opens from whatever the notes say (an equation, a formula, a drawn diagram) and is not tuned to one example.
