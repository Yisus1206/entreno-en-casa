import listaAlimentos from '../data/alimentos.json';

/** Entiende textos como "avena - 1 bowl" o "huevo - 3 sancochados" y calcula calorías y proteína. */

export interface Alimento {
  id: string;
  nombre: string;
  /** Otras formas de escribirlo. */
  alias?: string[];
  cat: string;
  /** kcal por 100 g */
  k: number;
  /** proteína (g) por 100 g */
  p: number;
  porciones: [string, number][];
}

export const alimentos = listaAlimentos.alimentos as unknown as Alimento[];

export const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const VACIAS = new Set(['de', 'con', 'en', 'la', 'el', 'los', 'las', 'al', 'a', 'y', 'sin', 'del', 'un', 'una', 'o', 'e']);

/** Iguala letras que suenan parecido: "moztasa" = "mostaza", "uebo" = "huevo". */
export const sonido = (s: string) =>
  sinTildes(s).replace(/c(?=[ei])|z/g, 's').replace(/v/g, 'b').replace(/(?<!c)h/g, '').replace(/ll/g, 'y').replace(/qu(?=[ei])|k/g, 'c');

/** Quita plural y género para que "huevos" = "huevo" y "sancochada" = "sancochado". */
function raiz(p: string) {
  if (p.length <= 3) return p;
  return p.replace(/(es|s)$/, '').replace(/[aoe]$/, '');
}

export function palabras(s: string): string[] {
  return sinTildes(s).split(/[^a-z0-9]+/).filter(p => p && !VACIAS.has(p) && !/^\d/.test(p)).map(p => raiz(sonido(p)));
}

const FICHAS = alimentos.map(a => {
  const terminos = [a.nombre.replace(/\(.*?\)/g, ''), ...(a.alias ?? [])].map(palabras);
  return { a, terminos, todas: new Set([a.nombre, ...(a.alias ?? [])].flatMap(palabras)) };
});

const VOCABULARIO = new Set(FICHAS.flatMap(f => [...f.todas]));

/** true si solo cambia, sobra o falta una letra. */
function casiIgual(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.length >= b.length ? a.slice(i + 1) : a.slice(i);
  const y = b.length >= a.length ? b.slice(i + 1) : b.slice(i);
  return x === y;
}

/** Corrige un error de tipeo si hay una palabra conocida casi igual. */
const corregida = (p: string) =>
  VOCABULARIO.has(p) || p.length < 5 ? p : [...VOCABULARIO].find(v => v.length >= 5 && casiIgual(p, v)) ?? p;

/** Busca el alimento de la lista que corresponde a lo escrito, o null si no hay uno claro. */
export function reconocer(nombre: string, cantidad = ''): Alimento | null {
  const q = palabras(nombre).map(corregida);
  if (!q.length) return null;
  const extra = palabras(cantidad).filter(p => !q.includes(p));
  let mejor: Alimento | null = null;
  let puntos = 0;
  for (const f of FICHAS) {
    const s = q.filter(p => f.todas.has(p)).length / q.length;
    if (s < 0.66) continue;
    for (const c of f.terminos) {
      if (!q.includes(c[0]) && !extra.includes(c[0])) continue;
      const total = s * 10 + c.filter(p => q.includes(p)).length / c.length + (extra.some(p => c.includes(p)) ? 0.8 : 0);
      if (total > puntos) { puntos = total; mejor = f.a; }
    }
  }
  return mejor;
}

// ---- Cantidades ----

const UNIDADES: Record<string, [string[], number]> = {
  taza: [['taza', 'tazas'], 200],
  bowl: [['bowl', 'bowls', 'bol', 'bols', 'tazon', 'tazones'], 400],
  plato: [['plato', 'platos'], 300],
  vaso: [['vaso', 'vasos'], 250],
  cda: [['cda', 'cdas', 'cucharada', 'cucharadas', 'cuchara', 'cucharas'], 15],
  cdta: [['cdta', 'cdtas', 'cdita', 'cditas', 'cucharadita', 'cucharaditas', 'cucharita', 'cucharitas'], 5],
  lata: [['lata', 'latas', 'conserva', 'conservas'], 120],
  pote: [['pote', 'potes'], 150],
  scoop: [['scoop', 'scoops', 'medida', 'medidas'], 30],
  tajada: [['tajada', 'tajadas', 'rebanada', 'rebanadas', 'rodaja', 'rodajas'], 30],
  punado: [['punado', 'punados'], 30],
  hoja: [['hoja', 'hojas'], 10],
  filete: [['filete', 'filetes'], 150]
};
const UNIDAD_DE = new Map(Object.entries(UNIDADES).flatMap(([u, [formas]]) => formas.map(f => [f, u] as const)));
const NUMEROS: Record<string, number> = { un: 1, una: 1, uno: 1, medio: 0.5, media: 0.5, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };

interface Cantidad { n: number | null; unidad: string | null; gramos: number | null }

export function leerCantidad(texto: string): Cantidad {
  let s = sinTildes(texto)
    .replace(/½/g, ' 1/2').replace(/¼/g, ' 1/4').replace(/¾/g, ' 3/4')
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/(?:(\d+)\s+)?(\d+)\s*\/\s*([1-9]\d*)/g, (_, e, a, b) => String((e ? +e : 0) + a / b))
    .replace(/[a-z]+/g, p => (p in NUMEROS ? String(NUMEROS[p]) : p));
  s = s.trim();
  // "2 × 1 lata" (formato de registros anteriores)
  let veces = 1;
  const x = s.match(/^([\d.]+)\s*[×x]\s*(?=\d)/);
  if (x) { veces = parseFloat(x[1]); s = s.slice(x[0].length); }

  const num = s.match(/\d+(?:\.\d+)?/);
  const n = num ? parseFloat(num[0]) * veces : null;
  const unidad = s.split(/[^a-z]+/).map(p => UNIDAD_DE.get(p)).find(Boolean) ?? null;

  const g = s.match(/(\d+(?:\.\d+)?)\s*(kg|kilos?|gr?s?|gramos?|ml|l|litros?)\b/);
  if (g) {
    const base = parseFloat(g[1]) * (/^(k|l)/.test(g[2]) ? 1000 : 1);
    // "2 latas de 120 g" son 240 g
    const varios = s.match(/^(\d+(?:\.\d+)?)\s+[a-z]+\s+de\s+\d/);
    return { n, unidad, gramos: base * veces * (varios ? parseFloat(varios[1]) : 1) };
  }
  // Un número grande sin unidad ("150") son gramos.
  if (n != null && n >= 20 && !/[a-z]/.test(s)) return { n, unidad, gramos: n };
  return { n, unidad, gramos: null };
}

function gramosDe(a: Alimento, cantidad: string): number {
  const c = leerCantidad(cantidad);
  if (c.gramos != null) return c.gramos;
  const porciones = a.porciones.map(([t, g]) => ({ g, ...leerCantidad(t) }));
  if (c.unidad) {
    const igual = porciones.find(p => p.unidad === c.unidad);
    const taza = porciones.find(p => p.unidad === 'taza');
    // Un bowl son unas 2 tazas.
    if (!igual && c.unidad === 'bowl' && taza) return (c.n ?? 1) * 2 * taza.g / (taza.n ?? 1);
    return (c.n ?? 1) * (igual ? igual.g / (igual.n ?? 1) : UNIDADES[c.unidad][1]);
  }
  if (c.n == null) return porciones[0].g;
  const base = porciones.find(p => p.gramos == null);
  return c.n * (base ? base.g / (base.n ?? 1) : porciones[0].g);
}

export interface Valores { kcal: number; proteina: number; gramos: number }

export function calcular(a: Alimento, cantidad: string): Valores {
  const g = gramosDe(a, cantidad);
  return { kcal: Math.round((a.k * g) / 100), proteina: Math.round((a.p * g) / 10) / 10, gramos: Math.round(g) };
}

/** Cuántas veces cabe `antes` en `ahora` ("2 tazas" / "1 taza" = 2), o null si no se pueden comparar. */
export function proporcion(ahora: string, antes: string): number | null {
  if (sinTildes(ahora).trim() === sinTildes(antes).trim()) return 1;
  const a = leerCantidad(ahora), b = leerCantidad(antes);
  if (a.gramos != null && b.gramos) return a.gramos / b.gramos;
  if (a.gramos != null || b.gramos != null || a.unidad !== b.unidad || !a.n || !b.n) return null;
  return a.n / b.n;
}

/** Separa "avena - 1 bowl", "3 huevos" o "1 cda de maní" en alimento y cantidad. */
export function separar(texto: string): { nombre: string; cantidad: string } | null {
  const t = texto.trim();
  const guion = t.match(/^(.+?)\s*(?:\s[-–—]|:)\s*(.+)$/);
  if (guion) return { nombre: guion[1].trim(), cantidad: guion[2].trim() };
  const m = t.match(/^((?:\d+(?:[.,/]\d+)?|½|¼|¾|medi[oa]|una?|dos|tres|cuatro)(?:\s*(?:g|gr|gramos|kg|ml)\b)?)\s+(?:de\s+)?(.+)$/i);
  if (!m) return null;
  const u = m[2].match(/^(\S+)\s+de\s+(.+)$/i);
  if (u && UNIDAD_DE.has(sinTildes(u[1]))) return { nombre: u[2], cantidad: `${m[1]} ${u[1]}` };
  return { nombre: m[2], cantidad: m[1] };
}

// ---- Número y unidad por separado (para los campos del registro) ----

/** Unidades que se pueden elegir: [id, singular, plural, texto en la lista]. */
export const OPCIONES_UNIDAD: [string, string, string, string][] = [
  ['unidad', 'unidad', 'unidades', 'unidad'],
  ['taza', 'taza', 'tazas', 'taza'],
  ['bowl', 'bowl', 'bowls', 'bowl (2 tazas aprox.)'],
  ['plato', 'plato', 'platos', 'plato'],
  ['cda', 'cucharada', 'cucharadas', 'cucharada'],
  ['cdta', 'cucharadita', 'cucharaditas', 'cucharadita'],
  ['g', 'g', 'g', 'gramos'],
  ['ml', 'ml', 'ml', 'ml'],
  ['vaso', 'vaso', 'vasos', 'vaso'],
  ['lata', 'lata', 'latas', 'lata'],
  ['pote', 'pote', 'potes', 'pote'],
  ['filete', 'filete', 'filetes', 'filete'],
  ['tajada', 'tajada', 'tajadas', 'tajada'],
  ['scoop', 'scoop', 'scoops', 'scoop'],
  ['punado', 'puñado', 'puñados', 'puñado'],
  ['hoja', 'hoja', 'hojas', 'hoja'],
  ['porcion', 'porción', 'porciones', 'porción']
];

/** "2 tazas" → número "2" y unidad "taza". Si la unidad no es de la lista, se devuelve tal cual está escrita. */
export function partirCantidad(texto: string): { n: string; unidad: string } {
  const m = texto.match(/^\s*(\d+\s+\d+\/\d+|\d*[½¼¾]|\d+(?:[.,]\d*)?(?:\/\d*)?)?\s*(.*)$/)!;
  const resto = m[2].trim();
  const limpio = sinTildes(resto);
  const u = OPCIONES_UNIDAD.find(([, s, p]) => limpio === sinTildes(s) || limpio === sinTildes(p))?.[0]
    ?? UNIDAD_DE.get(limpio) ?? (/^(gr|grs|gramos?)$/.test(limpio) ? 'g' : resto);
  return { n: m[1] ?? '', unidad: u || 'unidad' };
}

export function unirCantidad(n: string, unidad: string): string {
  const o = OPCIONES_UNIDAD.find(([id]) => id === unidad);
  const texto = o ? ((leerCantidad(n).n ?? 1) > 1 ? o[2] : o[1]) : unidad;
  return `${n} ${texto}`.trim();
}

/** Deja escrito "media lata" como "1/2 lata" y "3" como "3 unidades". */
export function ordenarCantidad(texto: string): string {
  const t = texto.trim().replace(/^medi[oa]\b/i, '1/2').replace(/^una?\b/i, '1').replace(/^dos\b/i, '2').replace(/^tres\b/i, '3').replace(/^cuatro\b/i, '4');
  if (/^\d{2,}$/.test(t) && +t >= 20) return `${t} g`;
  const { n, unidad } = partirCantidad(t);
  return unirCantidad(n || '1', unidad);
}

/** La porción más común de un alimento de la lista, como número y unidad. */
export function porcionHabitual(a: Alimento): string {
  const c = leerCantidad(a.porciones[0][0]);
  const { n } = partirCantidad(a.porciones[0][0]);
  return unirCantidad(n || '1', c.gramos != null ? 'g' : c.unidad ?? 'unidad');
}
