import { signal, computed } from '@preact/signals';
import { db } from './db';
import type { Ajustes, Rutina } from './tipos';
import type { Equipo } from './cargas';
import rutinaBase from '../data/rutina.json';
import { hoyISO, semanaPrograma } from './fechas';

export const rutinaOriginal = rutinaBase as unknown as Rutina;

export const ajustes = signal<Ajustes>({});
export const rutinaPersonal = signal<Rutina | null>(null);
/** Semanas marcadas como descarga. */
export const descargas = signal<number[]>([]);
/** semana -> ejercicios dejados por dolor rojo */
export const bloqueosDolor = signal<Record<string, string[]>>({});
/** ejercicio -> índice de palanca de progresión en uso */
export const palancas = signal<Record<string, number>>({});
/** Clave de la API de Anthropic. Solo vive en este teléfono: nunca se exporta. */
export const apiKey = signal<string | null>(null);
export const cargado = signal(false);
/** Fecha usada como "hoy" (se refresca al volver a la app). */
export const hoy = signal(hoyISO());

export const rutina = computed<Rutina>(() => rutinaPersonal.value ?? rutinaOriginal);

export const equipo = computed<Equipo>(() => {
  const e = rutina.value.equipo;
  const a = ajustes.value;
  return {
    barraKg: a.barraKg ?? e.barraKg,
    mangoKg: a.mangoKg ?? e.mangoKg,
    discoKg: a.discoKg ?? e.discoKg,
    discos: a.discos ?? e.discos
  };
});

export const semanaActual = computed(() => semanaPrograma(ajustes.value.fechaInicio, hoy.value));

const CLAVES = { ajustes, rutinaPersonal, descargas, bloqueosDolor, palancas, apiKey } as const;
type Clave = keyof typeof CLAVES;

export async function cargarStore() {
  const filas = await db.kv.toArray();
  for (const f of filas) {
    const s = (CLAVES as Record<string, { value: unknown }>)[f.k];
    if (s) s.value = f.v;
  }
  cargado.value = true;
}

export async function guardar<K extends Clave>(k: K, v: (typeof CLAVES)[K]['value']) {
  (CLAVES[k] as { value: unknown }).value = v;
  await db.kv.put({ k, v: JSON.parse(JSON.stringify(v)) });
}

export function esDescarga(semana: number): boolean {
  return descargas.value.includes(semana);
}
