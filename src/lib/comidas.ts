import { signal } from '@preact/signals';
import { db } from './db';
import datos from '../data/comidas.json';
import listaAlimentos from '../data/alimentos.json';

export interface ComidaPlantilla {
  id: string;
  nombre: string;
  kcal: number;
  proteina: number;
  proteinaTexto?: string;
  alimentos: string[];
}

export interface Metas {
  kcal: [number, number];
  proteina: number;
  proteinaRango: [number, number];
  grasas: [number, number];
  carbohidratos: [number, number];
}

export const metas = datos.metas as Metas;
export const plantilla = datos.plantilla as ComidaPlantilla[];

export interface AlimentoEstimado { nombre: string; cantidad: string; kcal: number; proteina: number }

export interface ComidaReg {
  id?: number;
  fecha: string;
  hora: string;
  /** plantilla: marcada desde la plantilla; manual: escrita a mano; lista: armada con la lista de alimentos. */
  tipo: 'plantilla' | 'manual' | 'lista';
  /** A qué comida del día corresponde (desayuno, almuerzo…), si aplica. */
  plantillaId?: string;
  nombre: string;
  kcal: number;
  proteina: number;
  /** Calculado con valores promedio. */
  aproximado?: boolean;
  alimentos?: AlimentoEstimado[];
  nota?: string;
}

/** Se incrementa cada vez que cambia algo, para recargar las pantallas. */
export const versionComidas = signal(0);

export async function comidasDe(fecha: string): Promise<ComidaReg[]> {
  const filas = (await db.comidas.where('fecha').equals(fecha).toArray()) as unknown as ComidaReg[];
  return filas.sort((a, b) => a.hora.localeCompare(b.hora));
}

function horaAhora() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export async function agregarComida(c: Omit<ComidaReg, 'id' | 'hora'> & { hora?: string }) {
  await db.comidas.add({ ...c, hora: c.hora ?? horaAhora() } as unknown as Record<string, unknown>);
  versionComidas.value++;
}

export async function actualizarComida(c: ComidaReg) {
  if (c.id == null) return;
  await db.comidas.put(c as unknown as Record<string, unknown>);
  versionComidas.value++;
}

export async function borrarComida(id: number) {
  await db.comidas.delete(id);
  versionComidas.value++;
}

/** Marca o desmarca una comida de la plantilla tal cual. */
export async function alternarPlantilla(fecha: string, p: ComidaPlantilla, registros: ComidaReg[]) {
  const ya = registros.find(r => r.tipo === 'plantilla' && r.plantillaId === p.id);
  if (ya?.id != null) return borrarComida(ya.id);
  await agregarComida({ fecha, tipo: 'plantilla', plantillaId: p.id, nombre: p.nombre, kcal: p.kcal, proteina: p.proteina });
}

export function totales(rs: ComidaReg[]) {
  return rs.reduce((t, r) => ({ kcal: t.kcal + (r.kcal || 0), proteina: t.proteina + (r.proteina || 0) }), { kcal: 0, proteina: 0 });
}

// ---- Lista de alimentos ----

export interface Alimento {
  id: string;
  nombre: string;
  cat: string;
  /** kcal por 100 g */
  k: number;
  /** proteína (g) por 100 g */
  p: number;
  porciones: [string, number][];
}

export const categorias = listaAlimentos.categorias as { id: string; nombre: string }[];
export const alimentos = listaAlimentos.alimentos as Alimento[];

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function buscarAlimentos(texto: string, cat: string | null): Alimento[] {
  const palabras = sinTildes(texto).split(/\s+/).filter(Boolean);
  return alimentos.filter(a => (!cat || a.cat === cat) && palabras.every(w => sinTildes(a.nombre).includes(w)));
}

/** kcal y proteína para una cantidad en gramos. */
export function calcular(a: Alimento, gramos: number): { kcal: number; proteina: number } {
  return { kcal: Math.round((a.k * gramos) / 100), proteina: Math.round((a.p * gramos) / 10) / 10 };
}

const CLAVE_RECIENTES = 'alimentosRecientes';

export function recientes(): Alimento[] {
  try {
    const ids = JSON.parse(localStorage.getItem(CLAVE_RECIENTES) ?? '[]') as string[];
    return ids.map(id => alimentos.find(a => a.id === id)).filter((a): a is Alimento => !!a);
  } catch { return []; }
}

export function marcarReciente(ids: string[]) {
  const previos = recientes().map(a => a.id);
  const nuevos = [...new Set([...ids, ...previos])].slice(0, 12);
  localStorage.setItem(CLAVE_RECIENTES, JSON.stringify(nuevos));
}
