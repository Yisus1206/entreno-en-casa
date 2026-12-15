import { signal } from '@preact/signals';
import { db } from './db';
import { armarSesion } from './programa';
import { sesionBajo } from './progresion';
import { rutina } from './store';
import type { SerieReg, Sesion } from './tipos';
import { mantenerPantalla } from './aviso';

export interface RegistroSlot {
  ejercicioId: string;
  peso?: number;
  reps?: number;
  seg?: number;
  rir?: number;
  dolor?: number;
  ts: number;
}

export interface SesionActiva {
  id: string;
  fecha: string;
  dia: string;
  semana: number;
  descarga: boolean;
  inicio: number;
  pantalla: number;
  /** Ejercicios bloqueados por dolor al empezar (fijo durante la sesión). */
  bloqueadosInicio: string[];
  registros: Record<string, RegistroSlot>;
  checks: Record<string, boolean>;
  sustituciones: Record<string, string>;
  saltados: Record<string, string>;
  descansoFin?: number;
  descansoDur?: number;
  sogaRondas?: number;
}

const CLAVE = 'sesionActiva';

function leer(): SesionActiva | null {
  try {
    const t = localStorage.getItem(CLAVE);
    return t ? (JSON.parse(t) as SesionActiva) : null;
  } catch { return null; }
}

export const sesion = signal<SesionActiva | null>(leer());

export function recargarSesion() {
  sesion.value = leer();
}

/** Cambia la sesión en curso y la guarda al instante (por si se cierra la app). */
export function actualizar(fn: (s: SesionActiva) => void) {
  const s = sesion.value;
  if (!s) return;
  const copia: SesionActiva = JSON.parse(JSON.stringify(s));
  fn(copia);
  localStorage.setItem(CLAVE, JSON.stringify(copia));
  sesion.value = copia;
}

export function iniciarSesion(datos: Pick<SesionActiva, 'fecha' | 'dia' | 'semana' | 'descarga' | 'bloqueadosInicio'>) {
  const s: SesionActiva = {
    ...datos,
    id: `${datos.fecha}-${datos.dia}-${Date.now().toString(36)}`,
    inicio: Date.now(),
    pantalla: 0,
    registros: {}, checks: {}, sustituciones: {}, saltados: {}
  };
  localStorage.setItem(CLAVE, JSON.stringify(s));
  sesion.value = s;
  mantenerPantalla(true);
}

/** Empieza de nuevo la misma sesión: borra series, casillas y cronómetro. */
export function reiniciarSesion(fechaHoy: string) {
  const s = sesion.value;
  if (!s) return;
  iniciarSesion({ fecha: fechaHoy, dia: s.dia, semana: s.semana, descarga: s.descarga, bloqueadosInicio: s.bloqueadosInicio });
}

export function descartarSesion() {
  localStorage.removeItem(CLAVE);
  sesion.value = null;
  mantenerPantalla(false);
}

/** Pasa la sesión al historial. */
export async function terminarSesion(): Promise<Sesion | null> {
  const s = sesion.value;
  if (!s) return null;
  const bloques = armarSesion(rutina.value, s.dia, {
    semana: s.semana, descarga: s.descarga, bloqueadosDolor: s.bloqueadosInicio, sustituciones: s.sustituciones
  });
  const conocidas = new Set(bloques.map(b => b.key));
  const series: SerieReg[] = Object.entries(s.registros)
    .map(([slot, r]) => {
      const [key, n] = slot.split('#');
      return {
        sesionId: s.id, fecha: s.fecha, semana: s.semana, dia: s.dia,
        bloqueKey: key, ejercicioId: r.ejercicioId, serie: Number(n),
        peso: r.peso, reps: r.reps, seg: r.seg, rir: r.rir, dolor: r.dolor
      };
    })
    .filter(x => conocidas.has(x.bloqueKey))
    .sort((a, b) => a.bloqueKey.localeCompare(b.bloqueKey, undefined, { numeric: true }) || a.serie - b.serie);

  const bajo = s.descarga ? false : await sesionBajo(s.id, series);
  const reg: Sesion = {
    id: s.id, fecha: s.fecha, dia: s.dia, semana: s.semana, descarga: s.descarga,
    inicio: s.inicio, fin: Date.now(), bajo, sogaRondas: s.sogaRondas
  };
  await db.transaction('rw', db.sesiones, db.series, async () => {
    await db.sesiones.put(reg);
    await db.series.where('sesionId').equals(s.id).delete();
    await db.series.bulkAdd(series);
  });
  descartarSesion();
  return reg;
}
