import { useEffect, useRef, useState } from 'preact/hooks';
import { hoy } from '../lib/store';
import { fechaLarga, hoyISO, parseISO } from '../lib/fechas';
import {
  agregarComida, alternarPlantilla, borrarComida, buscarAlimentos, calcular, categorias, comidasDe, marcarReciente, metas,
  plantilla, recientes, totales, versionComidas, type Alimento, type ComidaReg
} from '../lib/comidas';
import { confirmar, toast } from '../components/comunes';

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

function NumeroCampo({ valor, onCambio, unidad }: { valor: number; onCambio: (n: number) => void; unidad: string }) {
  return (
    <label class="fila" style="gap:4px">
      <input type="number" inputMode="numeric" style="width:76px" value={valor}
        onInput={e => { const n = parseFloat((e.target as HTMLInputElement).value); onCambio(isNaN(n) ? 0 : n); }} />
      <span class="chico suave">{unidad}</span>
    </label>
  );
}

type Modo = null | 'manual' | 'lista';

export function Comidas() {
  const [fecha, setFecha] = useState(hoy.value);
  const [regs, setRegs] = useState<ComidaReg[]>([]);
  const [modo, setModo] = useState<Modo>(null);
  const v = versionComidas.value;

  useEffect(() => { let vivo = true; comidasDe(fecha).then(r => { if (vivo) setRegs(r); }); return () => { vivo = false; }; }, [fecha, v]);

  const t = totales(regs);
  const esHoy = fecha === hoy.value;
  const extras = regs.filter(r => r.tipo !== 'plantilla');

  return (
    <div class="contenido">
      <div class="fila entre">
        <button class="btn chico" aria-label="Día anterior" onClick={() => setFecha(moverDia(fecha, -1))}>‹</button>
        <div style="text-align:center">
          <h1 style="margin:0">Comidas</h1>
          <div class="chico suave">{esHoy ? 'Hoy · ' : ''}{fechaLarga(fecha)}</div>
        </div>
        <button class="btn chico" aria-label="Día siguiente" disabled={esHoy} onClick={() => setFecha(moverDia(fecha, 1))}>›</button>
      </div>

      <div class="tarjeta">
        <div class="fila entre"><b>Calorías</b><span><b>{Math.round(t.kcal)}</b> <span class="suave">/ {metas.kcal[0]}–{metas.kcal[1]} kcal</span></span></div>
        <Barra valor={t.kcal} min={metas.kcal[0]} max={metas.kcal[1]} />
        <div class="fila entre" style="margin-top:8px"><b>Proteína</b><span><b>{Math.round(t.proteina)} g</b> <span class="suave">/ {metas.proteina} g</span></span></div>
        <Barra valor={t.proteina} min={metas.proteinaRango[0]} max={metas.proteinaRango[1]} />
        <div class="chico suave">
          {t.proteina >= metas.proteinaRango[0]
            ? '✓ Proteína cubierta.'
            : `Te faltan ${Math.max(0, Math.round(metas.proteinaRango[0] - t.proteina))} g de proteína para el mínimo (${metas.proteinaRango[0]} g).`}
          {t.kcal > metas.kcal[1] && ' Te pasaste de calorías hoy.'}
        </div>
      </div>

      <h2>Plantilla del día</h2>
      {plantilla.map(p => {
        const hecho = regs.some(r => r.tipo === 'plantilla' && r.plantillaId === p.id);
        const reemplazo = regs.find(r => r.tipo !== 'plantilla' && r.plantillaId === p.id);
        if (reemplazo && !hecho) {
          return (
            <div class="tarjeta apagada" key={p.id} style="gap:4px">
              <b>{p.nombre}</b>
              <div class="chico">Reemplazada por: {reemplazo.nombre} (abajo).</div>
            </div>
          );
        }
        return (
          <div class="tarjeta" key={p.id} style="gap:6px">
            <button class={`check ${hecho ? 'hecho' : ''}`} onClick={() => alternarPlantilla(fecha, p, regs)}>
              <span class="caja">{hecho ? '✓' : ''}</span>
              <span class="txt crece"><b>{p.nombre}</b><br /><span class="chico suave">{p.kcal} kcal · {p.proteinaTexto ?? p.proteina + ' g'} proteína</span></span>
            </button>
            <ul class="lista chico suave" style="padding-left:4px">{p.alimentos.map(a => <li key={a}>• {a}</li>)}</ul>
          </div>
        );
      })}

      <h2>Otras comidas</h2>
      {extras.length === 0 && <div class="chico suave">Si comiste algo distinto a la plantilla, regístralo aquí.</div>}
      {extras.map(r => <TarjetaRegistro key={r.id} r={r} />)}

      {modo === null && (
        <div class="fila">
          <button class="btn grande primario crece" onClick={() => setModo('lista')}>🔎 De la lista</button>
          <button class="btn grande crece" onClick={() => setModo('manual')}>✏ A mano</button>
        </div>
      )}
      {modo === 'manual' && <FormManual fecha={fecha} cerrar={() => setModo(null)} />}
      {modo === 'lista' && <FormLista fecha={fecha} cerrar={() => setModo(null)} />}
    </div>
  );
}

function TarjetaRegistro({ r }: { r: ComidaReg }) {
  const nombrePlantilla = plantilla.find(p => p.id === r.plantillaId)?.nombre;
  return (
    <div class="tarjeta" style="gap:6px">
      <div class="fila">
        <div class="crece">
          <b>{r.nombre}</b>
          <div class="chico suave">{r.hora}{nombrePlantilla ? ` · en lugar de: ${nombrePlantilla}` : ''}</div>
        </div>
        {r.aproximado && <span class="etiqueta amarilla">aprox.</span>}
      </div>
      <div><b>{r.aproximado ? '≈ ' : ''}{Math.round(r.kcal)} kcal · {Math.round(r.proteina)} g proteína</b></div>
      {r.alimentos && r.alimentos.length > 0 && (
        <div class="chico suave">{r.alimentos.map(a => `${a.nombre} (${a.cantidad})`).join(', ')}</div>
      )}
      {r.nota && <div class="chico suave">{r.nota}</div>}
      <button class="btn chico peligro" onClick={async () => {
        if (r.id != null && await confirmar(`¿Borrar "${r.nombre}"?`, 'Sí, borrar')) void borrarComida(r.id);
      }}>Borrar</button>
    </div>
  );
}

function SelectorReemplazo({ valor, onCambio }: { valor: string; onCambio: (v: string) => void }) {
  return (
    <>
      <label class="campo-tit">¿Reemplaza una comida de la plantilla?</label>
      <select value={valor} onChange={e => onCambio((e.target as HTMLSelectElement).value)}>
        <option value="">No, es algo extra</option>
        {plantilla.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
      </select>
    </>
  );
}

function FormManual({ fecha, cerrar }: { fecha: string; cerrar: () => void }) {
  const [nombre, setNombre] = useState('');
  const [kcal, setKcal] = useState(0);
  const [prot, setProt] = useState(0);
  const [reemplaza, setReemplaza] = useState('');
  const guardarla = async () => {
    await agregarComida({ fecha, tipo: 'manual', nombre: nombre.trim() || 'Comida', kcal, proteina: prot, plantillaId: reemplaza || undefined });
    toast('Comida registrada.');
    cerrar();
  };
  return (
    <div class="tarjeta">
      <h2>Registrar a mano</h2>
      <label class="campo-tit">¿Qué comiste?</label>
      <input type="text" placeholder="Ej: lomo saltado" value={nombre} onInput={e => setNombre((e.target as HTMLInputElement).value)} />
      <div class="fila envolver">
        <div class="col"><span class="campo-tit">Calorías</span><NumeroCampo valor={kcal} onCambio={setKcal} unidad="kcal" /></div>
        <div class="col"><span class="campo-tit">Proteína</span><NumeroCampo valor={prot} onCambio={setProt} unidad="g" /></div>
      </div>
      <SelectorReemplazo valor={reemplaza} onCambio={setReemplaza} />
      <button class="btn primario grande" disabled={!nombre.trim() && !kcal} onClick={guardarla}>Guardar</button>
      <button class="btn" onClick={cerrar}>Cancelar</button>
    </div>
  );
}

interface ItemPlato { a: Alimento; gramos: number; texto: string }

const VECES = [0.5, 1, 1.5, 2, 3];
const dec = (n: number) => n.toLocaleString('es-PE', { maximumFractionDigits: 1 });
const fmtVeces = (v: number) => (v === 0.5 ? '½' : v === 1.5 ? '1½' : String(v));

function FormLista({ fecha, cerrar }: { fecha: string; cerrar: () => void }) {
  const rec = recientes();
  const [texto, setTexto] = useState('');
  const [cat, setCat] = useState<string | null>(rec.length ? 'recientes' : null);
  const [elegido, setElegido] = useState<Alimento | null>(null);
  const [porcion, setPorcion] = useState(0);
  const [veces, setVeces] = useState(1);
  const [gramosLibres, setGramosLibres] = useState<number | null>(null);
  const [plato, setPlato] = useState<ItemPlato[]>([]);
  const [nombre, setNombre] = useState('');
  const [reemplaza, setReemplaza] = useState('');

  const resultados = cat === 'recientes' && !texto.trim() ? rec : buscarAlimentos(texto, cat === 'recientes' ? null : cat);

  const elegir = (a: Alimento) => { setElegido(a); setPorcion(0); setVeces(1); setGramosLibres(null); };
  const gramosElegidos = elegido ? (gramosLibres ?? elegido.porciones[porcion][1] * veces) : 0;
  const textoElegido = elegido
    ? (gramosLibres != null ? `${gramosLibres} g` : `${veces === 1 ? '' : fmtVeces(veces) + ' × '}${elegido.porciones[porcion][0]}`)
    : '';

  const agregar = () => {
    if (!elegido || gramosElegidos <= 0) return;
    setPlato([...plato, { a: elegido, gramos: gramosElegidos, texto: textoElegido }]);
    setElegido(null); setTexto('');
  };

  const items = plato.map(i => ({ ...i, ...calcular(i.a, i.gramos) }));
  const sum = items.reduce((s, i) => ({ kcal: s.kcal + i.kcal, proteina: s.proteina + i.proteina }), { kcal: 0, proteina: 0 });

  const guardarla = async () => {
    if (!items.length) return;
    await agregarComida({
      fecha, tipo: 'lista', aproximado: true,
      nombre: nombre.trim() || items.slice(0, 3).map(i => i.a.nombre.split(' (')[0]).join(', '),
      kcal: sum.kcal, proteina: Math.round(sum.proteina),
      alimentos: items.map(i => ({ nombre: i.a.nombre, cantidad: i.texto, kcal: i.kcal, proteina: i.proteina })),
      plantillaId: reemplaza || undefined
    });
    marcarReciente(plato.map(i => i.a.id));
    toast('Comida registrada.');
    cerrar();
  };

  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => { caja.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [elegido]);

  return (
    <div class="tarjeta" ref={caja} style="scroll-margin-top:12px">
      <h2>Armar comida</h2>

      {items.length > 0 && (
        <div class="col" style="gap:6px">
          <span class="campo-tit">Tu plato</span>
          {items.map((i, n) => (
            <div key={n} class="fila entre" style="border-bottom:1px solid var(--borde);padding-bottom:6px">
              <div class="crece"><b>{i.a.nombre}</b><div class="chico suave">{i.texto} · {i.kcal} kcal · {dec(i.proteina)} g prot.</div></div>
              <button class="btn chico" aria-label={`Quitar ${i.a.nombre}`} onClick={() => setPlato(plato.filter((_, j) => j !== n))}>✕</button>
            </div>
          ))}
          <div><b>Total ≈ {Math.round(sum.kcal)} kcal · {Math.round(sum.proteina)} g proteína</b></div>
        </div>
      )}

      {elegido ? (
        <div class="tarjeta verde" style="gap:8px">
          <b>{elegido.nombre}</b>
          <span class="campo-tit">Porción</span>
          <div class="fila envolver">
            {elegido.porciones.map(([t], n) => (
              <button key={t} class={`chip ${gramosLibres == null && porcion === n ? 'activo' : ''}`} onClick={() => { setPorcion(n); setGramosLibres(null); }}>{t}</button>
            ))}
          </div>
          <span class="campo-tit">¿Cuántas?</span>
          <div class="fila envolver">
            {VECES.map(v => (
              <button key={v} class={`chip ${gramosLibres == null && veces === v ? 'activo' : ''}`} onClick={() => { setVeces(v); setGramosLibres(null); }}>{fmtVeces(v)}</button>
            ))}
          </div>
          <label class="campo-tit">O escribe los gramos</label>
          <input type="number" inputMode="numeric" placeholder="Ej: 180" value={gramosLibres ?? ''}
            onInput={e => { const n = parseFloat((e.target as HTMLInputElement).value); setGramosLibres(isNaN(n) ? null : n); }} />
          <div><b>{textoElegido}: {calcular(elegido, gramosElegidos).kcal} kcal · {dec(calcular(elegido, gramosElegidos).proteina)} g proteína</b></div>
          <button class="btn primario grande" disabled={gramosElegidos <= 0} onClick={agregar}>+ Agregar al plato</button>
          <button class="btn" onClick={() => setElegido(null)}>Elegir otro</button>
        </div>
      ) : (
        <>
          <input type="text" placeholder="Buscar: pollo, arroz, palta…" value={texto} onInput={e => setTexto((e.target as HTMLInputElement).value)} />
          <div class="fila deslizar" style="gap:6px">
            {rec.length > 0 && <button class={`chip ${cat === 'recientes' ? 'activo' : ''}`} onClick={() => setCat('recientes')}>Recientes</button>}
            <button class={`chip ${cat === null ? 'activo' : ''}`} onClick={() => setCat(null)}>Todos</button>
            {categorias.map(c => (
              <button key={c.id} class={`chip ${cat === c.id ? 'activo' : ''}`} onClick={() => setCat(c.id)}>{c.nombre}</button>
            ))}
          </div>
          <div class="col" style="gap:6px;max-height:360px;overflow-y:auto">
            {resultados.length === 0 && <div class="chico suave">No está en la lista. Usa "A mano" para escribirlo.</div>}
            {resultados.map(a => (
              <button key={a.id} class="check" onClick={() => elegir(a)}>
                <span class="txt crece" style="text-align:left"><b>{a.nombre}</b><br />
                  <span class="chico suave">{a.porciones[0][0]}: {calcular(a, a.porciones[0][1]).kcal} kcal · {dec(calcular(a, a.porciones[0][1]).proteina)} g prot.</span></span>
                <span class="suave">›</span>
              </button>
            ))}
          </div>
        </>
      )}

      {items.length > 0 && !elegido && (
        <>
          <label class="campo-tit">Nombre (opcional)</label>
          <input type="text" placeholder="Se arma solo con los alimentos" value={nombre} onInput={e => setNombre((e.target as HTMLInputElement).value)} />
          <SelectorReemplazo valor={reemplaza} onCambio={setReemplaza} />
          <button class="btn primario grande" onClick={guardarla}>Guardar comida</button>
        </>
      )}
      <div class="chico suave">Valores promedio: son una buena guía, no una medida exacta.</div>
      <button class="btn" onClick={cerrar}>Cancelar</button>
    </div>
  );
}
