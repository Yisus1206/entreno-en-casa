import { useEffect, useState } from 'preact/hooks';
import { db } from '../lib/db';
import { ajustes, hoy, rutina } from '../lib/store';
import { fechaLarga } from '../lib/fechas';
import {
  avisoCuatroSemanas, borrarMedicion, guardarMedicion, progresoEjercicios, resumenSemanal, todasMediciones, versionMediciones,
  type Medicion, type PuntoEjercicio
} from '../lib/progreso';
import type { SerieReg } from '../lib/tipos';
import { GraficoLinea } from '../components/Grafico';
import { confirmar, Stepper, toast } from '../components/comunes';

const legible = (id: string) => id.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const etiquetaSemana =(s: number) => (s < 1 ? 'Antes' : `S${s}`);
const dec = (n: number, d = 1) => n.toLocaleString('es', { maximumFractionDigits: d });

export function Progreso() {
  const [ms, setMs] = useState<Medicion[]>([]);
  const [series, setSeries] = useState<SerieReg[]>([]);
  const [ejSel, setEjSel] = useState<string | null>(null);
  const v = versionMediciones.value;

  useEffect(() => { void todasMediciones().then(setMs); }, [v]);
  useEffect(() => { void db.series.toArray().then(setSeries); }, []);

  const r = rutina.value;
  const semanas = resumenSemanal(ms, ajustes.value.fechaInicio);
  const ejercicios = progresoEjercicios(series);
  const aviso = avisoCuatroSemanas(semanas, ejercicios, r);
  const conPeso = semanas.filter(s => s.peso != null);
  const conCintura = semanas.filter(s => s.cintura != null);
  const ultimaPeso = conPeso[conPeso.length - 1];
  const previaPeso = conPeso[conPeso.length - 2];

  const idsEj = [...ejercicios.keys()].sort((a, b) => (r.ejercicios[a]?.nombre ?? legible(a)).localeCompare(r.ejercicios[b]?.nombre ?? legible(b)));
  const ej = ejSel && ejercicios.has(ejSel) ? ejSel : idsEj[0];
  const puntosEj: PuntoEjercicio[] = ej ? ejercicios.get(ej)! : [];
  const porTiempo = ej ? r.ejercicios[ej]?.unidad === 'seg' : false;
  const tienePeso = puntosEj.some(p => p.peso != null);

  const colorAviso = { faltan: '', bien: 'verde', cintura: 'amarilla', fuerza: 'amarilla', estancado: 'roja' }[aviso.tipo];

  return (
    <div class="contenido">
      <h1>Progreso</h1>

      <RegistroHoy fecha={hoy.value} ms={ms} />

      <div class={`tarjeta ${colorAviso}`}>
        <b>{aviso.tipo === 'estancado' ? '⚠ ' : aviso.tipo === 'bien' ? '✓ ' : ''}{aviso.titulo}</b>
        <div class="chico">{aviso.texto}</div>
      </div>

      <div class="tarjeta">
        <h2>Peso (promedio semanal)</h2>
        {ultimaPeso && (
          <div class="chico suave">
            {etiquetaSemana(ultimaPeso.semana)}: <b style="color:var(--texto)">{dec(ultimaPeso.peso!)} kg</b> con {ultimaPeso.pesajes} pesaje(s)
            {previaPeso && ` · ${dec(ultimaPeso.peso! - previaPeso.peso!, 1).replace(/^(?!-)/, '+')} kg vs. la semana anterior`}
          </div>
        )}
        <GraficoLinea titulo="Peso promedio por semana" unidad="kg"
          puntos={conPeso.map(s => ({ etiqueta: etiquetaSemana(s.semana), valor: s.peso!, detalle: `${s.pesajes} pesaje(s)` }))} />
        <div class="chico suave">Pésate 3 o más veces por semana, en ayunas y después de ir al baño. El promedio es lo que cuenta.</div>
      </div>

      <div class="tarjeta">
        <h2>Cintura</h2>
        <GraficoLinea titulo="Cintura por semana" unidad="cm"
          puntos={conCintura.map(s => ({ etiqueta: etiquetaSemana(s.semana), valor: s.cintura! }))} />
        <div class="chico suave">Mídela una vez por semana, a la altura del ombligo, sin apretar la cinta.</div>
      </div>

      <div class="tarjeta">
        <h2>Ejercicios</h2>
        {idsEj.length === 0 ? (
          <div class="chico suave">Cuando guardes sesiones, aquí verás tu mejor serie de cada semana.</div>
        ) : (
          <>
            <div class="fila deslizar" style="gap:6px">
              {idsEj.map(id => (
                <button key={id} class={`chip ${id === ej ? 'activo' : ''}`} onClick={() => setEjSel(id)}>{r.ejercicios[id]?.nombre ?? legible(id)}</button>
              ))}
            </div>
            {tienePeso && (
              <>
                <span class="campo-tit">Peso más alto usado</span>
                <GraficoLinea titulo="Peso más alto por semana" unidad="kg"
                  puntos={puntosEj.filter(p => p.peso != null).map(p => ({ etiqueta: etiquetaSemana(p.semana), valor: p.peso! }))} />
              </>
            )}
            <span class="campo-tit">{porTiempo ? 'Mejor tiempo' : tienePeso ? 'Mejores repeticiones con ese peso' : 'Mejores repeticiones'}</span>
            <GraficoLinea titulo="Mejor serie por semana" unidad={porTiempo ? 's' : 'reps'} decimales={0}
              puntos={puntosEj.map(p => ({ etiqueta: etiquetaSemana(p.semana), valor: p.mejor, detalle: p.peso != null ? `con ${dec(p.peso)} kg` : undefined }))} />
          </>
        )}
      </div>
    </div>
  );
}

function RegistroHoy({ fecha, ms }: { fecha: string; ms: Medicion[] }) {
  const deHoy = ms.find(m => m.fecha === fecha);
  const ultimoPeso = [...ms].reverse().find(m => m.peso != null)?.peso;
  const ultimaCintura = [...ms].reverse().find(m => m.cintura != null)?.cintura;
  const [peso, setPeso] = useState<number | undefined>(undefined);
  const [cintura, setCintura] = useState<number | undefined>(undefined);
  const [verTodo, setVerTodo] = useState(false);

  const guardarla = async () => {
    await guardarMedicion(fecha, { peso, cintura });
    setPeso(undefined); setCintura(undefined);
    toast('Medidas guardadas.');
  };

  return (
    <div class="tarjeta">
      <h2>Hoy</h2>
      {deHoy && (
        <div class="chico suave">Ya registraste: {deHoy.peso != null ? `${dec(deHoy.peso)} kg` : ''}{deHoy.peso != null && deHoy.cintura != null ? ' · ' : ''}{deHoy.cintura != null ? `${dec(deHoy.cintura)} cm de cintura` : ''}. Si guardas de nuevo, se reemplaza.</div>
      )}
      <label class="campo-tit">Peso (kg)</label>
      <Stepper valor={peso ?? ultimoPeso} paso={0.1} unidad="kg" onCambio={n => setPeso(+n.toFixed(1))} />
      <label class="campo-tit">Cintura (cm) · una vez por semana</label>
      <Stepper valor={cintura ?? ultimaCintura} paso={0.5} unidad="cm" onCambio={n => setCintura(+n.toFixed(1))} />
      <button class="btn primario grande" disabled={peso == null && cintura == null} onClick={guardarla}>Guardar</button>
      <div class="chico suave">Mueve el valor que cambió y toca Guardar. El que no toques no se guarda.</div>

      {ms.length > 0 && (
        <details open={verTodo} onToggle={e => setVerTodo((e.target as HTMLDetailsElement).open)}>
          <summary class="chico suave">Ver registros ({ms.length})</summary>
          <table class="tabla">
            <tbody>
              {[...ms].reverse().map(m => (
                <tr key={m.id}>
                  <td>{fechaLarga(m.fecha)}</td>
                  <td>{m.peso != null ? `${dec(m.peso)} kg` : ''}</td>
                  <td>{m.cintura != null ? `${dec(m.cintura)} cm` : ''}</td>
                  <td><button class="btn chico" aria-label="Borrar registro" onClick={async () => {
                    if (m.id != null && await confirmar(`¿Borrar el registro del ${fechaLarga(m.fecha)}?`, 'Sí, borrar')) void borrarMedicion(m.id);
                  }}>✕</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}
