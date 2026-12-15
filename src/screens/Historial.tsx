import { useEffect, useState } from 'preact/hooks';
import { db } from '../lib/db';
import { rutina } from '../lib/store';
import type { SerieReg, Sesion } from '../lib/tipos';
import { fechaLarga, mmss, NOMBRE_DIA } from '../lib/fechas';
import { confirmar, toast } from '../components/comunes';

export function Historial() {
  const [sesiones, setSesiones] = useState<Sesion[]>([]);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [series, setSeries] = useState<SerieReg[]>([]);

  const cargar = () => db.sesiones.toArray().then(ss => setSesiones(ss.sort((a, b) => b.inicio - a.inicio)));
  useEffect(() => { void cargar(); }, []);
  useEffect(() => {
    if (abierta) db.series.where('sesionId').equals(abierta).toArray().then(setSeries);
  }, [abierta]);

  const borrar = async (id: string) => {
    if (!(await confirmar('¿Borrar esta sesión del historial? No se puede deshacer.', 'Sí, borrar'))) return;
    await db.transaction('rw', db.sesiones, db.series, async () => {
      await db.sesiones.delete(id);
      await db.series.where('sesionId').equals(id).delete();
    });
    setAbierta(null);
    toast('Sesión borrada.');
    void cargar();
  };

  const r = rutina.value;
  return (
    <div class="contenido">
      <h1>Historial</h1>
      {sesiones.length === 0 && <div class="tarjeta suave">Todavía no hay sesiones guardadas.</div>}
      {sesiones.map(s => {
        const abiertaEsta = abierta === s.id;
        const porEj = new Map<string, SerieReg[]>();
        if (abiertaEsta) for (const x of series) porEj.set(x.ejercicioId, [...(porEj.get(x.ejercicioId) ?? []), x]);
        return (
          <div key={s.id} class="tarjeta">
            <button class="fila entre" style="background:none;border:none;padding:0;text-align:left;width:100%" onClick={() => setAbierta(abiertaEsta ? null : s.id)}>
              <div>
                <div style="font-weight:700;text-transform:capitalize">{fechaLarga(s.fecha)}</div>
                <div class="chico suave">Sem. {s.semana} · {NOMBRE_DIA[Number(s.dia)]}: {r.dias[s.dia]?.nombre} · {mmss((s.fin - s.inicio) / 1000)}</div>
              </div>
              <div class="col" style="gap:4px;align-items:flex-end">
                {s.descarga && <span class="etiqueta amarilla">Descarga</span>}
                {s.bajo && <span class="etiqueta roja">Bajó</span>}
              </div>
            </button>
            {abiertaEsta && (
              <>
                <table class="tabla">
                  <tbody>
                    {[...porEj.entries()].map(([ej, ss]) => (
                      <tr key={ej}>
                        <td style="width:45%">{r.ejercicios[ej]?.nombre ?? ej}</td>
                        <td>{ss.sort((a, b) => a.serie - b.serie).map(x => `${x.peso ? x.peso + '×' : ''}${x.seg !== undefined ? x.seg + 's' : x.reps ?? 0}${(x.dolor ?? 0) > 2 ? ` (d${x.dolor})` : ''}`).join(', ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {s.sogaRondas !== undefined && <div class="chico suave">Soga: {s.sogaRondas} rondas</div>}
                <button class="btn chico peligro" onClick={() => borrar(s.id)}>Borrar sesión</button>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
