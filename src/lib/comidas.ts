import { signal } from '@preact/signals';
import { db } from './db';
import datos from '../data/comidas.json';
import { alimentos, calcular, palabras, porcionHabitual, proporcion, reconocer, sinTildes, sonido } from './estimar';

export interface Metas {
  kcal: [number, number];
  proteina: number;
  proteinaRango: [number, number];
  grasas: [number, number];
  carbohidratos: [number, number];
}

type Par = [string, string];

export const metas = datos.metas as Metas;

/** Momentos del día. '' = otras comidas. */
export const momentos = [...datos.momentos, { id: '', nombre: 'Otros / snacks' }];

export interface AlimentoReg {
  nombre: string;
  cantidad: string;
  kcal: number;
  proteina: number;
  /** El usuario escribió las calorías y la proteína; se recuerdan para la próxima vez. */
  manual?: boolean;
}

export interface ComidaReg {
  id?: number;
  fecha: string;
  /** Vacía si se registró en un día posterior. */
  hora: string;
  /** 'manual' en los registros nuevos. 'plantilla' y 'lista' quedan de versiones anteriores. */
  tipo: 'plantilla' | 'manual' | 'lista';
  /** Momento del día (desayuno, almuerzo…), si aplica. */
  plantillaId?: string;
  nombre: string;
  kcal: number;
  proteina: number;
  /** Calculado con valores promedio. */
  aproximado?: boolean;
  alimentos?: AlimentoReg[];
  nota?: string;
}

/** Se incrementa cada vez que cambia algo, para recargar las pantallas. */
export const versionComidas = signal(0);

/** Todas las comidas, de la más antigua a la más reciente. */
export async function todasLasComidas(): Promise<ComidaReg[]> {
  const filas = (await db.comidas.toArray()) as unknown as ComidaReg[];
  return filas.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora) || (a.id ?? 0) - (b.id ?? 0));
}

export function horaAhora() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Crea la comida, o la actualiza si ya tiene id. */
export async function guardarComida(c: ComidaReg) {
  await db.comidas.put(c as unknown as Record<string, unknown>);
  versionComidas.value++;
}

export async function borrarComida(id: number) {
  await db.comidas.delete(id);
  versionComidas.value++;
}

export function totales(rs: { kcal: number; proteina: number }[]) {
  return rs.reduce((t, r) => ({ kcal: t.kcal + (r.kcal || 0), proteina: t.proteina + (r.proteina || 0) }), { kcal: 0, proteina: 0 });
}

/** Los alimentos de una comida. Los registros antiguos sin detalle se muestran como un solo renglón. */
export function itemsDe(r: ComidaReg): AlimentoReg[] {
  if (r.alimentos?.length) return r.alimentos;
  return [{ nombre: r.nombre, cantidad: '1 porción', kcal: r.kcal, proteina: r.proteina, manual: true }];
}

const claveNombre = (s: string) => palabras(s).sort().join(' ') || sinTildes(s).trim();

export interface Estimacion { kcal: number; proteina: number; manual?: boolean; gramos?: number; fuente: string }

/** Calcula un renglón: primero con lo que el usuario corrigió antes, luego con la lista de alimentos. */
export function estimar(nombre: string, cantidad: string, historial: ComidaReg[]): Estimacion | null {
  const clave = claveNombre(nombre);
  if (!clave) return null;
  for (let i = historial.length - 1; i >= 0; i--) {
    for (const a of historial[i].alimentos ?? []) {
      if (!a.manual || claveNombre(a.nombre) !== clave) continue;
      const f = cantidad.trim() ? proporcion(cantidad, a.cantidad) : 1;
      if (f != null) return { kcal: Math.round(a.kcal * f), proteina: Math.round(a.proteina * f * 10) / 10, manual: true, fuente: 'tus datos' };
    }
  }
  const al = reconocer(nombre, cantidad);
  return al && { ...calcular(al, cantidad), fuente: al.nombre };
}

// ---- Comidas que se repiten ----

/** Comida que se registró en 2 días distintos o más. */
export interface Receta {
  nombre: string;
  alimentos: AlimentoReg[];
  dias: number;
}

interface Escrito { nombre: string; cantidad: string }

/** Identifica el alimento aunque esté escrito distinto ("atún" = "conserva de pescado"), sin importar la cantidad. */
const claveAlimento = (a: Escrito) => reconocer(a.nombre)?.id ?? claveNombre(a.nombre);
const claves = (as: Escrito[]) => new Set(as.map(claveAlimento));

function parecido(a: Set<string>, b: Set<string>) {
  const comunes = [...a].filter(x => b.has(x)).length;
  return comunes / (a.size + b.size - comunes);
}

export const resumen = (as: { nombre: string }[]) => as.slice(0, 3).map(a => a.nombre).join(', ') + (as.length > 3 ? '…' : '');

/**
 * Junta las comidas parecidas y devuelve solo las repetidas en 2 días o más, con los alimentos de la última vez.
 * Primero las de ese momento del día, luego las más repetidas.
 */
export function recetas(historial: ComidaReg[], momento: string): Receta[] {
  const grupos: { alimentos: AlimentoReg[]; fechas: Set<string>; momentos: Set<string>; k: Set<string> }[] = [];
  for (let i = historial.length - 1; i >= 0; i--) {
    const r = historial[i];
    if (!r.alimentos?.length) continue;
    const k = claves(r.alimentos);
    let g = grupos.find(x => parecido(x.k, k) >= 0.6);
    if (!g) grupos.push(g = { alimentos: r.alimentos, fechas: new Set(), momentos: new Set(), k });
    g.fechas.add(r.fecha);
    g.momentos.add(r.plantillaId ?? '');
  }
  return grupos
    .filter(g => g.fechas.size >= 2)
    .sort((a, b) => +b.momentos.has(momento) - +a.momentos.has(momento) || b.fechas.size - a.fechas.size)
    .map(g => ({ nombre: resumen(g.alimentos), alimentos: g.alimentos, dias: g.fechas.size }));
}

/** Recetas que se parecen a lo que se está escribiendo, con los alimentos que faltarían. */
export function parecidas(escritos: Escrito[], conocidas: Receta[]) {
  const k = claves(escritos);
  if (!k.size) return [];
  return conocidas
    .map(c => ({
      receta: c,
      faltan: c.alimentos.filter(a => !k.has(claveAlimento(a))),
      comunes: [...claves(c.alimentos)].filter(x => k.has(x)).length
    }))
    .filter(x => x.faltan.length > 0 && x.comunes / k.size >= 0.6)
    .sort((a, b) => b.comunes - a.comunes)
    .slice(0, 2);
}

/** Alimentos sueltos: los más usados por el usuario y luego los que suele tener en casa. */
export function alimentosFrecuentes(historial: ComidaReg[]): Escrito[] {
  const m = new Map<string, Escrito & { n: number }>();
  for (const a of historial.flatMap(r => r.alimentos ?? [])) {
    const k = claveAlimento(a);
    m.set(k, { nombre: a.nombre, cantidad: a.cantidad, n: (m.get(k)?.n ?? 0) + 1 });
  }
  const despensa = (datos.despensa as unknown as Par[]).map(([nombre, cantidad]) => ({ nombre, cantidad }));
  return [...[...m.values()].sort((a, b) => b.n - a.n), ...despensa.filter(d => !m.has(claveAlimento(d)))];
}

/** Cantidad con la que arranca un alimento: la última que usó, o la porción más común. */
export function cantidadInicial(nombre: string, frecuentes: Escrito[]): string {
  const k = claveAlimento({ nombre, cantidad: '' });
  const usado = k && frecuentes.find(f => claveAlimento(f) === k);
  if (usado) return usado.cantidad;
  const a = reconocer(nombre);
  return a ? porcionHabitual(a) : '1 unidad';
}

/** Sugerencias mientras se escribe el nombre de un alimento. */
export function autocompletar(texto: string, frecuentes: Escrito[]): Escrito[] {
  const q = sonido(texto).split(/\s+/).filter(Boolean);
  if (!q.length) return [];
  const coincide = (s: string) => {
    const ps = sonido(s).split(/[^a-z0-9]+/);
    return q.every(w => ps.some(p => p.startsWith(w)));
  };
  const vistos = new Set<string>();
  return [
    ...frecuentes.filter(f => coincide(f.nombre)),
    ...alimentos.filter(a => coincide([a.nombre, ...(a.alias ?? [])].join(' '))).map(a => ({ nombre: a.nombre, cantidad: porcionHabitual(a) }))
  ].filter(f => {
    const k = claveNombre(f.nombre);
    return !vistos.has(k) && !!vistos.add(k);
  }).slice(0, 5);
}
