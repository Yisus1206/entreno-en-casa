export type Carga = 'par' | 'una' | 'barra' | 'pierna' | 'corporal' | 'banda';
export type Articulacion = 'hombro' | 'rodilla' | 'cadera' | 'core' | 'pantorrilla';

export interface Ejercicio {
  nombre: string;
  articulacion: Articulacion;
  carga: Carga;
  pesoInicial?: number;
  nuncaFallo?: boolean;
  alternativa?: string;
  esAlternativa?: boolean;
  unidad?: 'reps' | 'seg';
  indicaciones: string[];
}

export interface Bloque {
  tipo?: 'series' | 'intervalos';
  ejercicio: string;
  grupo?: string;
  opciones?: string[];
  series?: number;
  reps?: [number, number];
  tiempo?: [number, number];
  porLado?: string;
  descanso?: number;
  rir?: string;
  nota?: string;
  opcional?: boolean;
  desdeSemana?: number;
  antes?: Partial<Bloque>;
  /** Qué hacer si el bloque es opcional y hoy no se hace. */
  siOmite?: Partial<Bloque>;
  variantes?: { desdeSemana: number; ejercicio: string }[];
  rondas?: [number, number];
  trabajo?: number;
  pausa?: number;
}

export interface Dia {
  nombre: string;
  nota?: string;
  movilidad: boolean;
  rirDia?: string;
  bloques: Bloque[];
}

export interface ItemGuiado {
  anim?: string;
  nombre: string;
  dosis: string;
  segundos?: number;
  porLado?: boolean;
  series?: number;
  variantes?: { desdeSemana: number; nombre: string }[];
}

export interface Rutina {
  version: number;
  equipo: { barraKg: number; mangoKg: number; discoKg: number; discos: number; nota?: string };
  semanas: Record<string, { series: number; rir: string; nota: string }>;
  descarga: { semanasMin: number; semanasMax: number; sesionesBajando: number; factorSeries: number; rir: string; nota: string };
  reglaDolor: { verdeMax: number; amarillo: number; textoVerde: string; textoAmarillo: string; textoRojo: string };
  progresion: { repsMaxExtendidas: number; palancas: string[] };
  bandas: Record<Articulacion, { anim?: string; nombre: string; dosis: string }[]>;
  calentamiento: ItemGuiado[];
  movilidadCadera: ItemGuiado[];
  ejercicios: Record<string, Ejercicio>;
  dias: Record<string, Dia>;
}

/** Bloque ya adaptado a la semana, la descarga y los cambios del día. */
export interface BloqueResuelto {
  key: string;
  idx: number;
  tipo: 'series' | 'intervalos';
  ejercicioId: string;
  ejercicio: Ejercicio;
  series: number;
  reps?: [number, number];
  tiempo?: [number, number];
  porLado?: string;
  descanso: number;
  rir?: string;
  notas: string[];
  grupo?: string;
  opciones?: string[];
  opcional?: boolean;
  rondas?: [number, number];
  trabajo?: number;
  pausa?: number;
  bloqueado?: string;
  alternativaDe?: string;
  puedeOmitir?: boolean;
  omitido?: boolean;
}

export interface SerieReg {
  id?: number;
  sesionId: string;
  fecha: string;
  semana: number;
  dia: string;
  bloqueKey: string;
  ejercicioId: string;
  serie: number;
  peso?: number;
  reps?: number;
  seg?: number;
  rir?: number;
  dolor?: number;
}

export interface Sesion {
  id: string;
  fecha: string;
  dia: string;
  semana: number;
  descarga: boolean;
  inicio: number;
  fin: number;
  bajo: boolean;
  notas?: string;
  sogaRondas?: number;
}

export interface Ajustes {
  fechaInicio?: string;
  mangoKg?: number;
  barraKg?: number;
  discos?: number;
  discoKg?: number;
  descansoExtra?: number;
}
