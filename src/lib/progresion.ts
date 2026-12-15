import type { BloqueResuelto, SerieReg, Sesion, Rutina } from './tipos';
import { db } from './db';
import { opcionesPeso, redondearAbajo, siguientePeso, usaPeso, type Equipo } from './cargas';
import { rirMin } from './programa';

export interface Sugerencia {
  peso?: number;
  repsPrevias?: number[];
  texto: string;
  tipo: 'inicio' | 'mantener' | 'subir' | 'palanca' | 'cuidado';
  palanca?: string;
}

/** Series de la última sesión en la que se hizo el ejercicio. */
export async function ultimasSeries(ejercicioId: string, excluirSesion?: string): Promise<SerieReg[]> {
  const todas = await db.series.where('ejercicioId').equals(ejercicioId).toArray();
  const filtradas = todas.filter(s => s.sesionId !== excluirSesion);
  if (!filtradas.length) return [];
  filtradas.sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : (b.id ?? 0) - (a.id ?? 0)));
  const sid = filtradas[0].sesionId;
  return filtradas.filter(s => s.sesionId === sid).sort((a, b) => a.serie - b.serie);
}

/** Doble progresión: tope del rango en todas las series con el RIR indicado -> sube peso o la siguiente palanca. */
export function sugerir(b: BloqueResuelto, previas: SerieReg[], equipo: Equipo, rutina: Rutina, palancaIdx: number): Sugerencia {
  const ej = b.ejercicio;
  const conPeso = usaPeso(ej.carga);
  const inicial = conPeso ? redondearAbajo(ej.carga, equipo, ej.pesoInicial ?? opcionesPeso(ej.carga, equipo)[0] ?? 0) : undefined;
  const palancasDisp = rutina.progresion.palancas.filter(p => !(ej.nuncaFallo && /rest-pause/i.test(p)));
  // palancaIdx = palanca que ya usas (0 = más reps). Se sugiere la siguiente.
  const palanca = palancasDisp[Math.min(palancaIdx + 1, palancasDisp.length - 1)];

  if (!previas.length) {
    return { peso: inicial, tipo: 'inicio', texto: conPeso ? `Primera vez: empieza con ${inicial} kg y busca el rango con buena técnica.` : 'Primera vez: busca el rango con buena técnica.' };
  }

  const pesoPrev = conPeso ? Math.max(...previas.map(s => s.peso ?? 0)) || inicial : undefined;
  const repsPrevias = previas.map(s => (b.tiempo ? s.seg : s.reps) ?? 0);
  const dolorMax = Math.max(...previas.map(s => s.dolor ?? 0));

  if (dolorMax >= rutina.reglaDolor.amarillo) {
    return { peso: pesoPrev, repsPrevias, tipo: 'cuidado', texto: `La última vez marcaste dolor ${dolorMax}/10. Mantén o baja el peso; si vuelve, usa la alternativa.` };
  }

  const tope = b.tiempo ? b.tiempo[1] : b.reps?.[1];
  const objetivoRir = rirMin(b.rir);
  const llegoTope = tope !== undefined && previas.length >= b.series &&
    previas.every(s => ((b.tiempo ? s.seg : s.reps) ?? 0) >= tope && (objetivoRir === undefined || s.rir === undefined || s.rir >= objetivoRir));

  if (!llegoTope) {
    const meta = tope !== undefined ? `hasta ${tope}${b.tiempo ? ' s' : ''} en todas las series` : 'una repetición más que la vez pasada';
    return { peso: pesoPrev, repsPrevias, tipo: 'mantener', texto: conPeso ? `Mantén ${pesoPrev} kg y suma ${b.tiempo ? 'segundos' : 'reps'}: ${meta}.` : `Suma ${b.tiempo ? 'segundos' : 'reps'}: ${meta}.` };
  }

  if (conPeso && pesoPrev !== undefined) {
    const sig = siguientePeso(ej.carga, equipo, pesoPrev);
    if (sig !== undefined) {
      return { peso: sig, repsPrevias, tipo: 'subir', texto: `¡Llegaste al tope! Sube a ${sig} kg y vuelve a la parte baja del rango.` };
    }
  }
  // Primera palanca (más reps): mientras no llegue a 25-30 reps, sigue sumando reps.
  const extendidas = rutina.progresion.repsMaxExtendidas;
  if (palancaIdx === 0 && !b.tiempo && Math.min(...repsPrevias) < extendidas) {
    return {
      peso: pesoPrev, repsPrevias, tipo: 'mantener',
      texto: `${conPeso ? 'Sin más peso disponible' : 'Tope del rango'}: sigue sumando reps hasta ${extendidas} en todas las series (tu mínimo fue ${Math.min(...repsPrevias)}).`
    };
  }
  return {
    peso: pesoPrev, repsPrevias, tipo: 'palanca', palanca,
    texto: conPeso ? `Llegaste al tope con el peso máximo. Siguiente palanca: ${palanca}.` : `Llegaste al tope. Siguiente palanca: ${palanca}.`
  };
}

/** Puntaje de la mejor serie para comparar sesiones. */
function puntaje(series: SerieReg[]): number {
  return Math.max(0, ...series.map(s => (s.peso ? s.peso * (1 + (s.reps ?? 0) / 30) : (s.reps ?? s.seg ?? 0))));
}

/** ¿Bajaron los números respecto a la última vez? (más ejercicios bajaron que subieron) */
export async function sesionBajo(sesionId: string, series: SerieReg[]): Promise<boolean> {
  const porEj = new Map<string, SerieReg[]>();
  for (const s of series) porEj.set(s.ejercicioId, [...(porEj.get(s.ejercicioId) ?? []), s]);
  let bajan = 0, suben = 0;
  for (const [ej, ss] of porEj) {
    const prev = await ultimasSeries(ej, sesionId);
    if (!prev.length) continue;
    const a = puntaje(prev), h = puntaje(ss);
    if (h < a * 0.97) bajan++;
    else if (h > a * 1.01) suben++;
  }
  return bajan > suben && bajan > 0;
}

export interface AvisoDescarga { nivel: 'sugerida' | 'toca'; texto: string }

/** Revisa si conviene una descarga según semanas transcurridas o sesiones que bajan. */
export function avisoDescarga(semana: number, descargasHechas: number[], sesiones: Sesion[], rutina: Rutina): AvisoDescarga | undefined {
  if (semana < 1 || descargasHechas.includes(semana)) return undefined;
  const ult = Math.max(0, ...descargasHechas.filter(s => s < semana));
  const semanasSeguidas = semana - ult; // semanas desde la última descarga (incluye la actual)
  const ordenadas = [...sesiones].sort((a, b) => b.inicio - a.inicio).slice(0, rutina.descarga.sesionesBajando);
  if (ordenadas.length === rutina.descarga.sesionesBajando && ordenadas.every(s => s.bajo && !s.descarga)) {
    return { nivel: 'toca', texto: `Tus números bajaron ${rutina.descarga.sesionesBajando} sesiones seguidas. Toca descarga: mitad de series y RIR ${rutina.descarga.rir}.` };
  }
  if (semanasSeguidas > rutina.descarga.semanasMax) {
    return { nivel: 'toca', texto: `Llevas ${semanasSeguidas - 1} semanas sin descargar. Toca descarga esta semana.` };
  }
  if (semanasSeguidas > rutina.descarga.semanasMin) {
    return { nivel: 'sugerida', texto: `Llevas ${semanasSeguidas - 1} semanas de entrenamiento. Puedes hacer la descarga entre la semana ${rutina.descarga.semanasMin} y la ${rutina.descarga.semanasMax}.` };
  }
  return undefined;
}
