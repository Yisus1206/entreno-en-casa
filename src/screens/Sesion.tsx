import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { actualizar, descartarSesion, reiniciarSesion, sesion, terminarSesion, type SesionActiva } from '../lib/sesionActiva';
import { bloqueosDolor, equipo, guardar, palancas, rutina } from '../lib/store';
import {
  armarPantallas, armarSesion, articulacionesPrevias, nombreItem, OMITIR, primeraConPeso, rirMin, slotsDe, textoObjetivo,
  type Pantalla, type Slot
} from '../lib/programa';
import { opcionesPeso, redondearAbajo, textoDiscos, unidadPeso, usaPeso } from '../lib/cargas';
import { sugerir, ultimasSeries, type Sugerencia } from '../lib/progresion';
import { avisoFin, avisoInicio, mantenerPantalla, pitido } from '../lib/aviso';
import { hoyISO, mmss, NOMBRE_DIA } from '../lib/fechas';
import type { BloqueResuelto, ItemGuiado } from '../lib/tipos';
import { Check, confirmar, CronometroTiempo, CuentaRegresiva, Stepper, toast, useAhora } from '../components/comunes';
import { Figura } from '../components/Figura';

export function Sesion({ salir }: { salir: () => void }) {
  const s = sesion.value;
  const r = rutina.value;
  const ahora = useAhora(500);
  const arriba = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState(false);

  useEffect(() => { mantenerPantalla(true); window.scrollTo({ top: 0 }); }, []);

  const bloques = useMemo(() => s ? armarSesion(r, s.dia, {
    semana: s.semana, descarga: s.descarga, bloqueadosDolor: s.bloqueadosInicio, sustituciones: s.sustituciones
  }) : [], [s?.dia, s?.semana, s?.descarga, JSON.stringify(s?.sustituciones), r]);

  if (!s) return null;
  const dia = r.dias[s.dia];
  const porKey = Object.fromEntries(bloques.map(b => [b.key, b]));
  const pantallas = armarPantallas(bloques, !!dia?.movilidad);
  const idx = Math.min(s.pantalla, pantallas.length - 1);
  const p = pantallas[idx];

  const ir = (n: number) => {
    actualizar(x => { x.pantalla = Math.max(0, Math.min(pantallas.length - 1, n)); });
    arriba.current?.scrollIntoView();
    window.scrollTo({ top: 0 });
  };

  const pausar = () => { mantenerPantalla(false); salir(); };

  return (
    <div ref={arriba}>
      {menu && (
        <MenuSesion
          cerrar={() => setMenu(false)}
          pausar={pausar}
          irAlFinal={() => { setMenu(false); ir(pantallas.length - 1); }}
          salir={salir}
        />
      )}
      <div class="cabecera">
        <div class="fila entre">
          <button class="btn chico" onClick={() => setMenu(true)} aria-label="Opciones de la sesión">☰</button>
          <div style="text-align:center">
            <div class="chico suave">{NOMBRE_DIA[Number(s.dia)]} · Semana {s.semana}{s.descarga ? ' · Descarga' : ''}</div>
            <div class="reloj">{mmss((ahora - s.inicio) / 1000)}</div>
          </div>
          <div class="chico suave" style="min-width:48px;text-align:right">{idx + 1}/{pantallas.length}</div>
        </div>
        <div class="progreso"><div style={`width:${((idx + 1) / pantallas.length) * 100}%`} /></div>
      </div>

      <div class="contenido" style="padding-bottom:200px">
        {p.tipo === 'calentamiento' && (
          <ListaGuiada titulo="Calentamiento general" sub="6 a 8 minutos" items={r.calentamiento} prefijo="cal" s={s} />
        )}
        {p.tipo === 'movilidad' && (
          <ListaGuiada titulo="Movilidad de cadera" sub="5 minutos" items={r.movilidadCadera} prefijo="mov" s={s} />
        )}
        {p.tipo === 'ejercicio' && (
          <PEjercicio key={idx} pantalla={p} idx={idx} pantallas={pantallas} porKey={porKey} s={s} />
        )}
        {p.tipo === 'intervalos' && <PIntervalos key={idx} b={porKey[p.key]} />}
        {p.tipo === 'fin' && <PFin s={s} bloques={bloques} salir={salir} />}
      </div>

      {p.tipo !== 'fin' && (
        <div class="pie-sesion">
          <div>
            <button class="btn" style="flex:1" disabled={idx === 0} onClick={() => ir(idx - 1)}>← Anterior</button>
            <button class="btn primario" style="flex:2" onClick={() => ir(idx + 1)}>Siguiente →</button>
          </div>
        </div>
      )}
      <Descanso s={s} />
    </div>
  );
}

function MenuSesion({ cerrar, pausar, irAlFinal, salir }: { cerrar: () => void; pausar: () => void; irAlFinal: () => void; salir: () => void }) {
  const reiniciar = async () => {
    if (!(await confirmar('¿Reiniciar la sesión? Se borran las series y casillas de hoy y el cronómetro vuelve a cero.', 'Sí, reiniciar'))) return;
    reiniciarSesion(hoyISO());
    cerrar();
    window.scrollTo({ top: 0 });
    toast('Sesión reiniciada.');
  };
  const descartar = async () => {
    if (!(await confirmar('¿Descartar la sesión sin guardar? Se pierden las series de hoy.', 'Sí, descartar'))) return;
    descartarSesion();
    salir();
  };
  return (
    <div class="hoja-fondo" onClick={cerrar}>
      <div class="hoja" onClick={e => e.stopPropagation()}>
        <h2>Sesión</h2>
        <button class="btn grande primario" onClick={cerrar}>▶ Continuar sesión</button>
        <button class="btn ancho" onClick={pausar}>⏸ Pausar y salir (sigue guardada)</button>
        <button class="btn ancho" onClick={irAlFinal}>✓ Terminar y guardar</button>
        <button class="btn ancho aviso" onClick={reiniciar}>↺ Reiniciar sesión desde cero</button>
        <button class="btn ancho peligro" onClick={descartar}>🗑 Descartar sesión</button>
      </div>
    </div>
  );
}

function ListaGuiada({ titulo, sub, items, prefijo, s }: { titulo: string; sub: string; items: ItemGuiado[]; prefijo: string; s: SesionActiva }) {
  return (
    <>
      <div><h1>{titulo}</h1><div class="suave">{sub}</div></div>
      <div class="col">
        {items.map((it, i) => {
          const id = `${prefijo}-${i}`;
          return (
            <div key={id} class="col" style="gap:6px">
              <Check hecho={!!s.checks[id]} onClick={() => actualizar(x => { x.checks[id] = !x.checks[id]; })} figura={it.anim}>
                <div style="font-weight:650">{nombreItem(it, s.semana)}</div>
                <div class="chico suave">{it.dosis}</div>
              </Check>
              {it.segundos && (
                <div class="fila" style="padding-left:44px">
                  <CuentaRegresiva segundos={it.segundos} etiqueta={it.porLado ? 'Lado' : 'Iniciar'} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function PEjercicio({ pantalla, idx, pantallas, porKey, s }: {
  pantalla: Extract<Pantalla, { tipo: 'ejercicio' }>; idx: number; pantallas: Pantalla[]; porKey: Record<string, BloqueResuelto>; s: SesionActiva;
}) {
  const r = rutina.value;
  const eq = equipo.value;
  const todos = pantalla.keys.map(k => porKey[k]);
  const bloques = todos.filter(b => !s.saltados[b.key]);
  const [sug, setSug] = useState<Record<string, Sugerencia>>({});
  const [editando, setEditando] = useState<string | null>(null);
  const firma = todos.map(b => b.ejercicioId).join(',');

  useEffect(() => {
    let vivo = true;
    Promise.all(todos.map(async b => [b.key, sugerir(b, await ultimasSeries(b.ejercicioId, s.id), eq, r, palancas.value[b.ejercicioId] ?? 0)] as const))
      .then(lista => { if (vivo) setSug(Object.fromEntries(lista)); });
    return () => { vivo = false; };
  }, [firma, palancas.value, eq]);

  const slots = slotsDe(bloques.length ? bloques : []);
  const pendiente = slots.find(sl => !s.registros[sl.id]);
  const actual = editando ? slots.find(sl => sl.id === editando) : pendiente;

  // Banda: solo articulaciones que no se calentaron antes en esta sesión.
  const previas = articulacionesPrevias(pantallas, idx, porKey);
  const artsNuevas = [...new Set(todos.map(b => b.ejercicio.articulacion))].filter(a => !previas.has(a) && (r.bandas[a]?.length ?? 0) > 0);
  const esPrimeraConPeso = primeraConPeso(pantallas, porKey) === idx;

  const toggle = (id: string) => actualizar(x => { x.checks[id] = !x.checks[id]; });

  return (
    <>
      <h1>{pantalla.titulo}</h1>
      {todos.length > 1 && <div class="suave">Alterna una serie de cada ejercicio. Descanso de 60 s entre ejercicios.</div>}

      {(artsNuevas.length > 0 || bloques.some(b => usaPeso(b.ejercicio.carga))) && (
        <div class="tarjeta">
          <h3>Preparación</h3>
          {artsNuevas.flatMap(a => r.bandas[a].map((bd, i) => {
            const id = `banda-${a}-${i}`;
            return <Check key={id} hecho={!!s.checks[id]} onClick={() => toggle(id)} figura={bd.anim}><div>{bd.nombre}</div><div class="chico suave">Banda · {bd.dosis}</div></Check>;
          }))}
          {bloques.filter(b => usaPeso(b.ejercicio.carga)).map((b, j) => {
            const peso = sug[b.key]?.peso;
            if (!peso) return null;
            const items = [{ pct: 50, reps: 10 }];
            if (esPrimeraConPeso && j === 0) items.push({ pct: 75, reps: 5 });
            return items.map(it => {
              const id = `aprox-${b.key}-${it.pct}`;
              const p = redondearAbajo(b.ejercicio.carga, eq, (peso * it.pct) / 100);
              const sinPeso = p >= peso; // con tus discos no hay un peso menor
              return (
                <Check key={id} hecho={!!s.checks[id]} onClick={() => toggle(id)}>
                  <div>Aproximación {it.pct}%: {sinPeso ? 'sin peso' : `${p} ${unidadPeso(b.ejercicio.carga)}`} × {it.reps}</div>
                  <div class="chico suave">{b.ejercicio.nombre} · {sinPeso ? 'No hay un peso menor con tus discos: haz el movimiento sin carga.' : textoDiscos(b.ejercicio.carga, eq, p)}</div>
                </Check>
              );
            });
          })}
        </div>
      )}

      {todos.map(b => (
        <TarjetaEjercicio key={b.key} b={b} sug={sug[b.key]} s={s} />
      ))}

      {bloques.length === 0 ? (
        <div class="tarjeta"><p>Dejaste este ejercicio por dolor. Pasa al siguiente.</p></div>
      ) : actual ? (
        <EditorSerie key={actual.id} slot={actual} b={porKey[actual.key]} sug={sug[actual.key]} s={s} slots={slots}
          editando={!!editando} onListo={() => setEditando(null)} />
      ) : (
        <div class="tarjeta verde"><h3>✓ Series completas</h3><div class="suave">Pulsa «Siguiente» para continuar.</div></div>
      )}

      {slots.some(sl => s.registros[sl.id]) && (
        <div class="col">
          <div class="campo-tit">Series hechas (toca para corregir)</div>
          {slots.filter(sl => s.registros[sl.id]).map(sl => {
            const reg = s.registros[sl.id];
            const b = porKey[sl.key];
            const nombre = r.ejercicios[reg.ejercicioId]?.nombre ?? '';
            return (
              <button key={sl.id} class="serie-hecha" onClick={() => setEditando(sl.id)}>
                <span class="n">S{sl.serie + 1}</span>
                <span class="crece">
                  {todos.length > 1 && <div class="chico suave">{nombre}</div>}
                  {reg.peso ? `${reg.peso} kg × ` : ''}{b.tiempo ? `${reg.seg ?? 0} s` : `${reg.reps ?? 0} reps`}
                  {reg.rir !== undefined ? ` · RIR ${reg.rir}` : ''}
                </span>
                <span class={`etiqueta ${colorDolor(reg.dolor ?? 0)}`}>dolor {reg.dolor ?? 0}</span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

function colorDolor(d: number) {
  const rd = rutina.value.reglaDolor;
  return d <= rd.verdeMax ? 'verde' : d <= rd.amarillo ? 'amarilla' : 'roja';
}

function TarjetaEjercicio({ b, sug, s }: { b: BloqueResuelto; sug?: Sugerencia; s: SesionActiva }) {
  const r = rutina.value;
  const eq = equipo.value;
  const ej = b.ejercicio;
  const saltado = !!s.saltados[b.key];
  const alt = ej.alternativa ? r.ejercicios[ej.alternativa] : undefined;

  const dolores = Object.entries(s.registros).filter(([id, reg]) => id.startsWith(b.key + '#') && reg.ejercicioId === b.ejercicioId).map(([, reg]) => reg.dolor ?? 0);
  const dolorMax = Math.max(0, ...dolores);
  const rd = r.reglaDolor;

  const usarAlternativa = () => {
    if (!ej.alternativa) return;
    actualizar(x => { x.sustituciones[b.key] = ej.alternativa!; });
    toast(`Cambiado a: ${alt?.nombre}`);
  };
  const dejar = () => {
    actualizar(x => { x.saltados[b.key] = 'dolor'; });
    const sem = String(s.semana);
    const lista = bloqueosDolor.value[sem] ?? [];
    void guardar('bloqueosDolor', { ...bloqueosDolor.value, [sem]: [...new Set([...lista, b.ejercicioId])] });
    toast('Ejercicio dejado por esta semana.');
  };

  return (
    <div class={`tarjeta ${saltado ? 'apagada' : ''}`}>
      <Figura id={b.ejercicioId} />
      <div>
        <h2>{ej.nombre}</h2>
        <div class="fila envolver" style="margin-top:6px;gap:6px">
          <span class="etiqueta verde">{textoObjetivo(b)}</span>
          {b.rir && <span class="etiqueta">RIR {b.rir}</span>}
          <span class="etiqueta">Desc. {b.descanso} s</span>
          {ej.nuncaFallo && <span class="etiqueta roja">Nunca al fallo</span>}
          {b.alternativaDe && <span class="etiqueta amarilla">Alternativa</span>}
        </div>
      </div>

      {b.opciones && (
        <div class="fila envolver">
          {b.opciones.map(o => (
            <button key={o} class={`chip ${o === b.ejercicioId ? 'activo' : ''}`} onClick={() => actualizar(x => { x.sustituciones[b.key] = o; })}>
              {r.ejercicios[o]?.nombre}
            </button>
          ))}
        </div>
      )}

      {b.notas.map(n => <div key={n} style="color:var(--amarillo)">{n}</div>)}

      {b.puedeOmitir && (
        <button class="btn chico aviso" onClick={() => actualizar(x => { x.sustituciones[b.key] = OMITIR; })}>
          Hoy no lo hago (es opcional)
        </button>
      )}
      {b.omitido && (
        <button class="btn chico" onClick={() => actualizar(x => { delete x.sustituciones[b.key]; })}>
          Sí lo hago: volver al ejercicio opcional
        </button>
      )}

      <ol style="margin:0;padding-left:20px" class="col">
        {ej.indicaciones.slice(0, 3).map(t => <li key={t}>{t}</li>)}
      </ol>

      {sug && (
        <div class={`tarjeta ${sug.tipo === 'subir' ? 'verde' : sug.tipo === 'cuidado' ? 'amarilla' : ''}`} style="padding:12px">
          <div>{sug.texto}</div>
          {sug.peso !== undefined && usaPeso(ej.carga) && <div class="chico suave">{textoDiscos(ej.carga, eq, sug.peso)}</div>}
          {(palancas.value[b.ejercicioId] ?? 0) > 0 && (
            <div class="chico suave">Palanca en uso: {r.progresion.palancas[palancas.value[b.ejercicioId]] ?? ''}</div>
          )}
          {sug.repsPrevias && <div class="chico suave">La vez pasada: {sug.repsPrevias.join(' / ')} {b.tiempo ? 's' : 'reps'}</div>}
          {sug.tipo === 'palanca' && (
            <button class="btn chico" onClick={() => guardar('palancas', { ...palancas.value, [b.ejercicioId]: (palancas.value[b.ejercicioId] ?? 0) + 1 })}>
              Empecé a usarla: la próxima vez sugerir otra
            </button>
          )}
        </div>
      )}

      {!saltado && dolorMax > rd.amarillo && (
        <div class="tarjeta roja">
          <div><b>Dolor {dolorMax}/10.</b> {rd.textoRojo}</div>
          <button class="btn peligro" onClick={dejar}>Dejar este ejercicio esta semana</button>
        </div>
      )}
      {!saltado && dolorMax === rd.amarillo && (
        <div class="tarjeta amarilla">
          <div><b>Dolor {dolorMax}/10.</b> {rd.textoAmarillo}</div>
          {alt && <button class="btn aviso" onClick={usarAlternativa}>Usar alternativa: {alt.nombre}</button>}
        </div>
      )}
      {!saltado && dolorMax <= rd.verdeMax && alt && (
        <details>
          <summary class="chico suave">¿Molestia? Ver alternativa</summary>
          <button class="btn chico" style="margin-top:8px" onClick={usarAlternativa}>Cambiar a: {alt.nombre}</button>
        </details>
      )}
      {b.alternativaDe && (
        <button class="btn chico" onClick={() => actualizar(x => { delete x.sustituciones[b.key]; })}>
          Volver a: {r.ejercicios[b.alternativaDe]?.nombre}
        </button>
      )}
    </div>
  );
}

function EditorSerie({ slot, b, sug, s, slots, editando, onListo }: {
  slot: Slot; b: BloqueResuelto; sug?: Sugerencia; s: SesionActiva; slots: Slot[]; editando: boolean; onListo: () => void;
}) {
  const r = rutina.value;
  const eq = equipo.value;
  const ej = b.ejercicio;
  const conPeso = usaPeso(ej.carga);
  const previo = s.registros[slot.id];
  // Valores iniciales: lo ya registrado, la serie anterior del mismo ejercicio o la sugerencia.
  const anterior = [...slots].reverse().find(sl => sl.key === slot.key && sl.serie < slot.serie && s.registros[sl.id]);
  const regAnt = anterior ? s.registros[anterior.id] : undefined;
  const objetivo = rirMin(b.rir);

  const [peso, setPeso] = useState<number | undefined>(previo?.peso ?? regAnt?.peso ?? sug?.peso);
  const [reps, setReps] = useState<number | undefined>(previo?.reps ?? regAnt?.reps ?? sug?.repsPrevias?.[slot.serie] ?? b.reps?.[0]);
  const [seg, setSeg] = useState<number | undefined>(previo?.seg ?? regAnt?.seg ?? b.tiempo?.[0]);
  const [rir, setRir] = useState<number | undefined>(previo?.rir ?? (objetivo !== undefined ? Math.round(objetivo) : undefined));
  const [dolor, setDolor] = useState<number>(previo?.dolor ?? 0);

  // Si la sugerencia llega después de montar, úsala.
  useEffect(() => {
    if (peso === undefined && sug?.peso !== undefined) setPeso(sug.peso);
  }, [sug?.peso]);

  const totalSeries = b.series;
  const lado = b.porLado ? ` (por ${b.porLado})` : '';

  const guardarSerie = () => {
    actualizar(x => {
      x.registros[slot.id] = {
        ejercicioId: b.ejercicioId,
        peso: conPeso ? peso : undefined,
        reps: b.tiempo ? undefined : reps,
        seg: b.tiempo ? seg : undefined,
        rir: b.tiempo ? undefined : rir,
        dolor, ts: Date.now()
      };
      if (!editando) {
        x.descansoFin = Date.now() + b.descanso * 1000;
        x.descansoDur = b.descanso;
      }
    });
    if (ej.nuncaFallo && rir !== undefined && rir <= 1 && !b.tiempo) {
      toast('⚠ Este ejercicio nunca va al fallo: deja al menos 2 reps en reserva.', 4500);
    } else if (dolor > r.reglaDolor.amarillo) {
      toast(`Dolor ${dolor}/10: ${r.reglaDolor.textoRojo}`, 4500);
    } else if (dolor === r.reglaDolor.amarillo) {
      toast(`Dolor ${dolor}/10: ${r.reglaDolor.textoAmarillo}`, 4500);
    }
    onListo();
  };

  return (
    <div class="tarjeta" style="border-color:var(--acento)">
      <div class="fila entre">
        <h2>{editando ? 'Corregir' : 'Serie'} {slot.serie + 1} de {totalSeries}</h2>
        {editando && <button class="btn chico" onClick={onListo}>Cancelar</button>}
      </div>
      <div class="suave">{ej.nombre}{lado}</div>

      {conPeso && (
        <div class="col" style="gap:6px">
          <div class="campo-tit">Peso</div>
          <Stepper valor={peso} onCambio={setPeso} opciones={opcionesPeso(ej.carga, eq)} unidad={unidadPeso(ej.carga)} />
          {peso !== undefined && <div class="chico suave">{textoDiscos(ej.carga, eq, peso)}</div>}
        </div>
      )}

      {b.tiempo ? (
        <div class="col" style="gap:6px">
          <div class="campo-tit">Tiempo{lado}</div>
          {!editando && <CronometroTiempo rango={b.tiempo} onTerminar={setSeg} />}
          <Stepper valor={seg} onCambio={setSeg} paso={5} unidad="segundos" />
          {b.porLado && <div class="chico suave">Haz los dos lados y anota el lado más débil.</div>}
        </div>
      ) : (
        <div class="col" style="gap:6px">
          <div class="campo-tit">Repeticiones{lado}</div>
          <Stepper valor={reps} onCambio={setReps} unidad={b.reps ? `objetivo ${b.reps[0]}-${b.reps[1]}` : 'reps'} />
        </div>
      )}

      {!b.tiempo && (
        <div class="col" style="gap:6px">
          <div class="campo-tit">RIR (reps que te quedaban){b.rir ? ` · objetivo ${b.rir}` : ''}</div>
          <div class="escala">
            {[0, 1, 2, 3, 4, 5].map(n => (
              <button key={n} class={`chip ${rir === n ? 'activo' : ''}`} onClick={() => setRir(n)}>{n === 5 ? '5+' : n}</button>
            ))}
          </div>
        </div>
      )}

      <div class="col" style="gap:6px">
        <div class="campo-tit">Dolor (0-10)</div>
        <div class="escala dolor">
          {Array.from({ length: 11 }, (_, n) => {
            const c = n <= r.reglaDolor.verdeMax ? 'v' : n <= r.reglaDolor.amarillo ? 'a' : 'r';
            return <button key={n} class={`chip ${c} ${dolor === n ? 'activo' : ''}`} onClick={() => setDolor(n)}>{n}</button>;
          })}
        </div>
      </div>

      <button class="btn grande primario" onClick={guardarSerie}>
        {editando ? 'Guardar corrección' : `✓ Guardar serie · descanso ${b.descanso} s`}
      </button>
    </div>
  );
}

function Descanso({ s }: { s: SesionActiva }) {
  const ahora = useAhora(200);
  const ultimo = useRef<number>(-1);
  const fin = s.descansoFin;
  const resta = fin ? Math.ceil((fin - ahora) / 1000) : 0;

  useEffect(() => {
    if (!fin || resta === ultimo.current) return;
    ultimo.current = resta;
    if (resta === 0) avisoFin();
    else if (resta > 0 && resta <= 3) pitido();
    if (resta <= -3) actualizar(x => { delete x.descansoFin; });
  }, [resta, fin]);

  if (!fin) return null;
  const quitar = () => actualizar(x => { delete x.descansoFin; });
  if (resta <= 0) {
    return (
      <div class="descanso fin" onClick={quitar}>
        <div><div class="grande">¡A la serie!</div><div style="text-align:center;font-weight:650">Toca para cerrar</div></div>
      </div>
    );
  }
  return (
    <div class="descanso">
      <div>
        <div class="fila entre"><span class="campo-tit">Descanso</span><span class="chico suave">de {s.descansoDur} s</span></div>
        <div class="grande">{mmss(resta)}</div>
        <div class="fila">
          <button class="btn" style="flex:1" onClick={() => actualizar(x => { x.descansoFin = (x.descansoFin ?? Date.now()) - 15000; })}>−15 s</button>
          <button class="btn" style="flex:1" onClick={() => actualizar(x => { x.descansoFin = (x.descansoFin ?? Date.now()) + 15000; })}>+15 s</button>
          <button class="btn primario" style="flex:1" onClick={quitar}>Saltar</button>
        </div>
      </div>
    </div>
  );
}

function PIntervalos({ b }: { b: BloqueResuelto }) {
  const s = sesion.value!;
  const trabajo = b.trabajo ?? 30, pausa = b.pausa ?? 30;
  const [rondas, setRondas] = useState(b.rondas?.[0] ?? 6);
  const [inicio, setInicio] = useState<number | null>(null);
  const ahora = useAhora(200);
  const ultimaFase = useRef('');
  const ultimoSeg = useRef(-1);

  const ciclo = trabajo + pausa;
  const el = inicio ? (ahora - inicio) / 1000 : 0;
  const total = rondas * ciclo - pausa;
  const terminado = inicio !== null && el >= total;
  const ronda = Math.min(rondas, Math.floor(el / ciclo) + 1);
  const enCiclo = el % ciclo;
  const enTrabajo = enCiclo < trabajo;
  const resta = Math.ceil(enTrabajo ? trabajo - enCiclo : ciclo - enCiclo);

  useEffect(() => {
    if (!inicio) return;
    if (terminado) {
      avisoFin();
      actualizar(x => { x.sogaRondas = rondas; });
      setInicio(null);
      toast(`¡Soga lista! ${rondas} rondas.`);
      return;
    }
    const fase = `${ronda}-${enTrabajo}`;
    if (fase !== ultimaFase.current) {
      if (ultimaFase.current) (enTrabajo ? avisoInicio : avisoFin)();
      ultimaFase.current = fase;
    }
    if (resta !== ultimoSeg.current) {
      ultimoSeg.current = resta;
      if (resta <= 3 && resta > 0) pitido();
    }
  }, [ahora]);

  const detener = () => {
    const hechas = Math.floor((el + pausa) / ciclo);
    actualizar(x => { x.sogaRondas = hechas; });
    setInicio(null);
  };

  return (
    <>
      <h1>{b.ejercicio.nombre}{b.opcional ? ' (opcional)' : ''}</h1>
      <Figura id={b.ejercicioId} />
      {b.notas.map(n => <div key={n} class="suave">{n}</div>)}
      <ol style="margin:0;padding-left:20px">{b.ejercicio.indicaciones.map(t => <li key={t}>{t}</li>)}</ol>
      <div class="tarjeta">
        {!inicio ? (
          <>
            <div class="campo-tit">Rondas</div>
            <Stepper valor={rondas} onCambio={v => setRondas(Math.max(b.rondas?.[0] ?? 1, Math.min(b.rondas?.[1] ?? 20, Math.round(v))))} unidad={`${b.rondas?.[0]}-${b.rondas?.[1]}`} />
            <button class="btn grande primario" onClick={() => { ultimaFase.current = ''; setInicio(Date.now()); avisoInicio(); }}>▶ Empezar {rondas} rondas</button>
            {s.sogaRondas !== undefined && <div class="suave">Registrado: {s.sogaRondas} rondas.</div>}
          </>
        ) : (
          <>
            <div class="campo-tit" style="text-align:center">Ronda {ronda} de {rondas}</div>
            <div class={`temporizador ${enTrabajo ? 'trabajo' : 'pausa'}`}>{mmss(resta)}</div>
            <div style="text-align:center;font-weight:800;font-size:1.4rem">{enTrabajo ? 'SALTA' : 'DESCANSA'}</div>
            <button class="btn grande peligro" onClick={detener}>Detener</button>
          </>
        )}
      </div>
    </>
  );
}

function PFin({ s, bloques, salir }: { s: SesionActiva; bloques: BloqueResuelto[]; salir: () => void }) {
  const [guardando, setGuardando] = useState(false);
  const nSeries = Object.keys(s.registros).length;
  const previstas = bloques.filter(b => !b.bloqueado && b.tipo === 'series' && !s.saltados[b.key]).reduce((a, b) => a + b.series, 0);
  const dur = (Date.now() - s.inicio) / 1000;

  const terminar = async () => {
    setGuardando(true);
    try {
      const reg = await terminarSesion();
      toast(reg?.bajo ? 'Sesión guardada. Tus números bajaron un poco respecto a la vez pasada.' : '¡Sesión guardada! Buen trabajo.', 4000);
      salir();
    } catch (e) {
      toast('No se pudo guardar: ' + (e as Error).message, 5000);
      setGuardando(false);
    }
  };

  return (
    <>
      <h1>¡Sesión terminada!</h1>
      <div class="tarjeta">
        <div class="fila entre"><span class="suave">Duración</span><b class="reloj">{mmss(dur)}</b></div>
        <div class="fila entre"><span class="suave">Series registradas</span><b>{nSeries} de {previstas}</b></div>
        {s.sogaRondas !== undefined && <div class="fila entre"><span class="suave">Soga</span><b>{s.sogaRondas} rondas</b></div>}
        {Object.keys(s.saltados).length > 0 && <div class="fila entre"><span class="suave">Dejados por dolor</span><b>{Object.keys(s.saltados).length}</b></div>}
      </div>
      <div class="tarjeta"><div>Toma tu post entreno: 1 scoop de proteína con agua y un plátano.</div></div>
      <button class="btn grande primario" disabled={guardando} onClick={terminar}>Guardar y terminar</button>
      <button class="btn ancho" onClick={() => actualizar(x => { x.pantalla = Math.max(0, x.pantalla - 1); })}>← Volver</button>
      <button class="btn ancho peligro" onClick={async () => { if (await confirmar('¿Descartar la sesión sin guardar? Se pierden las series de hoy.', 'Sí, descartar')) { descartarSesion(); salir(); } }}>
        Descartar sesión
      </button>
    </>
  );
}
