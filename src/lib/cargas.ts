import type { Carga } from './tipos';

export interface Equipo { barraKg: number; mangoKg: number; discoKg: number; discos: number }

export const CON_PESO: Carga[] = ['par', 'una', 'barra', 'pierna'];

export function usaPeso(c: Carga): boolean {
  return CON_PESO.includes(c);
}

/** Pesos posibles con el equipo. En "par" el peso es por mancuerna. */
export function opcionesPeso(c: Carga, e: Equipo): number[] {
  const r: number[] = [];
  if (c === 'par') {
    for (let k = 0; k <= Math.floor(e.discos / 2); k++) r.push(e.mangoKg + k * e.discoKg);
  } else if (c === 'una') {
    for (let k = 0; k <= e.discos; k++) r.push(e.mangoKg + k * e.discoKg);
  } else if (c === 'barra') {
    // La barra se carga igual en ambos lados.
    for (let k = 0; k <= e.discos; k += 2) r.push(e.barraKg + k * e.discoKg);
  } else if (c === 'pierna') {
    for (let k = 0; k <= e.discos; k++) r.push(k * e.discoKg);
  }
  return [...new Set(r.filter(p => p > 0))].sort((a, b) => a - b);
}

export function siguientePeso(c: Carga, e: Equipo, actual: number): number | undefined {
  return opcionesPeso(c, e).find(p => p > actual + 0.01);
}

/** Mayor peso disponible que no supere kg (o el menor si ninguno). */
export function redondearAbajo(c: Carga, e: Equipo, kg: number): number {
  const ops = opcionesPeso(c, e);
  let r = ops[0] ?? 0;
  for (const p of ops) if (p <= kg + 0.01) r = p;
  return r;
}

export function textoDiscos(c: Carga, e: Equipo, peso: number): string {
  const d = e.discoKg;
  if (c === 'par') {
    const n = Math.max(0, Math.round((peso - e.mangoKg) / d));
    return `Cada mancuerna: ${n} disco${n === 1 ? '' : 's'} de ${d} kg (${peso} kg por mancuerna)`;
  }
  if (c === 'una') {
    const n = Math.max(0, Math.round((peso - e.mangoKg) / d));
    return `Una mancuerna con ${n} disco${n === 1 ? '' : 's'} de ${d} kg (${peso} kg)`;
  }
  if (c === 'barra') {
    const n = Math.max(0, Math.round((peso - e.barraKg) / d / 2));
    return n === 0 ? `Barra sola (${peso} kg)` : `Barra + ${n} disco${n === 1 ? '' : 's'} por lado (${peso} kg)`;
  }
  if (c === 'pierna') {
    const n = Math.max(0, Math.round(peso / d));
    return `Estación de pierna: ${n} disco${n === 1 ? '' : 's'} (${peso} kg)`;
  }
  return '';
}

export function unidadPeso(c: Carga): string {
  return c === 'par' ? 'kg c/u' : 'kg';
}
