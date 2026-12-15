import { signal } from '@preact/signals';
import { db } from './db';
import datos from '../data/comidas.json';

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
  /** plantilla: marcada desde la lista; manual: escrita a mano; foto: estimada por foto. */
  tipo: 'plantilla' | 'manual' | 'foto';
  /** A qué comida del día corresponde (desayuno, almuerzo…), si aplica. */
  plantillaId?: string;
  nombre: string;
  kcal: number;
  proteina: number;
  /** Las estimaciones por foto son aproximadas. */
  aproximado?: boolean;
  alimentos?: AlimentoEstimado[];
  nota?: string;
  miniatura?: string;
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

/** Texto de la plantilla para dar contexto al análisis de fotos. */
export function plantillaComoTexto(): string {
  return plantilla.map(p => `- ${p.nombre} (${p.kcal} kcal, ${p.proteinaTexto ?? p.proteina + ' g'} de proteína): ${p.alimentos.join('; ')}`).join('\n');
}
