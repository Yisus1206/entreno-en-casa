import { db } from './db';
import { cargarStore } from './store';
import { hoyISO } from './fechas';

const CLAVE_ACTIVA = 'sesionActiva';
/** Claves que nunca salen del teléfono al exportar. */
const PRIVADAS = ['apiKey'];

export async function exportarTodo(): Promise<Blob> {
  const kv = (await db.kv.toArray()).filter(f => !PRIVADAS.includes(f.k));
  const datos = {
    app: 'entreno-casa',
    formato: 1,
    exportado: new Date().toISOString(),
    kv,
    sesiones: await db.sesiones.toArray(),
    series: await db.series.toArray(),
    comidas: await db.comidas.toArray(),
    mediciones: await db.mediciones.toArray(),
    sesionActiva: localStorage.getItem(CLAVE_ACTIVA)
  };
  return new Blob([JSON.stringify(datos, null, 1)], { type: 'application/json' });
}

export async function descargarRespaldo() {
  const blob = await exportarTodo();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `entreno-respaldo-${hoyISO()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Reemplaza todos los datos por los del archivo. Conserva la API key del teléfono. */
export async function importarTodo(texto: string) {
  const d = JSON.parse(texto);
  if (d?.app !== 'entreno-casa') throw new Error('El archivo no es un respaldo de esta app.');
  await db.transaction('rw', [db.kv, db.sesiones, db.series, db.comidas, db.mediciones], async () => {
    const privadas = (await db.kv.toArray()).filter(f => PRIVADAS.includes(f.k));
    await Promise.all([db.kv.clear(), db.sesiones.clear(), db.series.clear(), db.comidas.clear(), db.mediciones.clear()]);
    await db.kv.bulkPut([...(d.kv ?? []).filter((f: { k: string }) => !PRIVADAS.includes(f.k)), ...privadas]);
    await db.sesiones.bulkPut(d.sesiones ?? []);
    await db.series.bulkPut(d.series ?? []);
    await db.comidas.bulkPut(d.comidas ?? []);
    await db.mediciones.bulkPut(d.mediciones ?? []);
  });
  if (d.sesionActiva) localStorage.setItem(CLAVE_ACTIVA, d.sesionActiva);
  else localStorage.removeItem(CLAVE_ACTIVA);
  await cargarStore();
}
