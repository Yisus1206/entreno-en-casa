import { signal } from '@preact/signals';
import { db } from './db';
import { semanaPrograma } from './fechas';
import type { Rutina, SerieReg } from './tipos';

export interface Medicion {
  id?: number;
  fecha: string;
  /** kg */
  peso?: number;
  /** cm, a la altura del ombligo */
  cintura?: number;
}

export const versionMediciones = signal(0);

export async function todasMediciones(): Promise<Medicion[]> {
  const ms = (await db.mediciones.toArray()) as unknown as Medicion[];
  return ms.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Guarda (o reemplaza) los valores del día. Un campo vacío no borra el que ya había. */
export async function guardarMedicion(fecha: string, datos: { peso?: number; cintura?: number }) {
  const previa = (await db.mediciones.where('fecha').equals(fecha).first()) as unknown as Medicion | undefined;
  const nueva: Medicion = { ...previa, fecha };
  if (datos.peso != null) nueva.peso = datos.peso;
  if (datos.cintura != null) nueva.cintura = datos.cintura;
  await db.mediciones.put(nueva as unknown as Record<string, unknown>);
  versionMediciones.value++;
}

export async function borrarMedicion(id: number) {
  await db.mediciones.delete(id);
  versionMediciones.value++;
}

export interface Semana { semana: number; peso?: number; cintura?: number; pesajes: number }

const promedio = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : undefined);

/** Promedios por semana del programa (0 = antes de empezar). */
export function resumenSemanal(ms: Medicion[], fechaInicio?: string): Semana[] {
  const grupos = new Map<number, Medicion[]>();
  for (const m of ms) {
    const s = semanaPrograma(fechaInicio, m.fecha);
    grupos.set(s, [...(grupos.get(s) ?? []), m]);
  }
  return [...grupos.entries()].sort((a, b) => a[0] - b[0]).map(([semana, g]) => {
    const pesos = g.flatMap(m => (m.peso != null ? [m.peso] : []));
    const cinturas = g.flatMap(m => (m.cintura != null ? [m.cintura] : []));
    return { semana, peso: promedio(pesos), cintura: promedio(cinturas), pesajes: pesos.length };
  });
}

export interface PuntoEjercicio {
  semana: number;
  /** Peso más alto usado en la semana (kg). */
  peso?: number;
  /** Mejor serie: más repeticiones con ese peso (o segundos si es por tiempo). */
  mejor: number;
}

/** Mejor serie por semana y por ejercicio. */
export function progresoEjercicios(series: SerieReg[]): Map<string, PuntoEjercicio[]> {
  const porEj = new Map<string, Map<number, SerieReg[]>>();
  for (const s of series) {
    const sem = porEj.get(s.ejercicioId) ?? new Map<number, SerieReg[]>();
    sem.set(s.semana, [...(sem.get(s.semana) ?? []), s]);
    porEj.set(s.ejercicioId, sem);
  }
  const out = new Map<string, PuntoEjercicio[]>();
  for (const [ej, semanas] of porEj) {
    const puntos: PuntoEjercicio[] = [];
    for (const [semana, ss] of [...semanas.entries()].sort((a, b) => a[0] - b[0])) {
      const conPeso = ss.filter(s => (s.peso ?? 0) > 0);
      if (conPeso.length) {
        const max = Math.max(...conPeso.map(s => s.peso!));
        puntos.push({ semana, peso: max, mejor: Math.max(...conPeso.filter(s => s.peso === max).map(s => s.reps ?? 0)) });
      } else {
        puntos.push({ semana, mejor: Math.max(...ss.map(s => s.seg ?? s.reps ?? 0)) });
      }
    }
    if (puntos.some(p => p.mejor > 0)) out.set(ej, puntos);
  }
  return out;
}

/** true si la mejor serie de b supera a la de a (más peso, o igual peso y más reps). */
function mejoro(a: PuntoEjercicio, b: PuntoEjercicio) {
  if ((b.peso ?? 0) > (a.peso ?? 0)) return true;
  return (b.peso ?? 0) === (a.peso ?? 0) && b.mejor > a.mejor;
}

export interface AvisoProgreso {
  tipo: 'faltan' | 'bien' | 'cintura' | 'fuerza' | 'estancado';
  titulo: string;
  texto: string;
}

/**
 * Compara la última semana con datos contra la de 4 semanas antes.
 * Cintura: baja si cae al menos 0,5 cm. Fuerza: sube si al menos un ejercicio mejora su mejor serie.
 */
export function avisoCuatroSemanas(semanas: Semana[], ejercicios: Map<string, PuntoEjercicio[]>, rutina: Rutina): AvisoProgreso {
  const conCintura = semanas.filter(s => s.cintura != null && s.semana > 0);
  const ultima = conCintura[conCintura.length - 1];
  const base = ultima && [...conCintura].reverse().find(s => s.semana <= ultima.semana - 4);
  if (!ultima || !base) {
    return {
      tipo: 'faltan',
      titulo: 'Aviso de 4 semanas',
      texto: 'Necesito al menos 4 semanas con medidas de cintura para comparar. Mídete una vez por semana, en ayunas.'
    };
  }
  const bajaCintura = ultima.cintura! <= base.cintura! - 0.5;
  const mejorados: string[] = [];
  for (const [ej, ps] of ejercicios) {
    const antes = [...ps].reverse().find(p => p.semana <= base.semana) ?? ps[0];
    const ahora = [...ps].reverse().find(p => p.semana <= ultima.semana);
    if (antes && ahora && ahora.semana > antes.semana && mejoro(antes, ahora)) mejorados.push(rutina.ejercicios[ej]?.nombre ?? ej);
  }
  const subeFuerza = mejorados.length > 0;
  const dif = (ultima.cintura! - base.cintura!).toLocaleString('es', { maximumFractionDigits: 1, signDisplay: 'always' });
  const periodo = `semana ${base.semana} → ${ultima.semana}`;

  if (bajaCintura && subeFuerza) {
    return { tipo: 'bien', titulo: 'Vas bien', texto: `Cintura ${dif} cm y mejoraste en ${mejorados.length} ejercicio(s) (${periodo}). Sigue igual.` };
  }
  if (bajaCintura) {
    return { tipo: 'fuerza', titulo: 'Baja la cintura, la fuerza no sube', texto: `Cintura ${dif} cm, pero ningún ejercicio mejoró (${periodo}). Asegura la proteína (mínimo 145 g), duerme bien y revisa que no estés comiendo muy poco.` };
  }
  if (subeFuerza) {
    return { tipo: 'cintura', titulo: 'Sube la fuerza, la cintura no baja', texto: `Mejoraste en ${mejorados.length} ejercicio(s), pero la cintura cambió ${dif} cm (${periodo}). Si sigue así, baja unas 100-150 kcal al día (por ejemplo, media taza menos de arroz).` };
  }
  return {
    tipo: 'estancado',
    titulo: '4 semanas sin progreso',
    texto: `Ni la cintura bajó (${dif} cm) ni mejoró ningún ejercicio (${periodo}). Baja 100-150 kcal al día, revisa el sueño y si toca una semana de descarga.`
  };
}
