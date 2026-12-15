import type { Bloque, BloqueResuelto, Rutina, ItemGuiado, Articulacion } from './tipos';
import { usaPeso } from './cargas';

export interface OpcionesSesion {
  semana: number;
  descarga: boolean;
  /** Ejercicios dejados esta semana por dolor rojo. */
  bloqueadosDolor: string[];
  /** Cambios elegidos en la sesión: bloqueKey -> ejercicioId. */
  sustituciones?: Record<string, string>;
}

function rirMin(rir?: string): number | undefined {
  if (!rir) return undefined;
  const n = parseFloat(rir);
  return isNaN(n) ? undefined : n;
}
export { rirMin };

/** Valor de sustitución que indica "hoy no hago este bloque opcional". */
export const OMITIR = '@omitir';

/** Arma la sesión de un día aplicando las reglas de semana, descarga y dolor. */
export function armarSesion(rutina: Rutina, dia: string, op: OpcionesSesion): BloqueResuelto[] {
  const d = rutina.dias[dia];
  if (!d) return [];
  const reglaSem = rutina.semanas[String(op.semana)];
  return d.bloques.map((orig, idx) => {
    const key = `${dia}-${idx}`;
    let b: Bloque = { ...orig };
    const notas: string[] = [];
    let bloqueado: string | undefined;

    if (b.desdeSemana && op.semana < b.desdeSemana) {
      if (b.antes) {
        // El reemplazo solo hereda el grupo; series, reps, RIR y descanso son los suyos.
        b = { grupo: orig.grupo, ejercicio: orig.ejercicio, ...orig.antes };
        if (b.nota) notas.push(b.nota);
      } else {
        bloqueado = `Se desbloquea en la semana ${orig.desdeSemana}.`;
      }
    } else if (b.nota) {
      notas.push(b.nota);
    }

    // Bloque opcional que hoy no se hace: se cambia por lo indicado en "siOmite".
    const puedeOmitir = !bloqueado && !!b.opcional && !!b.siOmite;
    const omitido = puedeOmitir && op.sustituciones?.[key] === OMITIR;
    if (omitido) {
      b = { grupo: orig.grupo, ejercicio: orig.ejercicio, ...orig.siOmite };
      notas.length = 0;
      if (b.nota) notas.push(b.nota);
    }

    if (b.variantes) {
      for (const v of b.variantes) if (op.semana >= v.desdeSemana) b.ejercicio = v.ejercicio;
    }

    const sust = op.sustituciones?.[key];
    let ejercicioId = sust && sust !== OMITIR ? sust : b.ejercicio;
    let alternativaDe: string | undefined;
    if (ejercicioId !== b.ejercicio && !(b.opciones ?? []).includes(ejercicioId)) alternativaDe = b.ejercicio;

    if (!bloqueado && op.bloqueadosDolor.includes(ejercicioId)) {
      bloqueado = 'Dolor alto: este ejercicio se deja esta semana.';
    }

    const tipo = b.tipo ?? 'series';
    let series = b.series ?? 1;
    let rir = b.rir ?? d.rirDia;
    const esTiempo = !!b.tiempo;
    // Ejercicios por tiempo e intervalos no llevan RIR.
    if (esTiempo || tipo === 'intervalos') rir = undefined;

    if (tipo === 'series') {
      if (reglaSem) {
        series = Math.min(series, reglaSem.series);
        if (!esTiempo) rir = reglaSem.rir;
      }
      if (op.descarga) {
        series = Math.max(1, Math.ceil(series * rutina.descarga.factorSeries));
        if (!esTiempo) rir = rutina.descarga.rir;
      }
    }

    const ejercicio = rutina.ejercicios[ejercicioId];
    if (!ejercicio) {
      bloqueado = `Ejercicio "${ejercicioId}" no existe en rutina.json.`;
    }

    return {
      key, idx, tipo, ejercicioId,
      ejercicio: ejercicio ?? { nombre: ejercicioId, articulacion: 'core', carga: 'corporal', indicaciones: [] },
      series,
      reps: b.reps, tiempo: b.tiempo, porLado: b.porLado,
      descanso: b.descanso ?? 60,
      rir, notas, grupo: b.grupo, opciones: b.opciones, opcional: b.opcional,
      rondas: b.rondas, trabajo: b.trabajo, pausa: b.pausa,
      bloqueado, alternativaDe, puedeOmitir, omitido
    } satisfies BloqueResuelto;
  });
}

export function nombreItem(it: ItemGuiado, semana: number): string {
  let n = it.nombre;
  for (const v of it.variantes ?? []) if (semana >= v.desdeSemana) n = v.nombre;
  return n;
}

export type Pantalla =
  | { tipo: 'calentamiento' }
  | { tipo: 'ejercicio'; keys: string[]; titulo: string }
  | { tipo: 'intervalos'; key: string }
  | { tipo: 'movilidad' }
  | { tipo: 'fin' };

/** Divide la sesión en pantallas: una por ejercicio o por par. */
export function armarPantallas(bloques: BloqueResuelto[], movilidad: boolean): Pantalla[] {
  const p: Pantalla[] = [{ tipo: 'calentamiento' }];
  const activos = bloques.filter(b => !b.bloqueado);
  let i = 0;
  while (i < activos.length) {
    const b = activos[i];
    if (b.tipo === 'intervalos') {
      p.push({ tipo: 'intervalos', key: b.key });
      i++;
      continue;
    }
    if (b.grupo) {
      const g = [b];
      while (i + g.length < activos.length && activos[i + g.length].grupo === b.grupo && activos[i + g.length].tipo === 'series') g.push(activos[i + g.length]);
      p.push({ tipo: 'ejercicio', keys: g.map(x => x.key), titulo: b.grupo === 'Core' ? 'Core' : `Par ${b.grupo}` });
      i += g.length;
    } else {
      p.push({ tipo: 'ejercicio', keys: [b.key], titulo: b.ejercicio.nombre });
      i++;
    }
  }
  if (movilidad) p.push({ tipo: 'movilidad' });
  p.push({ tipo: 'fin' });
  return p;
}

export interface Slot { id: string; key: string; serie: number }

/** Orden de series: seguidas en un ejercicio, alternadas en un par. */
export function slotsDe(bloques: BloqueResuelto[]): Slot[] {
  const max = Math.max(...bloques.map(b => b.series));
  const r: Slot[] = [];
  if (bloques.length === 1) {
    for (let s = 0; s < bloques[0].series; s++) r.push({ id: `${bloques[0].key}#${s}`, key: bloques[0].key, serie: s });
    return r;
  }
  for (let s = 0; s < max; s++) {
    for (const b of bloques) if (s < b.series) r.push({ id: `${b.key}#${s}`, key: b.key, serie: s });
  }
  return r;
}

/** Articulaciones que ya se calentaron con banda antes de una pantalla. */
export function articulacionesPrevias(pantallas: Pantalla[], hasta: number, porKey: Record<string, BloqueResuelto>): Set<Articulacion> {
  const s = new Set<Articulacion>();
  for (let i = 0; i < hasta; i++) {
    const p = pantallas[i];
    if (p.tipo === 'ejercicio') for (const k of p.keys) s.add(porKey[k].ejercicio.articulacion);
  }
  return s;
}

/** Índice de la primera pantalla con un ejercicio con peso (lleva aproximación al 75%). */
export function primeraConPeso(pantallas: Pantalla[], porKey: Record<string, BloqueResuelto>): number {
  return pantallas.findIndex(p => p.tipo === 'ejercicio' && p.keys.some(k => usaPeso(porKey[k].ejercicio.carga)));
}

export function textoObjetivo(b: BloqueResuelto): string {
  const lado = b.porLado ? ` por ${b.porLado}` : '';
  if (b.tipo === 'intervalos') return `${b.rondas?.[0]}-${b.rondas?.[1]} rondas de ${b.trabajo} s / ${b.pausa} s`;
  if (b.tiempo) return `${b.series} × ${b.tiempo[0]}-${b.tiempo[1]} s${lado}`;
  if (b.reps) {
    const r = b.reps[0] === b.reps[1] ? `${b.reps[0]}` : `${b.reps[0]}-${b.reps[1]}`;
    return `${b.series} × ${r}${lado}`;
  }
  return `${b.series} series${lado}`;
}
