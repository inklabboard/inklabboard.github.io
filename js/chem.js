// Chemistry on the playground. Whatever is written in the notes decides what appears:
//   a reaction ("CH4 + 2O2 → CO2 + 2H2O", "hydrogen + oxygen → water") is balanced,
//     checked atom by atom and acted out: the atoms let go and regroup into the products;
//   a molecule ("water", "H2O", "caffeine", "SO4 2-") turns in 3D with its shape, bond
//     angle, lone pairs and polarity;
//   an element ("sodium", "Na+", "carbon-14") is drawn as an atom, shell by shell.
// Formulas are parsed for real (brackets, hydrates, charges, states), reactions are
// balanced exactly (rational null space, charge included), shapes come from VSEPR, and
// structures of named molecules come from SMILES relaxed into 3D.

import { phase, holdMath, skipIntro, revealCaption } from './reveal.js';
import { uid } from './util.js';
import { panel, label, chips } from './quantum.js';

const TAU = Math.PI * 2;
const C = { text: '#e9eef2', muted: '#94a2ad', good: '#3ddc97', bad: '#ff9f43', coef: '#ffd23f', accent: '#5fb6ff' };

// ---------- the elements ----------
const SYM = `H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn
Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd
Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th
Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og`.split(/\s+/);
const NAME = `hydrogen helium lithium beryllium boron carbon nitrogen oxygen fluorine neon sodium
magnesium aluminium silicon phosphorus sulfur chlorine argon potassium calcium scandium titanium
vanadium chromium manganese iron cobalt nickel copper zinc gallium germanium arsenic selenium
bromine krypton rubidium strontium yttrium zirconium niobium molybdenum technetium ruthenium
rhodium palladium silver cadmium indium tin antimony tellurium iodine xenon caesium barium
lanthanum cerium praseodymium neodymium promethium samarium europium gadolinium terbium
dysprosium holmium erbium thulium ytterbium lutetium hafnium tantalum tungsten rhenium osmium
iridium platinum gold mercury thallium lead bismuth polonium astatine radon francium radium
actinium thorium protactinium uranium neptunium plutonium americium curium berkelium
californium einsteinium fermium mendelevium nobelium lawrencium rutherfordium dubnium
seaborgium bohrium hassium meitnerium darmstadtium roentgenium copernicium nihonium flerovium
moscovium livermorium tennessine oganesson`.split(/\s+/);
const MASS = [1.008, 4.0026, 6.94, 9.0122, 10.81, 12.011, 14.007, 15.999, 18.998, 20.180,
  22.990, 24.305, 26.982, 28.085, 30.974, 32.06, 35.45, 39.948, 39.098, 40.078,
  44.956, 47.867, 50.942, 51.996, 54.938, 55.845, 58.933, 58.693, 63.546, 65.38,
  69.723, 72.630, 74.922, 78.971, 79.904, 83.798, 85.468, 87.62, 88.906, 91.224,
  92.906, 95.95, 98, 101.07, 102.91, 106.42, 107.87, 112.41, 114.82, 118.71,
  121.76, 127.60, 126.90, 131.29, 132.91, 137.33, 138.91, 140.12, 140.91, 144.24,
  145, 150.36, 151.96, 157.25, 158.93, 162.50, 164.93, 167.26, 168.93, 173.05,
  174.97, 178.49, 180.95, 183.84, 186.21, 190.23, 192.22, 195.08, 196.97, 200.59,
  204.38, 207.2, 208.98, 209, 210, 222, 223, 226, 227, 232.04,
  231.04, 238.03, 237, 244, 243, 247, 247, 251, 252, 257,
  258, 259, 266, 267, 268, 269, 270, 277, 278, 281,
  282, 285, 286, 289, 290, 293, 294, 294];
const ZOF = {};
SYM.forEach((s, i) => { ZOF[s] = i + 1; });
const ZBYNAME = {};
NAME.forEach((n, i) => { ZBYNAME[n] = i + 1; });
Object.assign(ZBYNAME, { aluminum: 13, sulphur: 16, cesium: 55 });

const CPK = {
  H: '#f4f6f8', He: '#d9ffff', Li: '#cc80ff', Be: '#c2ff00', B: '#ffb5b5', C: '#8c949c', N: '#4a6cf8', O: '#ff3b30',
  F: '#90e050', Ne: '#b3e3f5', Na: '#ab5cf2', Mg: '#8aff00', Al: '#bfa6a6', Si: '#f0c8a0', P: '#ff8000', S: '#ffe030',
  Cl: '#1ff01f', Ar: '#80d1e3', K: '#8f40d4', Ca: '#3dff00', Ti: '#bfc2c7', Cr: '#8a99c7', Mn: '#9c7ac7', Fe: '#e06633',
  Co: '#f090a0', Ni: '#50d050', Cu: '#c88033', Zn: '#7d80b0', Br: '#c03a3a', Kr: '#5cb8d1', Ag: '#c0c0c0', Sn: '#668080',
  I: '#a23ab0', Xe: '#429eb0', Ba: '#00c900', Pt: '#d0d0e0', Au: '#ffd123', Hg: '#b8b8d0', Pb: '#7a7d88', U: '#008fff',
};
const EN = { H: 2.20, Li: 0.98, Be: 1.57, B: 2.04, C: 2.55, N: 3.04, O: 3.44, F: 3.98, Na: 0.93, Mg: 1.31, Al: 1.61, Si: 1.90,
  P: 2.19, S: 2.58, Cl: 3.16, K: 0.82, Ca: 1.0, Br: 2.96, I: 2.66, Xe: 2.6, Se: 2.55, As: 2.18, Kr: 3.0, Fe: 1.83, Cu: 1.90 };
const COV = { H: 0.31, B: 0.84, C: 0.76, N: 0.71, O: 0.66, F: 0.57, Si: 1.11, P: 1.07, S: 1.05, Cl: 1.02, Br: 1.2, I: 1.39, Xe: 1.4, Se: 1.2, As: 1.19, Kr: 1.16 };
const VDW = { H: 1.2, C: 1.7, N: 1.55, O: 1.52, F: 1.47, P: 1.8, S: 1.8, Cl: 1.75, Br: 1.85, I: 1.98, Xe: 2.16 };
const en = (e) => EN[e] || 1.8;
const cov = (e) => COV[e] || 1.35;
const HAL = new Set(['F', 'Cl', 'Br', 'I', 'At']);

function category(z) {
  if ([2, 10, 18, 36, 54, 86, 118].includes(z)) return 'noble gas';
  if ([9, 17, 35, 53, 85, 117].includes(z)) return 'halogen';
  if ([3, 11, 19, 37, 55, 87].includes(z)) return 'alkali metal';
  if ([4, 12, 20, 38, 56, 88].includes(z)) return 'alkaline earth metal';
  if (z >= 57 && z <= 71) return 'lanthanide';
  if (z >= 89 && z <= 103) return 'actinide';
  if ([5, 14, 32, 33, 51, 52].includes(z)) return 'metalloid';
  if ([1, 6, 7, 8, 15, 16, 34].includes(z)) return 'nonmetal';
  if ((z >= 21 && z <= 30) || (z >= 39 && z <= 48) || (z >= 72 && z <= 80) || (z >= 104 && z <= 112)) return 'transition metal';
  return 'post-transition metal';
}
const isMetal = (z) => !['nonmetal', 'halogen', 'noble gas', 'metalloid'].includes(category(z));
function colorOf(e) {
  if (CPK[e]) return CPK[e];
  const c = category(ZOF[e] || 1);
  return /alkali/.test(c) ? '#b48cf0' : /transition/.test(c) ? '#d39a6a' : /noble/.test(c) ? '#8fd8e8' : /halogen/.test(c) ? '#7fd860' : '#e06aa8';
}

// electron configuration: Madelung order, with the usual exceptions
const ORDER = [[1, 0], [2, 0], [2, 1], [3, 0], [3, 1], [4, 0], [3, 2], [4, 1], [5, 0], [4, 2], [5, 1], [6, 0], [4, 3], [5, 2], [6, 1], [7, 0], [5, 3], [6, 2], [7, 1]];
const EXC = { 24: [4, 3, 1], 29: [4, 3, 1], 42: [5, 4, 1], 47: [5, 4, 1], 46: [5, 4, 2], 78: [6, 5, 1], 79: [6, 5, 1] };
function config(z) {
  const out = [];
  let left = z;
  for (const [n, l] of ORDER) {
    if (left <= 0) break;
    const e = Math.min(left, 4 * l + 2);
    out.push([n, l, e]);
    left -= e;
  }
  const x = EXC[z];
  if (x) {
    const s = out.find((k) => k[0] === x[0] && k[1] === 0), d = out.find((k) => k[0] === x[1] && k[1] === 2);
    if (s && d) { s[2] -= x[2]; d[2] += x[2]; }
  }
  return out.filter((k) => k[2] > 0);
}
const SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹', SUBS = '₀₁₂₃₄₅₆₇₈₉';
const sup = (s) => String(s).replace(/\d/g, (c) => SUPS[+c]).replace(/\+/g, '⁺').replace(/-/g, '⁻');
const sub = (s) => String(s).replace(/\d/g, (c) => SUBS[+c]);
const NOBLE = [2, 10, 18, 36, 54, 86];
function configText(electrons) {
  if (electrons <= 0) return '(no electrons)';
  const cfg = config(electrons);
  const core = [...NOBLE].reverse().find((n) => n < electrons);
  const rest = core ? cfg.slice(config(core).length) : cfg;
  const s = rest.map(([n, l, e]) => n + 'spdf'[l] + sup(e)).join(' ');
  return core ? `[${SYM[core - 1]}] ${s}` : s;
}
function shells(electrons) {
  const sh = [];
  for (const [n, , e] of config(Math.max(0, electrons))) sh[n - 1] = (sh[n - 1] || 0) + e;
  return Array.from(sh, (v) => v || 0);
}
function groupOf(z) {
  if (z === 2) return 18;
  if (z === 46) return 10;
  if ((z >= 57 && z <= 71) || (z >= 89 && z <= 103)) return null;
  const cfg = config(z);
  const p = Math.max(...cfg.map((k) => k[0]));
  const at = (n, l) => (cfg.find((k) => k[0] === n && k[1] === l) || [0, 0, 0])[2];
  const s = at(p, 0), pe = at(p, 1);
  const hasD = cfg.some((k) => k[0] === p - 1 && k[1] === 2) || z === 46;
  if (pe > 0) return 10 + s + pe;
  if (hasD) return s + at(p - 1, 2) + (z === 46 ? 0 : 0);
  return s;
}
const periodOf = (z) => Math.max(...config(z).map((k) => k[0]));
function valenceE(e) {
  const z = ZOF[e] || 6;
  const g = groupOf(z);
  if (z === 2) return 2;
  if (g == null) return 2;
  return g <= 2 ? g : g >= 13 ? g - 10 : 2;
}
const ION_TM = { Fe: '2+ or 3+', Cu: '1+ or 2+', Zn: '2+', Ag: '1+', Pb: '2+ or 4+', Sn: '2+ or 4+', Cr: '3+', Mn: '2+', Ni: '2+', Co: '2+', Hg: '2+', Au: '3+', Ti: '4+' };
function monoCharge(e) {
  const z = ZOF[e];
  if (!z) return 0;
  const g = groupOf(z);
  if (e === 'H') return -1; // hydride, inside a metal compound
  if (g === 1) return 1;
  if (g === 2) return 2;
  if (g === 13 && isMetal(z)) return 3;
  if (g === 15) return -3;
  if (g === 16) return -2;
  if (g === 17) return -1;
  return 0;
}
function commonIon(z) {
  const e = SYM[z - 1];
  if (ION_TM[e]) return `${e}${sup(ION_TM[e].split(' ')[0])}`;
  const q = monoCharge(e);
  if (!q || e === 'H') return e === 'H' ? 'H⁺' : '—';
  return e + sup((Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '-'));
}

// ---------- formulas ----------
function norm(s) {
  return s.replace(/[₀-₉]/g, (c) => String(SUBS.indexOf(c)))
    .replace(/[⁰-⁹⁺⁻¹²³]+/g, (m) => '^' + m.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => String(SUPS.indexOf(c))).replace(/⁺/g, '+').replace(/⁻/g, '-'))
    .replace(/[−–]/g, '-');
}
// atoms of "Ca(OH)2", "[Cu(NH3)4]", "CuSO4·5H2O"
function groupAtoms(str) {
  let i = 0;
  const rd = () => { let j = i; while (j < str.length && /\d/.test(str[j])) j++; const n = j > i ? +str.slice(i, j) : 1; i = j; return n; };
  const seq = (close) => {
    const out = {};
    while (i < str.length) {
      const ch = str[i];
      if (ch === '(' || ch === '[') {
        const want = ch === '(' ? ')' : ']';
        i++;
        const inner = seq(want);
        if (!inner || str[i] !== want) return null;
        i++;
        const n = rd();
        for (const [e, c] of Object.entries(inner)) out[e] = (out[e] || 0) + c * n;
        continue;
      }
      if (ch === ')' || ch === ']') return close ? out : null;
      if (/[A-Z]/.test(ch)) {
        let sym = ch;
        if (str[i + 1] && /[a-z]/.test(str[i + 1]) && ZOF[ch + str[i + 1]]) sym = ch + str[i + 1];
        if (!ZOF[sym]) return null;
        i += sym.length;
        if (str[i] && /[a-z]/.test(str[i])) return null;
        const n = rd();
        out[sym] = (out[sym] || 0) + n;
        continue;
      }
      return null;
    }
    return close ? null : out;
  };
  const r = seq(null);
  return r && Object.keys(r).length ? r : null;
}
function bodyAtoms(b) {
  const atoms = {};
  const parts = b.split(/[·•*]|\.(?=\d*[A-Z(])/);
  for (let k = 0; k < parts.length; k++) {
    let part = parts[k], mult = 1;
    const mm = k > 0 && part.match(/^(\d+)(?=[A-Z(\[])/);
    if (mm) { mult = +mm[1]; part = part.slice(mm[0].length); }
    const r = groupAtoms(part);
    if (!r) return null;
    for (const [e, c] of Object.entries(r)) atoms[e] = (atoms[e] || 0) + c * mult;
  }
  return atoms;
}
function prettyBody(b) {
  let out = '';
  for (let i = 0; i < b.length; i++) {
    const ch = b[i];
    out += /\d/.test(ch) && i > 0 && /[A-Za-z)\]₀-₉]/.test(out[out.length - 1]) ? SUBS[+ch] : ch === '*' || ch === '.' ? '·' : ch;
  }
  return out;
}
const chargeText = (q) => (q ? sup((Math.abs(q) > 1 ? Math.abs(q) : '') + (q > 0 ? '+' : '-')) : '');
// one species: "H2O", "Fe3+", "SO4^2-", "NaCl(aq)", "e-"
export function parseFormula(raw) {
  let s = norm(String(raw)).trim();
  if (!s) return null;
  let state = '';
  const st = s.match(/\s*\((aq|s|l|g)\)$/i);
  if (st) { state = st[1].toLowerCase(); s = s.slice(0, st.index); }
  if (/^e\^?-$/.test(s)) return { atoms: {}, charge: -1, state, body: 'e', electron: true, pretty: 'e⁻' };
  let charge = 0, body = s, m;
  if ((m = s.match(/(\s|\^)(\d*)([+-]+)$/))) {
    body = s.slice(0, m.index).trim();
    const k = m[2] ? +m[2] : m[3].length;
    charge = m[3][0] === '+' ? k : -k;
  } else if ((m = s.match(/(\d*)([+-]+)$/))) {
    const pre = s.slice(0, m.index);
    const sgn = m[2][0] === '+' ? 1 : -1;
    if (/^[A-Z][a-z]?$/.test(pre) && m[1]) { body = pre; charge = sgn * +m[1]; } // Fe3+ is iron(III)
    else { body = pre + m[1]; charge = sgn * m[2].length; } // NH4+ is ammonium
  }
  if (!body || /\s/.test(body)) return null;
  const atoms = bodyAtoms(body);
  if (!atoms) return null;
  return { atoms, charge, state, body, pretty: prettyBody(body) + chargeText(charge) + (state ? `(${state})` : '') };
}
function hill(atoms, charge = 0) {
  const ks = Object.keys(atoms).sort();
  const ord = atoms.C ? ['C', ...(atoms.H ? ['H'] : []), ...ks.filter((k) => k !== 'C' && k !== 'H')] : ks;
  return ord.map((k) => k + (atoms[k] > 1 ? atoms[k] : '')).join('') + (charge ? (charge > 0 ? '+' : '-') + Math.abs(charge) : '');
}
const molarMass = (atoms) => Object.entries(atoms).reduce((s, [e, c]) => s + MASS[ZOF[e] - 1] * c, 0);

// ---------- named molecules ----------
// [names, formula, SMILES (for anything that is not a simple centre-and-surroundings shape)]
const MOLS = [
  [['water'], 'H2O'], [['hydrogen peroxide'], 'H2O2', 'OO'], [['ammonia'], 'NH3'], [['ammonium ion', 'ammonium'], 'NH4+'],
  [['hydronium', 'hydronium ion'], 'H3O+'], [['hydroxide', 'hydroxide ion'], 'OH-'],
  [['methane', 'natural gas'], 'CH4'], [['ethane'], 'C2H6', 'CC'], [['propane'], 'C3H8', 'CCC'], [['butane'], 'C4H10', 'CCCC'],
  [['pentane'], 'C5H12', 'CCCCC'], [['hexane'], 'C6H14', 'CCCCCC'], [['octane', 'gasoline', 'petrol'], 'C8H18', 'CCCCCCCC'],
  [['ethene', 'ethylene'], 'C2H4', 'C=C'], [['propene', 'propylene'], 'C3H6', 'CC=C'], [['ethyne', 'acetylene'], 'C2H2', 'C#C'],
  [['methanol', 'methyl alcohol'], 'CH4O', 'CO'], [['ethanol', 'ethyl alcohol', 'alcohol'], 'C2H6O', 'CCO'],
  [['propanol'], 'C3H8O', 'CCCO'], [['isopropyl alcohol', 'rubbing alcohol'], 'C3H8O', 'CC(C)O'],
  [['acetic acid', 'ethanoic acid', 'vinegar'], 'C2H4O2', 'CC(=O)O'], [['formic acid'], 'CH2O2', 'OC=O'],
  [['formaldehyde', 'methanal'], 'CH2O'], [['acetone', 'propanone'], 'C3H6O', 'CC(C)=O'],
  [['benzene'], 'C6H6', 'c1ccccc1'], [['toluene'], 'C7H8', 'Cc1ccccc1'], [['phenol'], 'C6H6O', 'Oc1ccccc1'],
  [['naphthalene'], 'C10H8', 'c1ccc2ccccc2c1'], [['cyclohexane'], 'C6H12', 'C1CCCCC1'],
  [['glucose', 'blood sugar', 'dextrose'], 'C6H12O6', 'OCC1OC(O)C(O)C(O)C1O'],
  [['sucrose', 'table sugar', 'sugar'], 'C12H22O11', 'OCC1OC(OC2(CO)OC(CO)C(O)C2O)C(O)C(O)C1O'],
  [['caffeine'], 'C8H10N4O2', 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C'], [['aspirin'], 'C9H8O4', 'CC(=O)Oc1ccccc1C(=O)O'],
  [['paracetamol', 'acetaminophen'], 'C8H9NO2', 'CC(=O)Nc1ccc(O)cc1'], [['ibuprofen'], 'C13H18O2', 'CC(C)Cc1ccc(cc1)C(C)C(=O)O'],
  [['urea'], 'CH4N2O', 'NC(N)=O'], [['glycine'], 'C2H5NO2', 'NCC(=O)O'], [['alanine'], 'C3H7NO2', 'CC(N)C(=O)O'],
  [['vitamin c', 'ascorbic acid'], 'C6H8O6', 'OCC(O)C1OC(=O)C(O)=C1O'], [['citric acid'], 'C6H8O7', 'OC(=O)CC(O)(CC(=O)O)C(=O)O'],
  [['lactic acid'], 'C3H6O3', 'CC(O)C(=O)O'], [['glycerol', 'glycerin'], 'C3H8O3', 'OCC(O)CO'],
  [['ethylene glycol', 'antifreeze'], 'C2H6O2', 'OCCO'], [['diethyl ether'], 'C4H10O', 'CCOCC'],
  [['ethyl acetate'], 'C4H8O2', 'CCOC(C)=O'], [['dopamine'], 'C8H11NO2', 'NCCc1ccc(O)c(O)c1'],
  [['serotonin'], 'C10H12N2O', 'NCCc1c[nH]c2ccc(O)cc12'], [['adrenaline', 'epinephrine'], 'C9H13NO3', 'CNCC(O)c1ccc(O)c(O)c1'],
  [['nicotine'], 'C10H14N2', 'CN1CCCC1c1cccnc1'], [['adenine'], 'C5H5N5', 'Nc1ncnc2[nH]cnc12'],
  [['thymine'], 'C5H6N2O2', 'Cc1c[nH]c(=O)[nH]c1=O'], [['cytosine'], 'C4H5N3O', 'Nc1cc[nH]c(=O)n1'],
  [['guanine'], 'C5H5N5O', 'Nc1nc2[nH]cnc2c(=O)[nH]1'], [['uracil'], 'C4H4N2O2', 'O=c1cc[nH]c(=O)[nH]1'],
  [['chloroform'], 'CHCl3'], [['carbon tetrachloride'], 'CCl4'], [['chloromethane', 'methyl chloride'], 'CH3Cl'],
  [['methylamine'], 'CH5N', 'CN'], [['hydrogen cyanide'], 'HCN'], [['carbon dioxide'], 'CO2'], [['carbon monoxide'], 'CO'],
  [['oxygen gas', 'dioxygen', 'oxygen molecule'], 'O2'], [['ozone'], 'O3'], [['nitrogen gas', 'dinitrogen', 'nitrogen molecule'], 'N2'],
  [['hydrogen gas', 'dihydrogen', 'hydrogen molecule'], 'H2'], [['chlorine gas'], 'Cl2'], [['fluorine gas'], 'F2'],
  [['hydrogen chloride', 'hydrochloric acid'], 'HCl'], [['hydrogen fluoride', 'hydrofluoric acid'], 'HF'],
  [['hydrogen sulfide', 'hydrogen sulphide'], 'H2S'], [['sulfur dioxide', 'sulphur dioxide'], 'SO2'], [['sulfur trioxide'], 'SO3'],
  [['sulfur hexafluoride'], 'SF6'], [['nitrogen dioxide'], 'NO2'], [['nitric oxide', 'nitrogen monoxide'], 'NO'],
  [['nitrous oxide', 'laughing gas'], 'N2O', '[N-]=[N+]=O'], [['boron trifluoride'], 'BF3'], [['phosphorus pentachloride'], 'PCl5'],
  [['xenon tetrafluoride'], 'XeF4'], [['xenon difluoride'], 'XeF2'], [['chlorine trifluoride'], 'ClF3'], [['sulfur tetrafluoride'], 'SF4'],
  [['phosphine'], 'PH3'], [['silane'], 'SiH4'],
  [['sulfuric acid', 'sulphuric acid'], 'H2SO4', 'OS(=O)(=O)O'], [['nitric acid'], 'HNO3', 'O[N+](=O)[O-]'],
  [['phosphoric acid'], 'H3PO4', 'OP(=O)(O)O'], [['carbonic acid'], 'H2CO3', 'OC(=O)O'],
  [['sodium chloride', 'table salt', 'salt'], 'NaCl'], [['sodium hydroxide', 'lye', 'caustic soda'], 'NaOH'],
  [['potassium chloride'], 'KCl'], [['potassium hydroxide'], 'KOH'], [['calcium carbonate', 'limestone', 'chalk'], 'CaCO3'],
  [['calcium chloride'], 'CaCl2'], [['calcium hydroxide', 'slaked lime', 'limewater'], 'Ca(OH)2'], [['calcium oxide', 'quicklime'], 'CaO'],
  [['magnesium oxide'], 'MgO'], [['sodium bicarbonate', 'baking soda', 'sodium hydrogen carbonate'], 'NaHCO3'],
  [['sodium carbonate', 'washing soda'], 'Na2CO3'], [['copper sulfate', 'copper(ii) sulfate', 'copper sulphate'], 'CuSO4'],
  [['iron oxide', 'iron(iii) oxide', 'rust'], 'Fe2O3'], [['silver nitrate'], 'AgNO3'], [['ammonium chloride'], 'NH4Cl'],
  [['ammonium nitrate'], 'NH4NO3'], [['potassium permanganate'], 'KMnO4'], [['aluminium oxide', 'aluminum oxide'], 'Al2O3'],
  [['silicon dioxide', 'silica', 'quartz'], 'SiO2'], [['sulfate', 'sulfate ion', 'sulphate'], 'SO4^2-'], [['nitrate', 'nitrate ion'], 'NO3-'],
  [['carbonate', 'carbonate ion'], 'CO3^2-'], [['phosphate', 'phosphate ion'], 'PO4^3-'],
];
const BYNAME = new Map(), BYHILL = new Map();
for (const [names, f, smi] of MOLS) {
  const pf = parseFormula(f);
  const rec = { name: names[0], f, smi, pf };
  for (const n of names) BYNAME.set(n, rec);
  const k = hill(pf.atoms, pf.charge);
  if (!BYHILL.has(k)) BYHILL.set(k, rec);
}
const NAMES_LONGEST = [...BYNAME.keys()].sort((a, b) => b.length - a.length);
const DIATOMIC = { hydrogen: 'H2', nitrogen: 'N2', oxygen: 'O2', fluorine: 'F2', chlorine: 'Cl2', bromine: 'Br2', iodine: 'I2' };

// ---------- reactions ----------
const ARROW = /\s*(⟶|→|-{1,2}>|=>|⇌|⇄|<=>|<->|⟷|\byields\b|\bgives\b|\bproduces\b|=)\s*/g;
function splitSpecies(side, off) {
  const out = [];
  const re = /\s*\+\s*(?=[\d½]*\s*(?:[A-Za-z(\[]))/g;
  let last = 0, m;
  const push = (a, b) => {
    const raw = side.slice(a, b);
    const lead = raw.length - raw.trimStart().length;
    const t = raw.trim();
    if (t) out.push({ text: t, start: off + a + lead, end: off + a + lead + t.length });
  };
  while ((m = re.exec(side))) {
    // "Na+ + Cl-": the first + belongs to the ion
    if (m.index > 0 && side[m.index - 1] === '^') continue;
    if (/\s/.test(m[0][0]) || /[\w)\]⁺⁻₀-₉⁰-⁹]/.test(side[m.index - 1] || '')) {
      const before = side.slice(last, m.index);
      if (!before.trim()) continue;
      push(last, m.index);
      last = m.index + m[0].length;
    }
  }
  push(last, side.length);
  return out;
}
function speciesOf(tok, words) {
  const m = tok.text.match(/^(\d+(?:\/\d+)?|½)\s*(?=\S)/);
  let coef = null, cs = tok.start, fs = tok.start, body = tok.text;
  if (m) { coef = m[1] === '½' ? 0.5 : m[1].includes('/') ? +m[1].split('/')[0] / +m[1].split('/')[1] : +m[1]; fs = tok.start + m[0].length; body = tok.text.slice(m[0].length); }
  let pf = parseFormula(body);
  let named = null;
  if (!pf && words) {
    const w = body.toLowerCase().replace(/\s+/g, ' ').replace(/^(a|an|the)\s+/, '').replace(/\s*\((aq|s|l|g)\)$/, '').trim();
    const rec = BYNAME.get(w) || (DIATOMIC[w] ? { f: DIATOMIC[w], name: w } : null) || (ZBYNAME[w] ? { f: SYM[ZBYNAME[w] - 1], name: w } : null);
    if (rec) { pf = parseFormula(rec.f); named = rec.name; }
  }
  if (!pf) return null;
  return { coef, cs, ce: m ? tok.start + m[1].length : tok.start, fs, fe: tok.end, pf, named };
}
// a whole line as a reaction, or null
export function parseReaction(line) {
  if (!line || line.includes('\n') || line.length > 160) return null;
  const arrows = [...line.matchAll(ARROW)];
  if (arrows.length !== 1) return null;
  const a = arrows[0];
  const sym = a[1];
  // a short lead-in label: "Combustion: CH4 + …", "When methane burns: …"
  let off = 0;
  const colon = line.lastIndexOf(':', a.index);
  if (colon > 0 && line.slice(0, colon).trim().split(/\s+/).length <= 4) off = colon + 1;
  const L = line.slice(off, a.index), R = line.slice(a.index + a[0].length);
  const words = !/[=]/.test(sym);
  const ls = splitSpecies(L, off).map((t) => speciesOf(t, words));
  const rs = splitSpecies(R, a.index + a[0].length).map((t) => speciesOf(t, words));
  if (!ls.length || !rs.length || ls.some((s) => !s) || rs.some((s) => !s)) return null;
  const all = [...ls.map((s) => ({ ...s, side: 0 })), ...rs.map((s) => ({ ...s, side: 1 }))];
  const elsOf = (arr) => new Set(arr.flatMap((s) => Object.keys(s.pf.atoms)));
  const le = elsOf(ls), re = elsOf(rs);
  if (sym === '=' || /yields|gives|produces/.test(sym)) {
    // "=" is everywhere in maths: only a chemical equation if both sides hold the same elements
    // and it looks chemical (a subscript, a charge or two species)
    if (le.size !== re.size || [...le].some((e) => !re.has(e))) return null;
    if (!all.some((s) => /\d|[+-]/.test(s.pf.body + s.pf.charge) && Object.keys(s.pf.atoms).length + (s.pf.charge ? 1 : 0) > 0) && all.length < 3) return null;
    if (!all.some((s) => /\d/.test(s.pf.body) || Object.keys(s.pf.atoms).length > 1)) return null;
  }
  if (all.every((s) => s.named == null && Object.keys(s.pf.atoms).length === 1 && !/\d/.test(s.pf.body) && !s.pf.charge) && all.length < 3) return null;
  return { species: all, arrow: /⇌|⇄|<=>|<->|⟷/.test(sym) ? '⇌' : '→', arrowAt: [a.index, a.index + a[0].length], off };
}
export const isChemLine = (t) => !!parseReaction(t);

// exact balancing: the null space of the element (and charge) matrix
const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a || 1; };
const fr = (n, d = 1) => { if (d < 0) { n = -n; d = -d; } const g = gcd(n, d); return [n / g, d / g]; };
const fsub = (a, b) => fr(a[0] * b[1] - b[0] * a[1], a[1] * b[1]);
const fmul = (a, b) => fr(a[0] * b[0], a[1] * b[1]);
const fdiv = (a, b) => fr(a[0] * b[1], a[1] * b[0]);
export function balance(species) {
  const els = [...new Set(species.flatMap((s) => Object.keys(s.pf.atoms)))];
  const rows = els.map((e) => species.map((s) => (s.pf.atoms[e] || 0) * (s.side ? -1 : 1)));
  if (species.some((s) => s.pf.charge)) rows.push(species.map((s) => s.pf.charge * (s.side ? -1 : 1)));
  const n = species.length;
  const M = rows.map((r) => r.map((v) => fr(v)));
  const piv = [];
  let r = 0;
  for (let c = 0; c < n && r < M.length; c++) {
    let p = r;
    while (p < M.length && M[p][c][0] === 0) p++;
    if (p === M.length) continue;
    [M[r], M[p]] = [M[p], M[r]];
    const pv = M[r][c];
    M[r] = M[r].map((v) => fdiv(v, pv));
    for (let k = 0; k < M.length; k++) if (k !== r && M[k][c][0] !== 0) { const f = M[k][c]; M[k] = M[k].map((v, j) => fsub(v, fmul(f, M[r][j]))); }
    piv.push(c);
    r++;
  }
  const free = [...Array(n).keys()].filter((c) => !piv.includes(c));
  if (!free.length) return null;
  const x = Array(n).fill(null);
  for (const f of free) x[f] = fr(1);
  piv.forEach((c, i) => {
    let v = fr(0);
    for (const f of free) v = fsub(v, M[i][f]);
    x[c] = v;
  });
  const L = x.reduce((l, v) => (l * v[1]) / gcd(l, v[1]), 1);
  let ints = x.map((v) => (v[0] * L) / v[1]);
  const g = ints.reduce((a, b) => gcd(a, b));
  ints = ints.map((v) => v / g);
  if (ints.some((v) => v <= 0 || !Number.isFinite(v))) return null;
  return ints;
}
function tally(species, coefs) {
  const t = {};
  species.forEach((s, i) => {
    for (const [e, c] of Object.entries(s.pf.atoms)) { t[e] = t[e] || [0, 0]; t[e][s.side] += c * coefs[i]; }
  });
  return t;
}
function kindOfReaction(sp) {
  const L = sp.filter((s) => !s.side), R = sp.filter((s) => s.side);
  const key = (s) => hill(s.pf.atoms);
  const isEl = (s) => Object.keys(s.pf.atoms).length === 1;
  if (L.some((s) => s.pf.electron)) return 'reduction (electrons gained)';
  if (R.some((s) => s.pf.electron)) return 'oxidation (electrons lost)';
  if (L.some((s) => key(s) === 'O2') && L.some((s) => s.pf.atoms.C && s.pf.atoms.H) && R.some((s) => key(s) === 'CO2')) return 'combustion';
  if (L.some((s) => key(s) === 'O2') && L.some((s) => s.pf.atoms.C) && R.some((s) => key(s) === 'CO2')) return 'combustion';
  const acid = (s) => s.pf.atoms.H && !s.pf.atoms.C && /^H/.test(s.pf.body) && Object.keys(s.pf.atoms).length > 1;
  const base = (s) => /OH/.test(s.pf.body) && Object.keys(s.pf.atoms).some((e) => isMetal(ZOF[e]));
  if (L.length === 2 && L.some(acid) && L.some(base) && R.some((s) => key(s) === 'H2O')) return 'neutralization (acid + base → salt + water)';
  if (R.length === 1 && L.length >= 2) return 'synthesis (A + B → AB)';
  if (L.length === 1 && R.length >= 2) return 'decomposition (AB → A + B)';
  if (L.length === 2 && R.length === 2 && L.filter(isEl).length === 1 && R.filter(isEl).length === 1) return 'single replacement';
  if (L.length === 2 && R.length === 2 && !L.some(isEl) && !R.some(isEl)) return 'double replacement';
  return '';
}
const speciesText = (s, c) => (c && c !== 1 ? c : '') + s.pf.pretty;
function eqText(sp, coefs, arrow) {
  const side = (k) => sp.map((s, i) => [s, i]).filter(([s]) => s.side === k).map(([s, i]) => speciesText(s, coefs[i])).join(' + ');
  return `${side(0)} ${arrow} ${side(1)}`;
}
// study a reaction line: what is balanced, what isn't, and the balanced form
function study(line) {
  const R = parseReaction(line);
  if (!R) return null;
  const sp = R.species;
  const typed = sp.map((s) => s.coef || 1);
  const t = tally(sp, typed);
  const onlyL = Object.keys(t).filter((e) => t[e][1] === 0), onlyR = Object.keys(t).filter((e) => t[e][0] === 0);
  const charge = sp.reduce((q, s, i) => q + (s.side ? -1 : 1) * s.pf.charge * typed[i], 0);
  const balancedNow = Object.values(t).every(([a, b]) => Math.abs(a - b) < 1e-9) && Math.abs(charge) < 1e-9;
  const bal = onlyL.length || onlyR.length ? null : balance(sp);
  return { R, sp, typed, t, onlyL, onlyR, balancedNow, bal, kind: kindOfReaction(sp), anyCoef: sp.some((s) => s.coef != null) };
}
const nameEls = (els) => els.map((e) => e).join(', ');

// the note written beside a line in the notes: how the chemistry checks out
export function chemNote(text) {
  const S = study(text);
  if (S) {
    const { sp, typed, t, onlyL, onlyR, balancedNow, bal, kind, anyCoef, R } = S;
    const k = kind ? ' · ' + kind.split(' (')[0] : '';
    if (onlyL.length) return { note: `✗ ${nameEls(onlyL)} ${onlyL.length > 1 ? 'are' : 'is'} on the left but not the right`, ok: false };
    if (onlyR.length) return { note: `✗ ${nameEls(onlyR)} ${onlyR.length > 1 ? 'appear' : 'appears'} from nowhere on the right`, ok: false };
    if (balancedNow) {
      if (bal && bal.some((v, i) => v !== typed[i])) return { note: `✓ balanced${k} (simplest: ${eqText(sp, bal, R.arrow)})`, ok: true };
      return { note: `✓ balanced${k}`, ok: true };
    }
    if (!bal) return { note: '✗ this can’t be balanced as written', ok: false };
    const off = Object.entries(t).filter(([, [a, b]]) => a !== b).map(([e, [a, b]]) => `${e}: ${a} → ${b}`).slice(0, 2).join(', ');
    if (!anyCoef) return { note: `balanced: ${eqText(sp, bal, R.arrow)}`, ok: null };
    return { note: `✗ not balanced (${off}) · balanced: ${eqText(sp, bal, R.arrow)}`, ok: false };
  }
  // a short line that is just a molecule or an element: name it
  if (text.trim().split(/\s+/).length <= 4) {
    const f = findChem(text);
    if (f && f.kind === 'molecule') {
      const pf = parseFormula(f.p.f);
      const bits = [pf.pretty, f.p.name, molarMass(pf.atoms).toFixed(2) + ' g/mol'].filter((x, i, a) => x && a.indexOf(x) === i);
      return { note: bits.join(' · '), ok: null };
    }
    if (f && f.kind === 'atom') {
      const z = f.p.z, q = f.p.charge || 0;
      const ionTxt = q ? ` ion · ${pl(z, 'proton')}, ${pl(z - q, 'electron')}` : f.p.A ? ` · ${pl(z, 'proton')}, ${pl(f.p.A - z, 'neutron')}` : ` · ${pl(z, 'proton')}`;
      return { note: `${SYM[z - 1]}${chargeText(q)} · ${NAME[z - 1]}${ionTxt}`, ok: null };
    }
  }
  return null;
}
// "2H2 + O2 -> 2H2O" is written back as "2H₂ + O₂ → 2H₂O"; formulas in prose get subscripts
export function prettyChemLine(text) {
  if (!text || text.includes('\n')) return text;
  const R = parseReaction(text);
  if (R) {
    const side = (k) => R.species.filter((s) => s.side === k).map((s) => {
      const raw = text.slice(s.cs, s.fe);
      if (s.named) return raw;
      return (s.coef != null ? text.slice(s.cs, s.fs).trim() : '') + s.pf.pretty;
    }).join(' + ');
    return text.slice(0, R.off).trimEnd() + (R.off ? ' ' : '') + `${side(0)} ${R.arrow} ${side(1)}`;
  }
  // a line that is just an ion ("Na+", "SO4 2-"): write its charge properly
  const whole = text.trim().match(/^[A-Z][A-Za-z0-9()]*(\s?\^?\d?[+-])$/);
  if (whole) { const pf = parseFormula(text.trim()); if (pf && pf.charge) return pf.pretty; }
  return text.replace(/(?<![\w])([A-Z][A-Za-z0-9()]*\d[A-Za-z0-9()]*)(?![\w])/g, (m) => {
    const pf = parseFormula(m);
    return pf && Object.keys(pf.atoms).length >= 1 && /[A-Za-z)]\d/.test(m) ? pf.pretty : m;
  });
}
// the coefficient (or the place for one) under a character of a reaction line
export function chemCoefAt(text, idx) {
  const R = parseReaction(text);
  if (!R) return null;
  const s = R.species.find((k) => idx >= k.cs && idx < k.fe);
  if (!s || s.named) return null;
  return { start: s.cs, end: s.ce, txt: s.coef != null ? text.slice(s.cs, s.ce) : '', v: s.coef || 1, hs: s.cs, he: s.fe, dec: 0 };
}

// ---------- finding chemistry in a line ----------
const CUE = /\b(atoms?|elements?|protons?|neutrons?|electrons?|ions?|atomic|shells?|periodic|isotopes?|nucleus|valence|metal)\b/i;
const AMBIG = new Set(['lead', 'tin', 'iron', 'gold', 'silver', 'mercury', 'copper', 'nickel', 'zinc', 'carbon', 'neon']);
const GASCUE = /\b(gas|molecules?|diatomic|breathe|breathing|release[sd]?|produce[sd]?|bubbles?)\b/i;
export function findChem(line) {
  if (!line || line.includes('\n')) return null;
  const R = parseReaction(line);
  if (R) return { kind: 'reaction', p: { line: line.trim() }, title: 'Reaction' };
  const low = line.toLowerCase();
  // a formula written in the line ("H2O", "C6H12O6", "SO4 2-", "NaCl")
  const shouting = (line.match(/\b[A-Z]{2,}\b/g) || []).length >= 2;
  const toks = [...line.matchAll(/(?<![\w])([A-Z(\[][A-Za-z0-9()\[\]₀-₉·]*(?:\s?(?:\^?\d?[+\-⁺⁻]|[⁰-⁹]+[⁺⁻]))?)(?![\w])/g)];
  let best = null;
  for (const m of toks) {
    const pf = parseFormula(m[1]);
    if (!pf) continue;
    const kinds = Object.keys(pf.atoms).length, n = Object.values(pf.atoms).reduce((a, b) => a + b, 0);
    const digit = /\d|[₀-₉]/.test(m[1]);
    const known = BYHILL.get(hill(pf.atoms, pf.charge));
    if (n === 1 && !pf.charge) continue; // a lone symbol: maybe an atom, decided below
    if (!digit && !known && !pf.charge) continue; // "OK", "NO WAY"
    if (!digit && shouting) continue;
    if (kinds === 1 && !digit && !pf.charge) continue;
    if (n === 1 && pf.charge) {
      const alone = line.trim() === m[1].trim() && !/[+-]{2}$/.test(m[1]);
      if (alone || /[⁺⁻^]/.test(m[1]) || CUE.test(line)) best = best || { atomIon: pf };
      continue;
    }
    best = { pf, known, at: m.index };
    break;
  }
  if (best && best.pf) {
    const rec = best.known;
    return { kind: 'molecule', p: { f: hillish(best.pf), name: rec ? rec.name : '', smi: rec ? rec.smi : null }, title: rec ? cap(rec.name) : best.pf.pretty };
  }
  // a molecule by name ("water", "carbon dioxide", "caffeine")
  for (const n of NAMES_LONGEST) {
    const i = low.search(new RegExp(`\\b${n.replace(/[()]/g, '\\$&')}\\b`));
    if (i < 0) continue;
    const rec = BYNAME.get(n);
    return { kind: 'molecule', p: { f: rec.f, name: rec.name, smi: rec.smi }, title: cap(rec.name) };
  }
  // an ion of one element ("Na+", "Cl⁻")
  if (best && best.atomIon) {
    const e = Object.keys(best.atomIon.atoms)[0];
    return { kind: 'atom', p: { z: ZOF[e], charge: best.atomIon.charge }, title: NAME[ZOF[e] - 1] };
  }
  // an element: "sodium", "carbon-14", "C-14", or a line that is just "Na"
  const iso = line.match(/\b([A-Za-z]+)[-\s](\d{1,3})\b/);
  if (iso) {
    const z = ZBYNAME[iso[1].toLowerCase()] || (ZOF[iso[1]] && iso[1].length <= 2 ? ZOF[iso[1]] : 0);
    if (z && +iso[2] >= z && +iso[2] < z * 3 + 10) return { kind: 'atom', p: { z, charge: 0, A: +iso[2] }, title: `${NAME[z - 1]}-${iso[2]}` };
  }
  const bare = line.trim().match(/^([A-Z][a-z]?)$/);
  if (bare && ZOF[bare[1]] && bare[1] !== 'I' && bare[1] !== 'A') return { kind: 'atom', p: { z: ZOF[bare[1]], charge: 0 }, title: NAME[ZOF[bare[1]] - 1] };
  const words = low.match(/[a-z]+/g) || [];
  for (const w of words) {
    const z = ZBYNAME[w];
    if (!z) continue;
    if (AMBIG.has(w) && !CUE.test(line)) continue;
    if (DIATOMIC[w] && GASCUE.test(line) && !CUE.test(line)) {
      const f = DIATOMIC[w];
      return { kind: 'molecule', p: { f, name: w + ' gas', smi: null }, title: cap(w) + ' gas' };
    }
    return { kind: 'atom', p: { z, charge: 0 }, title: NAME[z - 1] };
  }
  return null;
}
const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
function hillish(pf) {
  // keep the formula as written (it may carry structure: "CH3COOH"), with its charge
  return pf.body + (pf.charge ? '^' + (Math.abs(pf.charge) > 1 ? Math.abs(pf.charge) : '') + (pf.charge > 0 ? '+' : '-') : '');
}

export function newChem(spec) {
  return { type: 'chem', id: uid(), kind: spec.kind, p: { ...spec.p }, title: spec.title, x: 0, y: 0, w: 560, h: 400, _born: performance.now() };
}

// ---------- structures ----------
function mulberry(a) {
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const blen = (a, b, o) => (cov(a) + cov(b)) * (o >= 3 ? 0.78 : o >= 2 ? 0.87 : o > 1 ? 0.92 : 1);
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
const unit3 = (a) => { const l = len3(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function fromSmiles(smi) {
  const atoms = [], bonds = [], ring = {}, stack = [];
  let i = 0, prev = -1, order = 1;
  const addBond = (a, b, o) => { if (a < 0 || b < 0) return; if (o === 1 && atoms[a].arom && atoms[b].arom) o = 1.5; bonds.push({ a, b, o }); };
  while (i < smi.length) {
    const ch = smi[i];
    if (ch === '(') { stack.push(prev); i++; continue; }
    if (ch === ')') { prev = stack.pop(); i++; continue; }
    if (ch === '-') { order = 1; i++; continue; }
    if (ch === '=') { order = 2; i++; continue; }
    if (ch === '#') { order = 3; i++; continue; }
    if (ch === ':') { order = 1.5; i++; continue; }
    if (ch === '/' || ch === '\\' || ch === '@') { i++; continue; }
    if (ch === '.') { prev = -1; i++; continue; }
    if (/\d|%/.test(ch)) {
      let k;
      if (ch === '%') { k = smi.slice(i + 1, i + 3); i += 3; } else { k = ch; i++; }
      if (ring[k]) { const [a, o] = ring[k]; addBond(a, prev, order !== 1 ? order : o); delete ring[k]; } else ring[k] = [prev, order];
      order = 1;
      continue;
    }
    let atom;
    if (ch === '[') {
      const j = smi.indexOf(']', i);
      const t = smi.slice(i + 1, j);
      i = j + 1;
      const m = t.match(/^(\d*)([A-Z][a-z]?|[a-z][a-z]?)(@*)(H\d*)?([+-]+\d*)?/);
      const el = m[2];
      const ch2 = m[5] || '';
      const q = !ch2 ? 0 : (ch2[0] === '+' ? 1 : -1) * (/\d/.test(ch2) ? +ch2.replace(/[+-]/g, '') : ch2.length);
      atom = { el: el[0].toUpperCase() + el.slice(1), arom: /^[a-z]/.test(el), h: m[4] ? (m[4].length > 1 ? +m[4].slice(1) : 1) : 0, charge: q, bracket: true };
    } else {
      const two = smi.slice(i, i + 2);
      const sym = two === 'Cl' || two === 'Br' ? two : ch;
      i += sym.length;
      atom = { el: /^[a-z]$/.test(sym) ? sym.toUpperCase() : sym, arom: /^[a-z]$/.test(sym), charge: 0 };
    }
    atoms.push(atom);
    const idx = atoms.length - 1;
    addBond(prev, idx, order);
    prev = idx;
    order = 1;
  }
  // implicit hydrogens
  const VAL = { B: [3], C: [4], N: [3, 5], O: [2], P: [3, 5], S: [2, 4, 6], F: [1], Cl: [1], Br: [1], I: [1] };
  const heavy = atoms.length;
  for (let k = 0; k < heavy; k++) {
    const a = atoms[k];
    const sum = bonds.filter((b) => b.a === k || b.b === k).reduce((s, b) => s + b.o, 0);
    let h = a.h || 0;
    if (!a.bracket) {
      const vals = VAL[a.el] || [0];
      const v = a.arom ? vals[0] : vals.find((x) => x >= sum - 1e-9) || vals[vals.length - 1];
      h = Math.max(0, Math.round(v - sum));
    }
    for (let j = 0; j < h; j++) { atoms.push({ el: 'H', charge: 0 }); bonds.push({ a: k, b: atoms.length - 1, o: 1 }); }
  }
  return { atoms, bonds };
}
// size of the smallest ring through i–j–k (0 if none up to 6)
function ringThrough(nb, i, k, j) {
  let frontier = [i], seen = new Set([i, j]);
  for (let d = 1; d <= 4; d++) {
    const next = [];
    for (const u of frontier) for (const [v] of nb[u]) {
      if (v === k) return d + 2;
      if (!seen.has(v)) { seen.add(v); next.push(v); }
    }
    frontier = next;
  }
  return 0;
}
function lonePairsAt(atoms, bonds, j) {
  const sum = bonds.filter((b) => b.a === j || b.b === j).reduce((s, b) => s + b.o, 0);
  return Math.max(0, Math.floor((valenceE(atoms[j].el) - sum - (atoms[j].charge || 0)) / 2));
}
// relax a bonded graph into 3D: bond lengths, VSEPR angles, flat double bonds, no clashes
function embed(atoms, bonds, seed = 7) {
  // a few starts, flat-ish so rings don't knot; keep the one that fits best
  let best = null;
  const tries = bonds.length >= atoms.length ? 14 : 3; // rings need more luck
  for (let k = 0; k < tries; k++) {
    const r = embedOnce(atoms, bonds, seed + k * 101);
    if (!best || r.err < best.err) best = r;
    if (best.err < 0.004) break;
  }
  return best.P;
}
function embedOnce(atoms, bonds, seed) {
  const n = atoms.length, rnd = mulberry(seed);
  const R0 = 1 + Math.sqrt(n) * 0.9;
  const P = atoms.map(() => [(rnd() * 2 - 1) * R0, (rnd() * 2 - 1) * R0, (rnd() * 2 - 1) * 0.4]);
  const nb = atoms.map(() => []);
  bonds.forEach((b) => { nb[b.a].push([b.b, b.o]); nb[b.b].push([b.a, b.o]); });
  const cons = [], near = new Set();
  const key = (i, j) => (i < j ? i * 4096 + j : j * 4096 + i);
  bonds.forEach((b) => { cons.push([b.a, b.b, blen(atoms[b.a].el, atoms[b.b].el, b.o), 1]); near.add(key(b.a, b.b)); });
  // a nitrogen next to a double bond (amides, rings like caffeine's) is flat: its lone pair joins in
  const conj = (j) => nb[j].some(([k, o]) => o >= 1.5 || nb[k].some(([m, o2]) => m !== j && o2 >= 1.5));
  const domOf = (j) => {
    const d = nb[j].length + lonePairsAt(atoms, bonds, j);
    return atoms[j].el === 'N' && nb[j].length === 3 && d === 4 && conj(j) ? 3 : d;
  };
  atoms.forEach((a, j) => {
    const ns = nb[j];
    if (ns.length < 2) return;
    const dom = domOf(j);
    const deg = dom <= 2 ? 180 : dom === 3 ? 120 : dom === 4 ? 109.5 : 90;
    // small rings bend the angles: a flat five-ring has 108° inside and 126° outside
    const rs = ns.map((p, x) => ns.map((q, y) => (x < y ? ringThrough(nb, p[0], q[0], j) : 0)));
    const small = Math.min(99, ...rs.flat().filter((v) => v));
    for (let x = 0; x < ns.length; x++) for (let y = x + 1; y < ns.length; y++) {
      const [i, oi] = ns[x], [k, ok] = ns[y];
      const r = rs[x][y];
      let dg = deg;
      if (r && r <= 5) dg = r === 3 ? 60 : r === 4 ? 90 : 108;
      else if (small <= 5 && dom === 3) dg = (360 - (small === 3 ? 60 : small === 4 ? 90 : 108)) / 2;
      const ang = (dg * Math.PI) / 180;
      const Li = blen(a.el, atoms[i].el, oi), Lk = blen(a.el, atoms[k].el, ok);
      cons.push([i, k, Math.sqrt(Li * Li + Lk * Lk - 2 * Li * Lk * Math.cos(ang)), 0.6]);
      near.add(key(i, k));
    }
  });
  // atoms with three partners and no lone pair are flat (sp2); so is a bond between two of them
  const flat = atoms.map((a, j) => j).filter((j) => nb[j].length === 3 && domOf(j) === 3);
  const isFlat = new Set(flat);
  const dbl = bonds.filter((b) => nb[b.a].length > 1 && nb[b.b].length > 1 && ((b.o >= 1.5 && b.o <= 2) || (isFlat.has(b.a) && isFlat.has(b.b))));
  for (let it = 0; it < 900; it++) {
    for (const [i, j, d, w] of cons) {
      const v = sub3(P[j], P[i]);
      const L = len3(v) || 1e-6;
      const f = ((L - d) / L) * 0.5 * w;
      P[i] = add3(P[i], mul3(v, f));
      P[j] = sub3(P[j], mul3(v, f));
    }
    if (it > 40) {
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        if (near.has(key(i, j))) continue;
        const v = sub3(P[j], P[i]);
        const L = len3(v) || 1e-6;
        const m = atoms[i].el === 'H' || atoms[j].el === 'H' ? 2.25 : 2.9;
        if (L < m) { const f = ((L - m) / L) * 0.25; P[i] = add3(P[i], mul3(v, f)); P[j] = sub3(P[j], mul3(v, f)); }
      }
    }
    for (const b of dbl) {
      const others = [...nb[b.a].map((x) => x[0]), ...nb[b.b].map((x) => x[0])].filter((x) => x !== b.a && x !== b.b);
      const ref = nb[b.a].map((x) => x[0]).find((x) => x !== b.b);
      const N = unit3(cross3(sub3(P[b.b], P[b.a]), sub3(P[ref], P[b.a])));
      for (const o of others) { const dd = dot3(sub3(P[o], P[b.a]), N); P[o] = sub3(P[o], mul3(N, dd * 0.06)); }
    }
    // first relax flat on the page (rings can't knot there), then let it go 3D
    if (it < 350) for (const p of P) p[2] *= it < 300 ? 0 : 0.5;
    if (it === 350) P.forEach((p, i) => { p[2] = (rnd() - 0.5) * 0.3 * (nb[i].length >= 4 || atoms[i].el === 'H' ? 1 : 0.2); });
    for (const j of flat) {
      const [a, b, c] = nb[j].map((x) => x[0]);
      const N = unit3(cross3(sub3(P[b], P[a]), sub3(P[c], P[a])));
      const dd = dot3(sub3(P[j], P[a]), N);
      P[j] = sub3(P[j], mul3(N, dd * 0.5));
    }
  }
  let err = 0;
  for (const [i, j, d, w] of cons) { const e = len3(sub3(P[j], P[i])) - d; err += w * e * e; }
  return { P, err: err / Math.max(1, cons.length) };
}
// turn so the molecule's long axis is across and its flat face toward us
function alignPCA(pts) {
  const n = pts.length;
  const c = pts.reduce((s, p) => add3(s, p), [0, 0, 0]).map((v) => v / n);
  const Q = pts.map((p) => sub3(p, c));
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of Q) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i][j] += p[i] * p[j];
  const mv = (A, v) => [dot3(A[0], v), dot3(A[1], v), dot3(A[2], v)];
  const power = (A, v) => { for (let k = 0; k < 60; k++) v = unit3(mv(A, v)); return v; };
  const e1 = power(M, [1, 0.3, 0.2]);
  const l1 = dot3(e1, mv(M, e1));
  const M2 = M.map((row, i) => row.map((v, j) => v - l1 * e1[i] * e1[j]));
  let e2 = power(M2, [0.2, 1, 0.3]);
  e2 = unit3(sub3(e2, mul3(e1, dot3(e1, e2))));
  const e3 = cross3(e1, e2);
  return (p) => { const q = sub3(p, c); return [dot3(q, e1), dot3(q, e2), dot3(q, e3)]; };
}

const SHAPES = {
  '1,0': ['linear', '180°'], '1,1': ['linear', '180°'], '1,2': ['linear', '180°'], '1,3': ['linear', '180°'],
  '2,0': ['linear', '180°'], '3,0': ['trigonal planar', '120°'], '3,1': ['bent', '≈ 119°'],
  '4,0': ['tetrahedral', '109.5°'], '4,1': ['trigonal pyramidal', '≈ 107°'], '4,2': ['bent', '≈ 104.5°'], '4,3': ['linear', '180°'],
  '5,0': ['trigonal bipyramidal', '90° and 120°'], '5,1': ['seesaw', '≈ 90° and 117°'], '5,2': ['T-shaped', '≈ 90°'], '5,3': ['linear', '180°'],
  '6,0': ['octahedral', '90°'], '6,1': ['square pyramidal', '≈ 90°'], '6,2': ['square planar', '90°'],
};
const tv = (e) => (e === 'H' || HAL.has(e) ? 1 : ['O', 'S', 'Se'].includes(e) ? 2 : ['N', 'P'].includes(e) ? 3 : e === 'C' || e === 'Si' ? 4 : 0);
// one centre and its surroundings (H2O, NH3, SF6, XeF4, CO3²⁻ …): VSEPR, exactly
function starStruct(atoms, charge) {
  const els = Object.keys(atoms);
  const total = Object.values(atoms).reduce((a, b) => a + b, 0);
  let center;
  if (els.length === 1 && total === 3) center = els[0]; // O3, I3⁻
  else {
    const one = els.filter((e) => atoms[e] === 1 && e !== 'H').sort((a, b) => en(a) - en(b));
    if (!one.length) return null;
    center = one[0];
  }
  const terms = [];
  for (const e of els) for (let k = 0; k < (e === center ? atoms[e] - 1 : atoms[e]); k++) terms.push(e);
  if (!terms.length || terms.length > 6 || terms.some((e) => !tv(e))) return null;
  if (terms.includes('H') && terms.some((e) => tv(e) > 1) && center !== 'C') return null; // acids: H sits on O
  if (terms.includes('C')) return null;
  const V = valenceE(center);
  const half = (V + terms.reduce((s, e) => s + (2 - tv(e)), 0) - charge) / 2;
  const LP = Math.max(0, Math.ceil(half) - terms.length);
  const D = terms.length + LP;
  if (D > 6 || D < 1) return null;
  const capB = (ZOF[center] <= 10 ? 4 : 8) - LP;
  const B = Math.max(terms.length, Math.min(capB, V - 2 * LP));
  const orders = terms.map(() => 1);
  let sum = terms.length;
  while (sum < B) {
    let bi = -1, room = 0;
    terms.forEach((e, i) => { const r = tv(e) - orders[i]; if (r > room) { room = r; bi = i; } });
    if (bi < 0) break;
    orders[bi]++;
    sum++;
  }
  // domain directions
  const s3 = Math.sqrt(3) / 2;
  const T = {
    1: [[1, 0, 0]], 2: [[1, 0, 0], [-1, 0, 0]],
    3: [[0, 1, 0], [-s3, -0.5, 0], [s3, -0.5, 0]],
    4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(unit3),
    5: [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-0.5, 0, s3], [-0.5, 0, -s3]],
    6: [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]],
  }[D];
  // lone pairs: equatorial in a bipyramid, opposite each other in an octahedron
  const lpSlots = D === 5 ? [2, 3, 4].slice(0, LP) : D === 6 ? [0, 1].slice(0, LP) : [...Array(LP).keys()];
  if (D === 5 && LP > 3) return null;
  const free = T.map((_, i) => i).filter((i) => !lpSlots.includes(i));
  const A = [{ el: center, charge: 0 }], P = [[0, 0, 0]], bonds = [];
  terms.forEach((e, i) => {
    const dir = T[free[i]];
    A.push({ el: e, charge: 0 });
    P.push(mul3(dir, blen(center, e, orders[i])));
    bonds.push({ a: 0, b: A.length - 1, o: orders[i] });
  });
  const lp = lpSlots.map((k) => mul3(T[k], 0.72));
  const shape = SHAPES[`${D},${LP}`] || ['', ''];
  return { atoms: A, P, bonds, lp, center: 0, shape: terms.length === 1 ? ['linear', ''] : shape, D, LP };
}
function diatomic(a, b) {
  const pairKey = [a, b].sort().join('');
  const o = { CO: 3, NO: 2, CN: 3, NN: 3, OO: 2, HH: 1 }[pairKey] || Math.max(1, Math.min(tv(a) || 1, tv(b) || 1));
  const L = blen(a, b, o);
  return { atoms: [{ el: a, charge: 0 }, { el: b, charge: 0 }], P: [[-L / 2, 0, 0], [L / 2, 0, 0]], bonds: [{ a: 0, b: 1, o }], lp: [], shape: ['linear', ''] };
}
// anything else covalent: a tree of the heavy atoms, hydrogens where they fit, then multiple bonds
function chainStruct(atoms) {
  const heavy = [];
  for (const [e, c] of Object.entries(atoms)) if (e !== 'H') for (let k = 0; k < c; k++) heavy.push(e);
  heavy.sort((a, b) => (a === 'C' ? -1 : b === 'C' ? 1 : (tv(b) || 2) - (tv(a) || 2)));
  if (!heavy.length) return null;
  const A = heavy.map((e) => ({ el: e, charge: 0 }));
  const val = A.map((a) => tv(a.el) || (a.el === 'S' ? 2 : 2));
  const bonds = [];
  const deg = A.map(() => 0);
  const free = (i) => val[i] - bonds.filter((b) => b.a === i || b.b === i).reduce((s, b) => s + b.o, 0);
  for (let i = 1; i < A.length; i++) {
    let host = -1, best = -1;
    for (let j = 0; j < i; j++) {
      const f = free(j) - (A[j].el === 'C' && A[i].el === 'C' ? -0.5 : 0) + (j === i - 1 ? 0.25 : 0);
      if (free(j) > 0 && f > best) { best = f; host = j; }
    }
    if (host < 0) { val[i - 1]++; host = i - 1; }
    bonds.push({ a: host, b: i, o: 1 });
    deg[host]++; deg[i]++;
  }
  let H = atoms.H || 0;
  const pri = (e) => ({ O: 0, N: 1, S: 2 }[e] ?? 3);
  const order = A.map((_, i) => i).sort((a, b) => pri(A[a].el) - pri(A[b].el));
  // first give heteroatoms one H each (alcohols, amines), then fill carbons, then the rest
  for (const i of order) if (H > 0 && A[i].el !== 'C' && free(i) > 0 && (H > A.reduce((s, _, j) => s + (A[j].el === 'C' ? Math.max(0, free(j) - 1) : 0), 0))) { A.push({ el: 'H', charge: 0 }); bonds.push({ a: i, b: A.length - 1, o: 1 }); H--; }
  // unsaturation first goes to C–C (and C–O) bonds, so count what's left after H
  const totalFree = () => A.reduce((s, a, i) => s + (a.el === 'H' ? 0 : free(i)), 0);
  let guard = 0;
  while (totalFree() - H >= 2 && guard++ < 20) {
    const b = bonds.find((k) => A[k.a].el !== 'H' && A[k.b].el !== 'H' && free(k.a) > 0 && free(k.b) > 0 && k.o < 3);
    if (!b) break;
    b.o++;
  }
  for (const i of A.map((_, k) => k).sort((a, b) => free(b) - free(a))) {
    if (A[i].el === 'H') continue;
    while (H > 0 && free(i) > 0) { A.push({ el: 'H', charge: 0 }); bonds.push({ a: i, b: A.length - 1, o: 1 }); H--; }
  }
  if (H > 0) return null;
  return { atoms: A, bonds };
}
const POLY = { OH: -1, NO3: -1, NO2: -1, SO4: -2, SO3: -2, CO3: -2, HCO3: -1, PO4: -3, HPO4: -2, H2PO4: -1, ClO3: -1, ClO4: -1, ClO: -1, MnO4: -1, CrO4: -2, Cr2O7: -2, CN: -1, C2H3O2: -1, CH3COO: -1, HSO4: -1, SCN: -1 };
function ionicSplit(body) {
  let s = body.replace(/·.*$/, ''), cat, cc = 1, rest, m;
  if ((m = s.match(/^\(NH4\)(\d*)/)) || (m = s.match(/^NH4(?![\d])/))) { cat = 'NH4'; cc = m[1] ? +m[1] : 1; rest = s.slice(m[0].length); }
  else {
    m = s.match(/^([A-Z][a-z]?)(\d*)/);
    if (!m || !ZOF[m[1]] || !isMetal(ZOF[m[1]])) return null;
    cat = m[1]; cc = m[2] ? +m[2] : 1; rest = s.slice(m[0].length);
  }
  if (!rest) return null;
  let an, ac;
  if ((m = rest.match(/^\((.+)\)(\d*)$/))) { an = m[1]; ac = m[2] ? +m[2] : 1; }
  else if ((m = rest.match(/^([A-Z][a-z]?)(\d*)$/)) && ZOF[m[1]]) { an = m[1]; ac = m[2] ? +m[2] : 1; }
  else { an = rest; ac = 1; }
  if (!groupAtoms(an)) return null;
  let aq = POLY[an];
  if (aq == null) { if (/^[A-Z][a-z]?$/.test(an)) aq = monoCharge(an); else return null; }
  if (!aq || aq > 0) return null;
  const cq = cat === 'NH4' ? 1 : -(aq * ac) / cc;
  if (cat === 'NH4' && aq * ac + cc !== 0) { /* (NH4)2SO4: 2·(+1) − 2 = 0 */ if (cc + aq * ac !== 0) return null; }
  if (!Number.isInteger(cq) || cq <= 0 || cq > 7) return null;
  return [{ f: cat, charge: cq, count: cc }, { f: an, charge: aq, count: ac }];
}
function ionUnit(f, q) {
  const atoms = groupAtoms(f);
  const n = Object.values(atoms).reduce((a, b) => a + b, 0);
  if (n === 1) return { atoms: [{ el: f, charge: q, ion: true }], P: [[0, 0, 0]], bonds: [], label: f + chargeText(q) };
  const st = starStruct(atoms, q) || graphStruct(atoms, q);
  return { atoms: st.atoms, P: st.P, bonds: st.bonds, label: prettyBody(f) + chargeText(q) };
}
function graphStruct(atoms, charge, smi) {
  const g = smi ? fromSmiles(smi) : chainStruct(atoms);
  if (!g) return null;
  if (charge && !smi) g.atoms[0].charge = charge;
  return { atoms: g.atoms, P: embed(g.atoms, g.bonds, g.atoms.length * 31 + 7), bonds: g.bonds, lp: [] };
}
// ions held together: the formula unit, opposite charges close, like charges apart
function ionicCluster(parts) {
  const units = [];
  for (const p of parts) for (let k = 0; k < p.count; k++) units.push({ ...ionUnit(p.f, p.charge), q: p.charge });
  const rnd = mulberry(units.length * 13 + 5);
  const C3 = units.map((u, i) => [Math.cos(i * 2.4) * 2 + rnd() * 0.3, Math.sin(i * 2.4) * 2 + rnd() * 0.3, (rnd() - 0.5) * 0.6]);
  const rad = (u) => Math.max(1.0, ...u.P.map((p) => len3(p) + 0.6));
  for (let it = 0; it < 300; it++) {
    for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) {
      const v = sub3(C3[j], C3[i]);
      const L = len3(v) || 1e-6;
      const opp = units[i].q * units[j].q < 0;
      const d = rad(units[i]) + rad(units[j]) + (opp ? 0.4 : 1.6);
      if (opp || L < d) { const f = ((L - d) / L) * (opp ? 0.15 : 0.3); C3[i] = add3(C3[i], mul3(v, f)); C3[j] = sub3(C3[j], mul3(v, f)); }
    }
  }
  const atoms = [], P = [], bonds = [], labels = [];
  units.forEach((u, k) => {
    const base = atoms.length;
    u.atoms.forEach((a, i) => { atoms.push({ ...a }); P.push(add3(u.P[i], C3[k])); });
    u.bonds.forEach((b) => bonds.push({ a: b.a + base, b: b.b + base, o: b.o }));
    labels.push({ text: u.label, p: C3[k], r: rad(u) });
  });
  return { atoms, P, bonds, lp: [], ionic: true, labels };
}
function rockSalt(cat, an) {
  const atoms = [], P = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
    const c = (i + j + k) & 1 ? 1 : 0;
    const p = c ? an : cat;
    atoms.push({ el: p.f, charge: p.charge, ion: true, lattice: c ? 'an' : 'cat' });
    P.push([i * 2.8, j * 2.8, k * 2.8]);
  }
  return { atoms, P, bonds: [], lp: [], ionic: true, lattice: true };
}
const STRUCT_CACHE = new Map();
// a species (by its formula, as written) → atoms in 3D
export function buildStruct(f, smi, forReaction = false) {
  const key = f + '|' + (smi || '') + '|' + forReaction;
  if (STRUCT_CACHE.has(key)) return STRUCT_CACHE.get(key);
  const pf = parseFormula(f);
  let st = null;
  if (pf) {
    const rec = smi ? { smi } : BYHILL.get(hill(pf.atoms, pf.charge));
    const n = Object.values(pf.atoms).reduce((a, b) => a + b, 0);
    const els = Object.keys(pf.atoms);
    const ion = !rec || !rec.smi ? ionicSplit(pf.body) : null;
    if (pf.electron) st = { atoms: [], P: [], bonds: [], lp: [] };
    else if (n === 1) st = { atoms: [{ el: els[0], charge: pf.charge, ion: !!pf.charge }], P: [[0, 0, 0]], bonds: [], lp: [], single: true };
    else if (ion && !pf.charge) {
      const [cat, an] = ion;
      st = !forReaction && cat.count === an.count && cat.count === 1 && /^[A-Z][a-z]?$/.test(an.f) && cat.f !== 'NH4' ? rockSalt(cat, an) : ionicCluster(ion);
      st.ions = ion;
    } else if (rec && rec.smi) st = graphStruct(pf.atoms, pf.charge, rec.smi);
    else if (n === 2) st = diatomic(...Object.entries(pf.atoms).flatMap(([e, c]) => Array(c).fill(e)));
    else st = starStruct(pf.atoms, pf.charge) || (els.length === 1 && n > 3 ? ringOf(els[0], n) : null) || graphStruct(pf.atoms, pf.charge);
    if (st && !st.lattice && st.P.length > 1) {
      const T = alignPCA([...st.P, ...(st.lp || []).map((d) => add3(st.P[st.center || 0], d))]);
      const lpAbs = (st.lp || []).map((d) => T(add3(st.P[st.center || 0], d)));
      st.P = st.P.map(T);
      if (st.labels) st.labels = st.labels.map((l) => ({ ...l, p: T(l.p) }));
      st.lpAbs = lpAbs;
    }
    if (st) { st.pf = pf; st.charge = pf.charge; }
  }
  STRUCT_CACHE.set(key, st);
  return st;
}
function ringOf(e, n) {
  const atoms = Array.from({ length: n }, () => ({ el: e, charge: 0 }));
  const bonds = atoms.map((_, i) => ({ a: i, b: (i + 1) % n, o: 1 }));
  if (e === 'P' && n === 4) {
    const L = blen('P', 'P', 1) / Math.sqrt(2);
    const P = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((p) => mul3(p, L / 2 * Math.SQRT2 / Math.SQRT2));
    return { atoms, P, bonds: [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]].map(([a, b]) => ({ a, b, o: 1 })), lp: [] };
  }
  return { atoms, P: embed(atoms, bonds, n * 17), bonds, lp: [] };
}
function dipole(st) {
  if (!st || st.ionic || st.atoms.length < 2) return null;
  let d = [0, 0, 0];
  for (const b of st.bonds) {
    const A = st.atoms[b.a].el, B = st.atoms[b.b].el;
    const k = en(B) - en(A);
    d = add3(d, mul3(unit3(sub3(st.P[b.b], st.P[b.a])), k));
  }
  // a lone pair on the centre pushes the same way the bonds pull away from it
  for (const lp of st.lpAbs || []) d = add3(d, mul3(unit3(sub3(lp, st.P[st.center || 0])), 0.35));
  return d;
}

// ---------- drawing helpers ----------
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(h, k, t) { const a = hexRgb(h), b = hexRgb(k); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`; }
const lum = (h) => { const [r, g, b] = hexRgb(h); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
function ball(ctx, x, y, r, col) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.08, x, y, r);
  g.addColorStop(0, mix(col, '#ffffff', 0.7));
  g.addColorStop(0.4, col);
  g.addColorStop(1, mix(col, '#000000', 0.55));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}
function rotM(yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  // yaw about y, then pitch about x
  return [cy, 0, sy, sp * sy, cp, -sp * cy, -cp * sy, sp, cp * cy];
}
const rot = (M, p) => [M[0] * p[0] + M[1] * p[1] + M[2] * p[2], M[3] * p[0] + M[4] * p[1] + M[5] * p[2], M[6] * p[0] + M[7] * p[1] + M[8] * p[2]];
// draw atoms + bonds already in screen space: [{x,y,z,r,el,a,label,ring}], [{i,j,o,a}]
function drawScene(ctx, A, Bs, opts = {}) {
  const items = [];
  A.forEach((p, i) => { if (p) items.push([p.z, 'a', i]); });
  Bs.forEach((b, k) => { if (A[b.i] && A[b.j]) items.push([(A[b.i].z + A[b.j].z) / 2 - 0.01, 'b', k]); });
  items.sort((a, b) => a[0] - b[0]);
  for (const [, t, k] of items) {
    if (t === 'b') {
      const b = Bs[k], P = A[b.i], Q = A[b.j];
      const a = (b.a ?? 1) * Math.min(P.a ?? 1, Q.a ?? 1);
      if (a <= 0.01) continue;
      const dx = Q.x - P.x, dy = Q.y - P.y, L = Math.hypot(dx, dy) || 1;
      const nx = -dy / L, ny = dx / L;
      const w = Math.max(1.5, opts.bw || 4);
      const n = b.o >= 3 ? 3 : b.o >= 2 ? 2 : b.o > 1 ? 2 : 1;
      const gap = w * 1.15;
      ctx.globalAlpha = a;
      for (let m = 0; m < n; m++) {
        const off = (m - (n - 1) / 2) * gap;
        const ox = nx * off, oy = ny * off;
        const dashed = b.o > 1 && b.o < 2 && m === 1;
        ctx.setLineDash(dashed ? [w, w] : []);
        ctx.lineCap = 'round';
        ctx.lineWidth = (n > 1 ? w * 0.7 : w) + 2;
        ctx.strokeStyle = 'rgba(0,0,0,0.55)';
        ctx.beginPath(); ctx.moveTo(P.x + ox, P.y + oy); ctx.lineTo(Q.x + ox, Q.y + oy); ctx.stroke();
        ctx.lineWidth = n > 1 ? w * 0.7 : w;
        const mx = (P.x + Q.x) / 2, my = (P.y + Q.y) / 2;
        ctx.strokeStyle = mix(colorOf(P.el), '#000000', 0.15);
        ctx.beginPath(); ctx.moveTo(P.x + ox, P.y + oy); ctx.lineTo(mx + ox, my + oy); ctx.stroke();
        ctx.strokeStyle = mix(colorOf(Q.el), '#000000', 0.15);
        ctx.beginPath(); ctx.moveTo(mx + ox, my + oy); ctx.lineTo(Q.x + ox, Q.y + oy); ctx.stroke();
      }
      ctx.setLineDash([]);
      continue;
    }
    const p = A[k];
    const a = p.a ?? 1;
    if (a <= 0.01) continue;
    ctx.globalAlpha = a;
    if (p.ghost) {
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = p.ghostCol || 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      if (p.r > 6) { ctx.fillStyle = p.ghostCol || 'rgba(255,255,255,0.5)'; ctx.font = `600 ${Math.round(p.r * 0.85)}px "Segoe UI", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.el, p.x, p.y + 0.5); }
      continue;
    }
    const col = colorOf(p.el);
    ball(ctx, p.x, p.y, p.r, col);
    if (p.ring) { ctx.strokeStyle = p.ring; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 3, 0, TAU); ctx.stroke(); }
    const showLbl = p.r >= 7 && (p.el !== 'H' || opts.hLabels);
    if (showLbl || p.q) {
      ctx.font = `700 ${Math.round(Math.max(9, p.r * (p.el.length > 1 ? 0.75 : 0.95)))}px "Segoe UI", sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = lum(col) > 0.6 ? '#1b1f24' : '#ffffff';
      ctx.fillText(p.el, p.x, p.y + 0.5);
      if (p.q) {
        ctx.font = `700 ${Math.round(Math.max(10, p.r * 0.6))}px "Segoe UI", sans-serif`;
        ctx.fillStyle = p.q > 0 ? '#ffb4b4' : '#a9d4ff';
        ctx.fillText(chargeText(p.q) || '', p.x + p.r * 0.75, p.y - p.r * 0.7);
      }
    }
  }
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';
}
// text with small subscripts / superscripts drawn properly
function richWidth(ctx, s, size, weight = '600') {
  let w = 0;
  for (const ch of s) {
    const small = /[₀-₉⁰-⁹⁺⁻]/.test(ch);
    ctx.font = `${weight} ${small ? size * 0.68 : size}px "Segoe UI", system-ui, sans-serif`;
    w += ctx.measureText(small ? String(SUBS.indexOf(ch) >= 0 ? SUBS.indexOf(ch) : SUPS.indexOf(ch) >= 0 ? SUPS.indexOf(ch) : ch === '⁺' ? '+' : '−') : ch).width;
  }
  return w;
}
function richText(ctx, s, x, y, size, color, weight = '600', colorFn) {
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  let cx = x, i = 0;
  for (const ch of s) {
    const isSub = /[₀-₉]/.test(ch), isSup = /[⁰-⁹⁺⁻]/.test(ch);
    const t = isSub ? String(SUBS.indexOf(ch)) : isSup ? (SUPS.indexOf(ch) >= 0 ? String(SUPS.indexOf(ch)) : ch === '⁺' ? '+' : '−') : ch;
    ctx.font = `${weight} ${isSub || isSup ? size * 0.68 : size}px "Segoe UI", system-ui, sans-serif`;
    ctx.fillStyle = (colorFn && colorFn(i)) || color;
    ctx.fillText(t, cx, y + (isSub ? size * 0.25 : isSup ? -size * 0.38 : 0));
    cx += ctx.measureText(t).width;
    i++;
  }
  return cx - x;
}

// ---------- molecule panel ----------
const moleculeKind = {
  init(o) {
    const st = buildStruct(o.p.f, o.p.smi);
    return { st, yaw: 0.5, pitch: 0.35, spin: true, fill: false, lp: true, hl: false, dip: dipole(st) };
  },
  draw(ctx, o, S, A, t, dt) {
    const st = S.st;
    if (!st) { label(ctx, 'I couldn’t build this one', A.x, A.y + 30, 14, C.muted); return; }
    if (S.spin && !S.dragging) S.yaw += dt * 0.45;
    const info = A.w > 430;
    const vw = info ? A.w * 0.6 : A.w;
    const cx = A.x + vw / 2, cy = A.y + A.h / 2 + 6;
    const M = rotM(S.yaw, S.pitch);
    const ext = Math.max(1.2, ...st.P.map((p) => len3(p))) + (S.fill ? 1.6 : 0.8);
    const sc = Math.min(vw, A.h) * 0.46 / ext;
    const D = ext * 4;
    const proj = (p) => { const q = rot(M, p); const f = D / (D - q[2]); return { x: cx + q[0] * sc * f, y: cy - q[1] * sc * f, z: q[2], f }; };
    const As = st.atoms.map((a, i) => {
      const q = proj(st.P[i]);
      const r = (S.fill ? (VDW[a.el] || 1.9) * 0.92 : st.lattice ? (a.lattice === 'cat' ? 0.5 : 0.8) : a.ion ? 0.75 : (VDW[a.el] || 1.8) * 0.27) * sc * q.f;
      return { ...q, r, el: a.el, q: a.ion || a.charge ? a.charge : 0 };
    });
    const Bs = S.fill ? [] : st.bonds.map((b) => ({ i: b.a, j: b.b, o: b.o }));
    // lone pairs: soft lobes on the centre
    if (S.lp && st.lpAbs && st.lpAbs.length) {
      const items = st.lpAbs.map((p) => proj(p));
      for (const q of items.filter((k) => k.z < 0)) lobe(ctx, q, sc);
      drawScene(ctx, As, Bs, { bw: Math.max(2, sc * 0.16), hLabels: S.hl });
      for (const q of items.filter((k) => k.z >= 0)) lobe(ctx, q, sc);
    } else drawScene(ctx, As, Bs, { bw: Math.max(2, sc * 0.16), hLabels: S.hl });
    // ion labels in a cluster
    if (st.labels && !st.lattice) {
      for (const L of st.labels) {
        if (L.text.length <= 3) continue;
        const q = proj(L.p);
        ctx.font = '600 12px "Segoe UI", sans-serif'; ctx.fillStyle = 'rgba(233,238,242,0.85)'; ctx.textAlign = 'center';
        richText(ctx, L.text, q.x - richWidth(ctx, L.text, 12) / 2, q.y - L.r * sc * q.f - 6, 12, 'rgba(233,238,242,0.85)');
      }
    }
    // dipole arrow (crossed tail, pointing at the negative end)
    const polar = S.dip && len3(S.dip) > 0.25;
    if (polar && !S.fill && !st.lattice) {
      const d = unit3(S.dip);
      const a0 = proj(mul3(d, -ext * 0.75)), a1 = proj(mul3(d, ext * 0.75));
      ctx.strokeStyle = 'rgba(255,210,63,0.85)'; ctx.fillStyle = 'rgba(255,210,63,0.85)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(a1.x, a1.y); ctx.stroke();
      const ang = Math.atan2(a1.y - a0.y, a1.x - a0.x);
      ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a1.x - 11 * Math.cos(ang - 0.4), a1.y - 11 * Math.sin(ang - 0.4)); ctx.lineTo(a1.x - 11 * Math.cos(ang + 0.4), a1.y - 11 * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fill();
      const tx = a0.x + 12 * Math.cos(ang), ty = a0.y + 12 * Math.sin(ang);
      ctx.beginPath(); ctx.moveTo(tx - 7 * Math.sin(ang), ty + 7 * Math.cos(ang)); ctx.lineTo(tx + 7 * Math.sin(ang), ty - 7 * Math.cos(ang)); ctx.stroke();
      label(ctx, 'δ+', a0.x - 14 * Math.cos(ang), a0.y - 14 * Math.sin(ang) + 4, 12, '#ffd23f', '700', 'center');
      label(ctx, 'δ−', a1.x + 14 * Math.cos(ang), a1.y + 14 * Math.sin(ang) + 4, 12, '#ffd23f', '700', 'center');
    }
    if (!info) return;
    // facts
    const pf = st.pf;
    let y = A.y + 22;
    const x = A.x + vw + 10;
    const w = richText(ctx, pf.pretty, x, y + 6, 26, C.text, '700');
    if (o.p.name && o.p.name.toLowerCase() !== (o.title || '').toLowerCase()) label(ctx, o.p.name, x + w + 8, y + 4, 13, C.muted);
    y += 36;
    const fact = (k, v, col) => { label(ctx, k, x, y, 12, C.muted); label(ctx, v, x, y + 17, 14, col || C.text, '600'); y += 42; };
    fact('molar mass', molarMass(pf.atoms).toFixed(2) + ' g/mol');
    if (st.ionic) {
      const ions = st.ions ? st.ions.map((p) => prettyBody(p.f) + chargeText(p.charge)).join('  and  ') : '';
      fact('ionic compound', ions || 'ions');
      if (st.ions) fact('ratio', st.ions.map((p) => p.count).join(' : ') + (st.lattice ? ' · a crystal lattice' : ' · one formula unit'));
    } else if (st.single) {
      fact('a single ' + (pf.charge ? 'ion' : 'atom'), NAME[ZOF[st.atoms[0].el] - 1]);
    } else {
      if (st.shape && st.shape[0]) fact('shape', st.shape[0]);
      if (st.shape && st.shape[1]) fact('bond angle', st.shape[1]);
      if (st.LP) fact('lone pairs on ' + st.atoms[0].el, String(st.LP));
      fact('polarity', polar ? 'polar (uneven charge)' : 'nonpolar', polar ? '#ffd23f' : C.text);
      const counts = { 1: 0, 2: 0, 3: 0, 1.5: 0 };
      for (const b of st.bonds) counts[b.o] = (counts[b.o] || 0) + 1;
      const bs = [[1, 'single'], [2, 'double'], [3, 'triple'], [1.5, 'aromatic']].filter(([k]) => counts[k]).map(([k, n]) => `${counts[k]} ${n}`).join(', ');
      if (bs && y < A.y + A.h - 30) fact('bonds', bs);
    }
    // atom key
    y = Math.min(y, A.y + A.h - 22);
    let kx = x;
    for (const [e, c] of Object.entries(pf.atoms)) {
      if (kx > A.x + A.w - 40) break;
      ball(ctx, kx + 7, y - 4, 7, colorOf(e));
      label(ctx, `${c} ${e}`, kx + 18, y, 12, C.text);
      ctx.font = '12px "Segoe UI", sans-serif';
      kx += 26 + ctx.measureText(`${c} ${e}`).width;
    }
  },
  chips(o, S) {
    const L = [[S.spin ? 'Pause spin' : 'Spin', 'spin'], ['Space-filling', 'fill', S.fill]];
    if (S.st && S.st.lpAbs && S.st.lpAbs.length) L.push(['Lone pairs', 'lp', S.lp]);
    if (S.st && S.st.atoms.some((a) => a.el === 'H')) L.push(['H labels', 'hl', S.hl]);
    return L;
  },
  act(o, S, a) { if (a === 'spin') S.spin = !S.spin; else S[a] = !S[a]; },
  press(o, S, lx, ly) { S.dragging = true; S.lx = lx; S.ly = ly; return 'drag'; },
  drag(o, S, lx, ly) { S.yaw += (lx - S.lx) * 0.012; S.pitch = Math.max(-1.5, Math.min(1.5, S.pitch + (ly - S.ly) * 0.012)); S.lx = lx; S.ly = ly; },
  release(o, S) { S.dragging = false; },
};
function lobe(ctx, q, sc) {
  const r = 0.55 * sc * q.f;
  const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
  g.addColorStop(0, 'rgba(140,200,255,0.55)'); g.addColorStop(1, 'rgba(140,200,255,0.05)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(220,240,255,0.95)';
  ctx.beginPath(); ctx.arc(q.x - r * 0.22, q.y, Math.max(1.5, r * 0.09), 0, TAU); ctx.arc(q.x + r * 0.22, q.y, Math.max(1.5, r * 0.09), 0, TAU); ctx.fill();
}

// ---------- atom panel ----------
const atomKind = {
  init(o) { return { charge: o.p.charge || 0, t: 0, run: true }; },
  draw(ctx, o, S, A, t, dt) {
    const z = o.p.z, e = SYM[z - 1];
    if (S.run) S.t += dt;
    const electrons = Math.max(0, z - S.charge);
    const sh = shells(electrons);
    const outer = sh.length;
    const left = A.w > 430 ? A.w * 0.52 : A.w;
    const cx = A.x + left / 2, cy = A.y + A.h / 2 + 4;
    const Rmax = Math.min(left, A.h) * 0.47;
    const step = (Rmax - 26) / Math.max(1, Math.max(outer, shells(z).length));
    // nucleus
    const massNo = o.p.A || Math.round(MASS[z - 1]);
    const nN = Math.max(0, massNo - z);
    const g = ctx.createRadialGradient(cx - 6, cy - 6, 2, cx, cy, 22);
    g.addColorStop(0, '#ffb0a0'); g.addColorStop(1, '#a03a2a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 21, 0, TAU); ctx.fill();
    label(ctx, `${z}p⁺`, cx, cy - 2, 11, '#fff', '700', 'center');
    label(ctx, `${nN}n`, cx, cy + 11, 10, '#ffe2dc', '600', 'center');
    sh.forEach((cnt, k) => {
      const r = 26 + step * (k + 1);
      const val = k === outer - 1;
      ctx.strokeStyle = val ? 'rgba(255,210,63,0.45)' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.stroke();
      const sp = 0.9 / (k + 1);
      for (let j = 0; j < cnt; j++) {
        const a = S.t * sp + (TAU * j) / cnt + k * 0.6;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        ctx.fillStyle = val ? '#ffd23f' : '#5fb6ff';
        ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
      }
      label(ctx, String(cnt), cx + r * 0.72 + 4, cy - r * 0.72 - 2, 10, 'rgba(233,238,242,0.6)', '600', 'left');
    });
    if (A.w <= 430) return;
    // element tile + facts
    const x = A.x + left + 6, w = A.w - left - 6;
    const col = colorOf(e);
    ctx.fillStyle = mix(col, '#0c1116', 0.72); ctx.strokeStyle = col; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x, A.y + 4, 92, 92, 10); ctx.fill(); ctx.stroke();
    label(ctx, String(z), x + 8, A.y + 21, 12, C.text, '600');
    label(ctx, e, x + 46, A.y + 62, 34, '#ffffff', '700', 'center');
    label(ctx, MASS[z - 1].toFixed(z > 92 ? 0 : 3).replace(/\.?0+$/, ''), x + 46, A.y + 86, 11, C.muted, '', 'center');
    const ionTxt = S.charge ? e + chargeText(S.charge) : '';
    label(ctx, cap(NAME[z - 1]) + (o.p.A ? `-${o.p.A}` : ''), x + 102, A.y + 26, 17, C.text, '700');
    label(ctx, category(z), x + 102, A.y + 46, 12, C.muted);
    const gr = groupOf(z);
    label(ctx, `period ${periodOf(z)}${gr ? ' · group ' + gr : ''}`, x + 102, A.y + 64, 12, C.muted);
    if (ionTxt) richText(ctx, ionTxt + ` ion · ${S.charge > 0 ? 'lost' : 'gained'} ${Math.abs(S.charge)} e⁻`, x + 102, A.y + 84, 13, S.charge > 0 ? '#ffb4b4' : '#a9d4ff', '600');
    let y = A.y + 122;
    const fact = (k, v, c2) => { label(ctx, k, x, y, 12, C.muted); richText(ctx, v, x, y + 18, 14, c2 || C.text, '600'); y += 40; };
    fact('electrons by shell', sh.join(', ') || '0');
    fact('configuration', configText(electrons));
    const ve = sh.length ? sh[sh.length - 1] : 0;
    fact('outer (valence) electrons', String(ve) + (NOBLE.includes(electrons) ? `  · full, like ${SYM[electrons - 1]}` : ''), NOBLE.includes(electrons) ? C.good : C.coef);
    if (!S.charge) fact('usually forms', commonIon(z));
    // mini periodic table
    const cell = Math.min((w - 4) / 18, 9);
    const py = Math.min(A.y + A.h - cell * 9.6 - 4, y - 8);
    if (py > A.y + 150 && cell >= 5) {
      for (let k = 1; k <= 118; k++) {
        let r, c;
        if (k >= 57 && k <= 71) { r = 8.4; c = 3 + (k - 57); } else if (k >= 89 && k <= 103) { r = 9.4; c = 3 + (k - 89); } else { r = periodOf(k); c = groupOf(k); }
        ctx.fillStyle = k === z ? '#ffd23f' : 'rgba(255,255,255,0.13)';
        ctx.fillRect(x + (c - 1) * cell, py + (r - 1) * cell, cell - 1, cell - 1);
      }
    }
  },
  chips(o, S) { return [['− electron', 'out'], ['+ electron', 'in'], ['Neutral', 'reset'], [S.run ? 'Pause' : 'Play', 'run']]; },
  act(o, S, a) {
    if (a === 'out') S.charge = Math.min(o.p.z, S.charge + 1);
    else if (a === 'in') S.charge = Math.max(-4, S.charge - 1);
    else if (a === 'reset') S.charge = 0;
    else S.run = !S.run;
  },
};

// ---------- reaction panel ----------
const VIEW = rotM(0.55, 0.3);
function speciesAtoms(s) {
  const st = buildStruct(hillish(s.pf), null, true);
  if (!st) return null;
  const pts = st.P.map((p) => rot(VIEW, p));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const pad = 0.55;
  const x0 = Math.min(...xs, 0) - pad, x1 = Math.max(...xs, 0) + pad, y0 = Math.min(...ys, 0) - pad, y1 = Math.max(...ys, 0) + pad;
  return { st, pts: pts.map((p) => [p[0] - (x0 + x1) / 2, -(p[1] - (y0 + y1) / 2), p[2]]), w: x1 - x0, h: y1 - y0 };
}
function layoutReaction(S, A, coefs) {
  const stageY = A.y + 58, stageH = A.h - 58 - 62;
  const half = (A.w - 60) / 2;
  const sides = [[], []];
  S.sp.forEach((s, i) => sides[s.side].push(i));
  const groups = S.sp.map((s, i) => {
    const g = S.geo[i];
    const c = Math.max(1, Math.min(30, Math.round(coefs[i])));
    if (!g) return { c, cols: 1, rows: 1, w: 1.5, h: 1.5 };
    const cols = Math.ceil(Math.sqrt(c * (g.h / Math.max(0.5, g.w)) * 1.4)) || 1;
    const rows = Math.ceil(c / cols);
    return { c, cols, rows, w: cols * (g.w + 0.25), h: rows * (g.h + 0.25) };
  });
  let sc = 40;
  for (const ids of sides) {
    const W = ids.reduce((s, i) => s + groups[i].w, 0) + (ids.length - 1) * 1.3;
    const H = Math.max(...ids.map((i) => groups[i].h + 1.2));
    sc = Math.min(sc, half / W, stageH / H);
  }
  const atoms = [[], []], bonds = [[], []], plus = [], tags = [];
  sides.forEach((ids, k) => {
    const W = ids.reduce((s, i) => s + groups[i].w, 0) * sc + (ids.length - 1) * 1.3 * sc;
    let gx = A.x + (k ? A.w / 2 + 30 : 0) + (half - W) / 2;
    const midY = stageY + stageH / 2;
    ids.forEach((i, n) => {
      const G = groups[i], g = S.geo[i];
      if (n > 0) { plus.push([gx - 0.65 * sc, midY]); }
      tags.push({ i, x: gx + (G.w * sc) / 2, y: midY - (G.h * sc) / 2 - 8 });
      for (let c = 0; c < G.c; c++) {
        const col = c % G.cols, row = Math.floor(c / G.cols);
        const ox = gx + (col + 0.5) * (G.w / G.cols) * sc;
        const oy = midY - (G.h * sc) / 2 + (row + 0.5) * (G.h / G.rows) * sc;
        if (!g) continue;
        const base = atoms[k].length;
        g.st.atoms.forEach((a, j) => {
          const p = g.pts[j];
          atoms[k].push({ x: ox + p[0] * sc, y: oy + p[1] * sc, z: p[2], el: a.el, q: a.ion ? a.charge : 0, r: Math.max(2.5, (a.ion ? 0.7 : (VDW[a.el] || 1.8) * 0.3) * sc), sp: i });
        });
        g.st.bonds.forEach((b) => bonds[k].push({ i: base + b.a, j: base + b.b, o: b.o }));
      }
      gx += G.w * sc + 1.3 * sc;
    });
  });
  // pair every atom on the left with one of the same element on the right
  const match = new Map(), used = new Set();
  const byEl = (arr) => { const m = {}; arr.forEach((a, i) => { (m[a.el] = m[a.el] || []).push(i); }); return m; };
  const L = byEl(atoms[0]), R = byEl(atoms[1]);
  for (const e of Object.keys(L)) {
    const l = L[e].sort((a, b) => atoms[0][a].x - atoms[0][b].x || atoms[0][a].y - atoms[0][b].y);
    const r = (R[e] || []).sort((a, b) => atoms[1][a].x - atoms[1][b].x || atoms[1][a].y - atoms[1][b].y);
    l.forEach((li, k) => { if (k < r.length) { match.set(li, r[k]); used.add(r[k]); } });
  }
  return { atoms, bonds, match, used, plus, tags, sc, stageY, stageH, key: `${A.x}|${A.y}|${A.w}|${A.h}|${coefs.join(',')}` };
}
const reactionKind = {
  init(o) {
    const S = study(o.p.line) || { sp: [], typed: [], t: {} };
    S.geo = (S.sp || []).map((s) => (s.pf.electron ? null : speciesAtoms(s)));
    S.anim = 0; S.play = false; S.wait = 1.1; S.showBal = false;
    return S;
  },
  draw(ctx, o, S, A, t, dt) {
    if (!S.sp || !S.sp.length) return;
    const coefs = S.showBal && S.bal ? S.bal : S.typed;
    if (!S.lay || S.lay.key !== `${A.x}|${A.y}|${A.w}|${A.h}|${coefs.join(',')}`) S.lay = layoutReaction(S, A, coefs);
    const Lay = S.lay;
    if (S.wait > 0) { S.wait -= dt; if (S.wait <= 0) S.play = true; }
    if (S.play) { S.anim = Math.min(1, S.anim + dt / 2.6); if (S.anim >= 1) S.play = false; }
    const T = S.anim;
    // header: the equation as written, then the verdict
    const tl = tally(S.sp, coefs);
    const balNow = Object.values(tl).every(([a, b]) => a === b);
    const eq = eqText(S.sp, coefs, S.R.arrow);
    const coefIdx = new Set();
    {
      let pos = 0;
      const parts = eq.split(/( \+ | → | ⇌ )/);
      for (const part of parts) { const m = part.match(/^\d+/); if (m) for (let k = 0; k < m[0].length; k++) coefIdx.add(pos + k); pos += [...part].length; }
    }
    let size = 22;
    ctx.font = `600 ${size}px "Segoe UI", sans-serif`;
    while (size > 12 && richWidth(ctx, eq, size) > A.w * 0.72) size -= 1;
    richText(ctx, eq, A.x, A.y + 20, size, C.text, '600', (i) => (coefIdx.has(i) ? C.coef : null));
    const verdict = S.onlyL.length || S.onlyR.length ? '✗ atoms missing' : balNow ? '✓ balanced' : '✗ not balanced';
    label(ctx, verdict, A.x + A.w, A.y + 18, 14, balNow ? C.good : C.bad, '700', 'right');
    let sub2 = '';
    if (S.onlyL.length) sub2 = `${S.onlyL.join(', ')} goes in but never comes out`;
    else if (S.onlyR.length) sub2 = `${S.onlyR.join(', ')} comes out but never went in`;
    else if (!balNow && S.bal) sub2 = 'balanced: ' + eqText(S.sp, S.bal, S.R.arrow);
    else if (balNow && S.kind) sub2 = S.kind;
    if (sub2) {
      ctx.font = '13px "Segoe UI", sans-serif';
      richText(ctx, sub2, A.x, A.y + 42, 13, C.muted, '500');
    }
    // stage
    const P = Lay.atoms, B = Lay.bonds;
    const ease = (u) => (u < 0 ? 0 : u > 1 ? 1 : u * u * (3 - 2 * u));
    const move = ease((T - 0.22) / 0.5);
    const out = [];
    const outB = [];
    // where the reactants were stays faintly drawn, so before and after can be compared
    if (T > 0.25) P[0].forEach((a) => out.push({ ...a, ghost: true, a: 0.35 * ease((T - 0.25) / 0.3), ghostCol: 'rgba(255,255,255,0.4)' }));
    const g0 = out.length;
    // reactant atoms, travelling to their partners
    P[0].forEach((a, i) => {
      const to = Lay.match.get(i);
      let x = a.x, y = a.y, ring = null, al = 1;
      if (to != null && T > 0) {
        const b = P[1][to];
        x = a.x + (b.x - a.x) * move; y = a.y + (b.y - a.y) * move - Math.sin(Math.PI * move) * 26;
      } else if (to == null && T > 0.75) ring = '#ff9f43';
      if (T > 0 && T < 0.22) { x += Math.sin(t * 40 + i) * 1.5 * (T / 0.22); }
      out.push({ ...a, x, y, ring, a: al });
    });
    const shift = out.length;
    // product side: ghosts until the atoms arrive; unfilled places stay as dashed "missing" slots
    P[1].forEach((b) => out.push({ ...b, ghost: true, a: 0.5, ghostCol: 'rgba(255,255,255,0.35)' }));
    P[1].forEach((b, j) => { if (!Lay.used.has(j) && T > 0.6) { const g = out[shift + j]; g.ghostCol = '#ff9f43'; g.a = 0.9; } else if (Lay.used.has(j) && move > 0.98) out[shift + j].a = 0; });
    B[0].forEach((b) => outB.push({ i: b.i + g0, j: b.j + g0, o: b.o, a: 1 - ease((T - 0.12) / 0.15) }));
    B[1].forEach((b) => {
      const mi = [...Lay.match.entries()];
      const fi = mi.find(([, r]) => r === b.i), fj = mi.find(([, r]) => r === b.j);
      if (fi && fj) outB.push({ i: fi[0] + g0, j: fj[0] + g0, o: b.o, a: ease((T - 0.72) / 0.2) });
    });
    drawScene(ctx, out, outB, { bw: Math.max(1.5, Lay.sc * 0.18) });
    // arrow and plus signs
    const ax = A.x + A.w / 2, ay = Lay.stageY + Lay.stageH / 2;
    ctx.strokeStyle = 'rgba(233,238,242,0.7)'; ctx.fillStyle = 'rgba(233,238,242,0.7)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(ax - 20, ay); ctx.lineTo(ax + 16, ay); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ax + 22, ay); ctx.lineTo(ax + 12, ay - 7); ctx.lineTo(ax + 12, ay + 7); ctx.closePath(); ctx.fill();
    for (const [px, py] of Lay.plus) label(ctx, '+', px, py + 7, 20, 'rgba(233,238,242,0.6)', '600', 'center');
    for (const tg of Lay.tags) {
      const s = S.sp[tg.i], c = coefs[tg.i];
      const txt = speciesText(s, c);
      const tw = richWidth(ctx, txt, 13);
      richText(ctx, txt, tg.x - tw / 2, Math.max(Lay.stageY + 4, tg.y), 13, C.muted, '600', (k) => (c !== 1 && k < String(c).length ? C.coef : null));
    }
    if (T >= 1) {
      const left = P[0].length - Lay.match.size, miss = P[1].length - Lay.used.size;
      const msg = !left && !miss ? 'Every atom is used again — atoms are only rearranged, never made or lost' : [left ? `${left} atom${left > 1 ? 's' : ''} left over` : '', miss ? `${miss} atom${miss > 1 ? 's' : ''} missing` : ''].filter(Boolean).join(' · ') + ' — change the numbers in front';
      label(ctx, msg, A.x + A.w / 2, Lay.stageY + Lay.stageH - 2, 12, !left && !miss ? C.good : C.bad, '600', 'center');
    }
    // atom tally and mass
    let x = A.x, y = A.y + A.h - 34;
    ctx.font = '600 12px "Segoe UI", sans-serif';
    for (const [e, [l, r]] of Object.entries(tl)) {
      const ok = l === r;
      const txt = `${e}  ${l} → ${r}  ${ok ? '✓' : '✗'}`;
      const w = ctx.measureText(txt).width + 18;
      if (x + w > A.x + A.w) break;
      ctx.fillStyle = ok ? 'rgba(61,220,151,0.14)' : 'rgba(255,159,67,0.16)';
      ctx.strokeStyle = ok ? 'rgba(61,220,151,0.5)' : 'rgba(255,159,67,0.6)';
      ctx.beginPath(); ctx.roundRect(x, y - 15, w, 22, 11); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ok ? C.good : C.bad; ctx.textAlign = 'left'; ctx.fillText(txt, x + 9, y);
      x += w + 6;
    }
    const mL = S.sp.reduce((s, sp, i) => s + (sp.side ? 0 : molarMass(sp.pf.atoms) * coefs[i]), 0);
    const mR = S.sp.reduce((s, sp, i) => s + (sp.side ? molarMass(sp.pf.atoms) * coefs[i] : 0), 0);
    const mOk = Math.abs(mL - mR) < 0.01;
    label(ctx, `mass ${mL.toFixed(2)} g → ${mR.toFixed(2)} g ${mOk ? '✓ conserved' : '✗'}`, A.x, y + 22, 12, mOk ? C.good : C.bad, '600');
  },
  chips(o, S) {
    const L = [[S.anim > 0 && !S.play ? '↺ React again' : '▶ React', 'go']];
    if (S.bal && !(S.typed || []).every((v, i) => v === S.bal[i])) L.push([S.showBal ? 'Show mine' : 'Show balanced', 'bal', S.showBal]);
    return L;
  },
  act(o, S, a) {
    if (a === 'go') { S.anim = 0; S.play = true; S.wait = 0; }
    if (a === 'bal') { S.showBal = !S.showBal; S.anim = 0; S.play = false; S.wait = 0.5; S.lay = null; }
  },
};

const KINDS = { molecule: moleculeKind, atom: atomKind, reaction: reactionKind };
reactionKind.watch = () => 'Watch the atoms regroup…';
moleculeKind.watch = () => 'Watch its shape as it turns…';
atomKind.watch = () => 'Watch the electrons in their shells…';

export function drawChem(ctx, o, x, y, w, h, now) {
  const dt = Math.min(0.05, o._last ? (now - o._last) / 1000 : 0.016);
  o._last = now;
  const grow = Math.min(1, (now - (o._born || 0)) / 400);
  ctx.save();
  ctx.globalAlpha = grow;
  panel(ctx, x, y, w, h);
  o._ox = x; o._oy = y;
  const kindName = { molecule: 'Molecule', atom: 'Atom', reaction: 'Reaction' }[o.kind];
  const fn = KINDS[o.kind];
  if (!o._sim) o._sim = fn.init(o);
  const S = o._sim;
  const kn = o.kind === 'molecule' && S.st && S.st.ionic ? (S.st.single ? 'Ion' : 'Ionic compound') : o.kind === 'molecule' && S.st && S.st.single ? 'Atom' : o.kind === 'molecule' && S.st && S.st.charge ? 'Ion' : kindName;
  const title = o.kind === 'reaction' && S.kind ? 'Reaction · ' + S.kind.split(' (')[0] : `${kn} · ${cap(o.title || '')}`;
  label(ctx, title, x + 14, y + 24, 15, C.text, '700');
  const area = { x: x + 14, y: y + 40, w: w - 28, h: h - 40 - 46 };
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 2, y + 30, w - 4, h - 70); ctx.clip();
  const ph = phase(o, now);
  o._ph = ph;
  const undo = holdMath(ctx, ph.math);
  try { fn.draw(ctx, o, S, area, now / 1000, dt); } finally { undo(); }
  ctx.restore();
  ctx.globalAlpha = grow;
  chips(ctx, o, fn.chips(o, S), x + 10, y + h - 36, w - 20);
  revealCaption(ctx, ph, x, y, w, fn.watch ? fn.watch(o, S) : null);
  ctx.restore();
}
export function chemPress(o, lx, ly, w, h) {
  const S = o._sim;
  if (!S) return false;
  skipIntro(o); // a tap while watching brings the math in now
  for (const c of o._chips || []) {
    if (lx >= c.x && lx <= c.x + c.w && ly >= c.y && ly <= c.y + c.h) { KINDS[o.kind].act(o, S, c.act); return 'chip'; }
  }
  const k = KINDS[o.kind];
  if (ly < 40 || ly > h - 46) return false;
  return k.press ? k.press(o, S, lx, ly) : false;
}
export function chemDrag(o, lx, ly) {
  const S = o._sim, k = KINDS[o.kind];
  if (S && k.drag) k.drag(o, S, lx, ly);
}
export function chemRelease(o) {
  const S = o._sim, k = KINDS[o.kind];
  if (S && k.release) k.release(o, S);
}
// for tests
export const _chem = { embedOnce, fromSmiles, study, buildStruct, config, configText, shells, groupOf, ionicSplit, starStruct, hill };
