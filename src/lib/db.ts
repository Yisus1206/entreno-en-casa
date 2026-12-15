import Dexie, { type Table } from 'dexie';
import type { Sesion, SerieReg } from './tipos';

export interface KV { k: string; v: unknown }

class BaseDatos extends Dexie {
  sesiones!: Table<Sesion, string>;
  series!: Table<SerieReg, number>;
  kv!: Table<KV, string>;
  comidas!: Table<Record<string, unknown>, number>;
  mediciones!: Table<Record<string, unknown>, number>;

  constructor() {
    super('entreno-casa');
    this.version(1).stores({
      sesiones: 'id, fecha, semana',
      series: '++id, sesionId, ejercicioId, fecha',
      kv: 'k',
      comidas: '++id, fecha',
      mediciones: '++id, fecha'
    });
  }
}

export const db = new BaseDatos();

/** Pide al navegador que no borre los datos si falta espacio. */
export async function pedirAlmacenamientoPersistente() {
  try { await navigator.storage?.persist?.(); } catch { /* sin soporte */ }
}
