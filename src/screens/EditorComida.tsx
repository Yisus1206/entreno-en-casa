import { useMemo, useRef, useState } from 'preact/hooks';
import { hoy } from '../lib/store';
import { fechaLarga } from '../lib/fechas';
import { OPCIONES_UNIDAD, ordenarCantidad, partirCantidad, separar, unirCantidad } from '../lib/estimar';
import {
  alimentosFrecuentes, autocompletar, cantidadInicial, estimar, guardarComida, horaAhora, itemsDe, momentos, parecidas,
  recetas, resumen, totales, type AlimentoReg, type ComidaReg, type Receta
} from '../lib/comidas';
import { confirmar, toast } from '../components/comunes';

interface Renglon extends AlimentoReg {
  clave: number;
  /** De dónde salió el cálculo. null = no se reconoció. */
  fuente: string | null;
  gramos?: number;
  /** La cantidad la puso la app: se ajusta al cambiar el alimento. */
  auto?: boolean;
  /** Calorías escritas por el usuario en este momento: no recalcular. */
  fijo?: boolean;
  /** Muestra los campos de calorías y proteína. */
  abierto?: boolean;
}

let contador = 0;
const vacio = (): Renglon => ({ clave: ++contador, nombre: '', cantidad: '1 unidad', auto: true, kcal: 0, proteina: 0, fuente: null });
const desde = (a: AlimentoReg): Renglon => ({
  ...a, cantidad: ordenarCantidad(a.cantidad), clave: ++contador, fuente: a.kcal || a.proteina || a.manual ? '' : null
});
const dec = (n: number) => n.toLocaleString('es', { maximumFractionDigits: 1 });
const valor = (e: Event) => (e.target as HTMLInputElement | HTMLSelectElement).value;
const numero = (e: Event) => Math.max(0, parseFloat(valor(e)) || 0);

export function EditorComida({ registro, momento: momentoInicial, fecha: fechaInicial, historial, cerrar }: {
  registro?: ComidaReg; momento: string; fecha: string; historial: ComidaReg[]; cerrar: (fecha?: string) => void;
}) {
  const [momento, setMomento] = useState(momentoInicial);
  const [fecha, setFecha] = useState(fechaInicial);
  const [filas, setFilas] = useState<Renglon[]>(() => (registro ? itemsDe(registro).map(desde) : [vacio()]));
  const [activa, setActiva] = useState<number | null>(null);
  const [cambiado, setCambiado] = useState(false);
  const guardando = useRef(false);
  const caja = useRef<HTMLDivElement>(null);

  const misRecetas = useMemo(() => recetas(historial, momento), [historial, momento]);
  const frecuentes = useMemo(() => alimentosFrecuentes(historial), [historial]);

  const llenas = filas.filter(f => f.nombre.trim());
  const suma = totales(llenas);
  const similares = registro ? [] : parecidas(llenas, misRecetas);

  const poner = (fs: Renglon[]) => { setFilas(fs.length ? fs : [vacio()]); setCambiado(true); };
  const calculada = (f: Renglon): Renglon => {
    if (f.fijo) return f;
    const e = estimar(f.nombre, f.cantidad, historial);
    return { ...f, kcal: e?.kcal ?? 0, proteina: e?.proteina ?? 0, gramos: e?.gramos, manual: e?.manual, fuente: e?.fuente ?? null };
  };
  const cambiar = (clave: number, c: Partial<Renglon>) => poner(filas.map(f => (f.clave === clave ? calculada({ ...f, ...c }) : f)));
  const cambiarNombre = (f: Renglon, nombre: string) =>
    cambiar(f.clave, { nombre, ...(f.auto ? { cantidad: cantidadInicial(nombre, frecuentes) } : {}) });
  const corregir = (clave: number, c: Partial<Renglon>) =>
    poner(filas.map(f => (f.clave === clave ? { ...f, ...c, fijo: true, manual: true, fuente: 'tus datos' } : f)));
  const alternar = (clave: number) => setFilas(filas.map(f => (f.clave === clave ? { ...f, abierto: !f.abierto } : f)));

  const enfocar = (id: string) => setTimeout(() => {
    const e = caja.current?.querySelector<HTMLInputElement>(`#${id}`);
    e?.focus();
    e?.select();
  }, 30);
  const otroAlimento = () => {
    const libre = filas.find(f => !f.nombre.trim());
    if (libre) return enfocar(`nombre-${libre.clave}`);
    const n = vacio();
    poner([...filas, n]);
    enfocar(`nombre-${n.clave}`);
  };

  /** "avena - 1 bowl" escrito todo junto se reparte en alimento y cantidad. */
  const separarFila = (f: Renglon) => {
    const s = f.auto && separar(f.nombre);
    if (s) cambiar(f.clave, { nombre: s.nombre, cantidad: ordenarCantidad(s.cantidad), auto: false });
  };

  const usar = async (r: Receta) => {
    if (llenas.length && !(await confirmar('¿Cambiar lo que escribiste por esta receta?', 'Sí, cambiar', false))) return;
    poner(r.alimentos.map(desde));
    setActiva(null);
    window.scrollTo(0, 0);
  };

  const guardarla = async () => {
    if (!llenas.length || guardando.current) return;
    guardando.current = true;
    const alimentos: AlimentoReg[] = llenas.map(f => ({
      nombre: f.nombre.trim(), cantidad: ordenarCantidad(f.cantidad), kcal: f.kcal, proteina: f.proteina, ...(f.manual ? { manual: true } : {})
    }));
    try {
      await guardarComida({
        ...(registro?.id != null ? { id: registro.id } : {}),
        ...(registro?.nota ? { nota: registro.nota } : {}),
        ...(momento ? { plantillaId: momento } : {}),
        fecha, tipo: 'manual', aproximado: true,
        hora: registro ? registro.hora : fecha === hoy.value ? horaAhora() : '',
        nombre: resumen(alimentos), kcal: Math.round(suma.kcal), proteina: Math.round(suma.proteina * 10) / 10, alimentos
      });
      toast(registro ? 'Cambios guardados.' : 'Comida registrada.');
      cerrar(fecha);
    } catch {
      guardando.current = false;
      toast('No se pudo guardar. Intenta otra vez.');
    }
  };

  const cancelar = async () => {
    if (cambiado && llenas.length && !(await confirmar('¿Salir sin guardar?', 'Sí, salir'))) return;
    cerrar();
  };

  return (
    <div class="contenido" ref={caja}>
      <div class="fila entre">
        <div>
          <h1>{momentos.find(m => m.id === momento)?.nombre}</h1>
          <div class="suave">{fechaLarga(fecha)}</div>
        </div>
        <button class="btn chico" onClick={cancelar}>Cancelar</button>
      </div>

      <div class="tarjeta" style="gap:14px">
        {filas.map(f => {
          const sugerencias = activa === f.clave ? autocompletar(f.nombre, frecuentes).filter(s => s.nombre !== f.nombre) : [];
          const { n, unidad } = partirCantidad(f.cantidad);
          return (
            <div key={f.clave} class="renglon">
              <div class="fila" style="gap:6px">
                <input id={`nombre-${f.clave}`} class="crece" type="text" aria-label="Alimento" placeholder="¿Qué comiste? Ej: avena cocida" autocomplete="off" enterKeyHint="next" style="min-width:0"
                  value={f.nombre} onFocus={() => setActiva(f.clave)} onBlur={() => separarFila(f)}
                  onInput={e => cambiarNombre(f, valor(e))}
                  onKeyDown={e => { if (e.key === 'Enter') enfocar(`cantidad-${f.clave}`); }} />
                <button class="quitar" aria-label={`Quitar ${f.nombre || 'alimento'}`} onClick={() => poner(filas.filter(x => x.clave !== f.clave))}>✕</button>
              </div>
              {sugerencias.length > 0 && (
                <div class="fila deslizar" style="gap:6px">
                  {sugerencias.map(s => (
                    <button key={s.nombre} class="chip" onMouseDown={e => e.preventDefault()}
                      onClick={() => {
                        cambiar(f.clave, { nombre: s.nombre, fijo: false, ...(f.auto ? { cantidad: ordenarCantidad(s.cantidad) } : {}) });
                        enfocar(`cantidad-${f.clave}`);
                      }}>
                      {s.nombre}
                    </button>
                  ))}
                </div>
              )}
              {f.nombre.trim() && (
                <>
                  <div class="fila" style="gap:6px">
                    <input id={`cantidad-${f.clave}`} type="text" inputMode="decimal" aria-label="Cantidad" autocomplete="off" enterKeyHint="next" style="width:76px;text-align:center"
                      value={n} onFocus={() => setActiva(null)}
                      onInput={e => cambiar(f.clave, { cantidad: unirCantidad(valor(e).replace(/[^\d.,/ ]/g, ''), unidad), auto: false })}
                      onKeyDown={e => { if (e.key === 'Enter') otroAlimento(); }} />
                    <select class="crece" aria-label="Unidad" style="min-width:0" value={unidad}
                      onChange={e => cambiar(f.clave, { cantidad: unirCantidad(n || '1', valor(e)), auto: false })}>
                      {!OPCIONES_UNIDAD.some(([id]) => id === unidad) && <option value={unidad}>{unidad}</option>}
                      {OPCIONES_UNIDAD.map(([id, , , texto]) => <option key={id} value={id}>{texto}</option>)}
                    </select>
                  </div>
                  <button class="estimado" onClick={() => alternar(f.clave)}>
                    {f.fuente === null
                      ? <span>Se guarda sin calorías</span>
                      : <span>{f.manual ? '' : '≈ '}{f.gramos ? `${f.gramos} g · ` : ''}{Math.round(f.kcal)} kcal · {dec(f.proteina)} g proteína</span>}
                    <span>{f.abierto ? 'cerrar' : f.fuente === null ? 'ponerlas' : 'corregir'}</span>
                  </button>
                </>
              )}
              {f.abierto && (
                <div class="fila">
                  <label class="crece chico suave">kcal
                    <input type="number" inputMode="decimal" min="0" value={f.kcal || ''} onInput={e => corregir(f.clave, { kcal: numero(e) })} /></label>
                  <label class="crece chico suave">proteína (g)
                    <input type="number" inputMode="decimal" min="0" value={f.proteina || ''} onInput={e => corregir(f.clave, { proteina: numero(e) })} /></label>
                </div>
              )}
            </div>
          );
        })}
        <button class="btn" onClick={otroAlimento}>+ Otro alimento</button>
      </div>

      {similares.slice(0, 1).map(({ receta, faltan }) => (
        <div class="tarjeta verde" key={receta.nombre} style="gap:8px">
          <div><b>Se parece a tu receta</b>
            <div class="chico">Falta: {faltan.map(a => `${a.nombre} - ${a.cantidad}`).join(', ')}</div></div>
          <button class="btn chico" onClick={() => poner([...llenas, ...faltan.map(desde)])}>+ Agregar lo que falta</button>
        </div>
      ))}

      <button class="btn primario grande" disabled={!llenas.length} onClick={guardarla}>{registro ? 'Guardar cambios' : 'Guardar'}</button>
      {llenas.length > 0 && <div class="suave" style="text-align:center">Total ≈ {Math.round(suma.kcal)} kcal · {Math.round(suma.proteina)} g proteína</div>}

      <div class="col" style="gap:6px">
        <span class="campo-tit">Agregar rápido</span>
        <div class="fila envolver" style="gap:6px">
          {frecuentes.filter(a => !llenas.some(f => f.nombre === a.nombre)).slice(0, 12).map(a => (
            <button key={a.nombre} class="chip" onClick={() => poner([...llenas, calculada({ ...vacio(), nombre: a.nombre, cantidad: ordenarCantidad(a.cantidad) })])}>+ {a.nombre}</button>
          ))}
        </div>
      </div>

      {!registro && misRecetas.length > 0 && (
        <>
          <h2>Tus recetas</h2>
          <div class="chico suave" style="margin-top:-8px">Comidas que repetiste 2 días o más. Toca una y cambia lo que quieras antes de guardar.</div>
          {misRecetas.map(r => (
            <button key={r.nombre} class="tarjeta comida" style="gap:6px" onClick={() => usar(r)}>
              {r.alimentos.map((a, i) => <div key={i}>{a.nombre} <span class="suave">- {a.cantidad}</span></div>)}
              <div class="chico suave">{r.dias} días · ≈ {Math.round(totales(r.alimentos).kcal)} kcal</div>
            </button>
          ))}
        </>
      )}

      <details>
        <summary class="suave" style="text-decoration:underline">Cambiar el día o la comida</summary>
        <div class="col" style="margin-top:10px">
          <input type="date" aria-label="Fecha" value={fecha} max={hoy.value} onChange={e => {
            const f = valor(e);
            if (f && f <= hoy.value) { setFecha(f); setCambiado(true); }
          }} />
          <select aria-label="Comida" value={momento} onChange={e => { setMomento(valor(e)); setCambiado(true); }}>
            {momentos.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
          </select>
        </div>
      </details>
    </div>
  );
}
