import { useEffect, useMemo, useState } from 'preact/hooks';
import { hoy } from '../lib/store';
import { diaSemana, fechaLarga, hoyISO, LETRA_DIA, parseISO } from '../lib/fechas';
import { borrarComida, itemsDe, metas, momentos, todasLasComidas, totales, versionComidas, type ComidaReg } from '../lib/comidas';
import { confirmar, toast } from '../components/comunes';
import { EditorComida } from './EditorComida';

function moverDia(iso: string, n: number) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return hoyISO(d);
}

function Barra({ valor, min, max }: { valor: number; min: number; max: number }) {
  const pct = Math.min(100, (valor / max) * 100);
  const color = valor > max ? 'var(--rojo)' : valor >= min ? 'var(--acento)' : 'var(--azul)';
  return <div class="progreso" style="height:10px"><div style={`width:${pct}%;background:${color}`} /></div>;
}

type Edicion = { registro?: ComidaReg; momento: string };

export function Comidas() {
  const [fecha, setFecha] = useState(hoy.value);
  const [todas, setTodas] = useState<ComidaReg[] | null>(null);
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const v = versionComidas.value;

  useEffect(() => {
    let vivo = true;
    todasLasComidas().then(r => { if (vivo) setTodas(r); });
    return () => { vivo = false; };
  }, [v]);
  useEffect(() => { window.scrollTo(0, 0); }, [edicion]);

  const conRegistro = useMemo(() => new Set((todas ?? []).map(r => r.fecha)), [todas]);
  if (!todas) return <div class="contenido suave">Cargando…</div>;

  if (edicion) {
    return (
      <EditorComida {...edicion} fecha={fecha} historial={todas}
        cerrar={f => { setEdicion(null); if (f) setFecha(f); }} />
    );
  }

  const regs = todas.filter(r => r.fecha === fecha);
  const t = totales(regs);
  const esHoy = fecha === hoy.value;
  // Semana que termina hoy, o la que termina en el día elegido si es más antiguo.
  const fin = fecha > moverDia(hoy.value, -7) ? hoy.value : fecha;
  const dias = [6, 5, 4, 3, 2, 1, 0].map(n => moverDia(fin, -n));

  return (
    <div class="contenido">
      <div class="fila entre">
        <button class="btn chico" aria-label="Día anterior" onClick={() => setFecha(moverDia(fecha, -1))}>‹</button>
        <div style="text-align:center">
          <h1 style="margin:0">Comidas</h1>
          <div class="chico suave">{esHoy ? 'Hoy · ' : ''}{fechaLarga(fecha)}</div>
        </div>
        <button class="btn chico" aria-label="Día siguiente" disabled={fecha >= hoy.value} onClick={() => setFecha(moverDia(fecha, 1))}>›</button>
      </div>

      <div class="dias">
        {dias.map(d => (
          <button key={d} class={`chip ${d === fecha ? 'activo' : ''} ${d === hoy.value ? 'hoy' : ''}`} aria-label={fechaLarga(d)} onClick={() => setFecha(d)}>
            <small>{LETRA_DIA[diaSemana(d)]}</small>{parseISO(d).getDate()}
            <span class={`punto ${conRegistro.has(d) ? 'si' : ''}`} />
          </button>
        ))}
      </div>
      <label class="fila">
        <span class="chico suave" style="white-space:nowrap">Ir a otra fecha</span>
        <input type="date" value={fecha} max={hoy.value}
          onChange={e => { const f = (e.target as HTMLInputElement).value; if (f && f <= hoy.value) setFecha(f); }} />
      </label>

      {momentos.map(m => {
        const suyas = regs.filter(r => (r.plantillaId ?? '') === m.id);
        return (
          <div class="tarjeta" key={m.id}>
            <h2>{m.nombre}</h2>
            {suyas.map(r => <Registro key={r.id} r={r} editar={() => setEdicion({ registro: r, momento: m.id })} />)}
            {(suyas.length === 0 || m.id === '') && (
              <button class="btn" onClick={() => setEdicion({ momento: m.id })}>+ Agregar {m.id ? m.nombre.toLowerCase() : 'otra comida'}</button>
            )}
          </div>
        );
      })}

      <div class="tarjeta">
        <div class="fila entre"><b>Calorías</b><span><b>{Math.round(t.kcal)}</b> <span class="suave">/ {metas.kcal[0]}–{metas.kcal[1]} kcal</span></span></div>
        <Barra valor={t.kcal} min={metas.kcal[0]} max={metas.kcal[1]} />
        <div class="fila entre" style="margin-top:8px"><b>Proteína</b><span><b>{Math.round(t.proteina)} g</b> <span class="suave">/ {metas.proteina} g</span></span></div>
        <Barra valor={t.proteina} min={metas.proteinaRango[0]} max={metas.proteinaRango[1]} />
        <div class="chico suave">
          {t.proteina >= metas.proteinaRango[0]
            ? '✓ Proteína cubierta.'
            : `Faltan ${Math.ceil(metas.proteinaRango[0] - t.proteina)} g de proteína para el mínimo (${metas.proteinaRango[0]} g).`}
          {t.kcal > metas.kcal[1] && ' Te pasaste de calorías.'}
        </div>
      </div>
    </div>
  );
}

function Registro({ r, editar }: { r: ComidaReg; editar: () => void }) {
  return (
    <div class="col" style="gap:8px">
      <ul class="lista" style="gap:4px">
        {itemsDe(r).map((a, i) => (
          <li key={i} style="justify-content:space-between">
            <span>{a.nombre}{a.cantidad && <span class="suave"> - {a.cantidad}</span>}</span>
            <span class="chico suave" style="white-space:nowrap">{a.kcal || a.proteina || a.manual ? `${Math.round(a.kcal)} kcal` : 'sin datos'}</span>
          </li>
        ))}
      </ul>
      {r.nota && <div class="chico suave">{r.nota}</div>}
      <b>{r.aproximado ? '≈ ' : ''}{Math.round(r.kcal)} kcal · {Math.round(r.proteina)} g proteína</b>
      <div class="fila">
        <button class="btn chico crece" onClick={editar}>✏ Editar</button>
        <button class="btn chico peligro" onClick={async () => {
          if (r.id == null || !(await confirmar(`¿Borrar "${r.nombre}"?`, 'Sí, borrar'))) return;
          await borrarComida(r.id);
          toast('Comida borrada.');
        }}>Borrar</button>
      </div>
    </div>
  );
}
