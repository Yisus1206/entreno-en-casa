/** Fechas en hora local, formato AAAA-MM-DD. */
export function hoyISO(d = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${dd}`;
}

export function parseISO(s: string): Date {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d);
}

export function diasEntre(desde: string, hasta: string): number {
  return Math.round((parseISO(hasta).getTime() - parseISO(desde).getTime()) / 86400000);
}

/** Semana del programa (1, 2, 3...). 0 si todavía no empieza. */
export function semanaPrograma(fechaInicio: string | undefined, fecha = hoyISO()): number {
  if (!fechaInicio) return 0;
  const d = diasEntre(fechaInicio, fecha);
  if (d < 0) return 0;
  return Math.floor(d / 7) + 1;
}

/** 1 = lunes ... 7 = domingo */
export function diaSemana(fecha = hoyISO()): number {
  const g = parseISO(fecha).getDay();
  return g === 0 ? 7 : g;
}

export const NOMBRE_DIA = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const LETRA_DIA = ['', 'L', 'M', 'X', 'J', 'V', 'S', 'D'];

export function fechaLarga(iso: string): string {
  const d = parseISO(iso);
  return d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
}

export function mmss(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const base = `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return h ? `${h}:${base}` : base;
}
