import { useEffect, useState } from 'preact/hooks';
import { apiKey, hoy } from '../lib/store';
import { fechaLarga, hoyISO, parseISO } from '../lib/fechas';
import {
  agregarComida, alternarPlantilla, borrarComida, comidasDe, metas, plantilla, totales, versionComidas,
  type AlimentoEstimado, type ComidaReg
} from '../lib/comidas';
import { analizarFoto, ErrorFoto, prepararFoto, type Estimacion } from '../lib/foto';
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

type Modo = null | 'manual' | 'foto';

export function Comidas({ irAjustes }: { irAjustes: () => void }) {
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
          <button class="btn grande crece" onClick={() => setModo('foto')}>📷 Por foto</button>
          <button class="btn grande crece" onClick={() => setModo('manual')}>✏ A mano</button>
        </div>
      )}
      {modo === 'manual' && <FormManual fecha={fecha} cerrar={() => setModo(null)} />}
      {modo === 'foto' && (apiKey.value
        ? <FormFoto fecha={fecha} clave={apiKey.value} cerrar={() => setModo(null)} />
        : (
          <div class="tarjeta amarilla">
            <b>Falta tu API key</b>
            <div class="chico">Para analizar fotos necesitas una clave de la API de Anthropic. Se guarda solo en este teléfono. Mientras tanto puedes registrar a mano.</div>
            <button class="btn primario" onClick={irAjustes}>Ir a Ajustes</button>
            <button class="btn" onClick={() => setModo(null)}>Cancelar</button>
          </div>
        ))}
    </div>
  );
}

function TarjetaRegistro({ r }: { r: ComidaReg }) {
  const nombrePlantilla = plantilla.find(p => p.id === r.plantillaId)?.nombre;
  return (
    <div class="tarjeta" style="gap:6px">
      <div class="fila">
        {r.miniatura && <img src={r.miniatura} alt="" style="width:56px;height:56px;object-fit:cover;border-radius:10px" />}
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

function FormFoto({ fecha, clave, cerrar }: { fecha: string; clave: string; cerrar: () => void }) {
  const [foto, setFoto] = useState<{ base64: string; miniatura: string; vista: string } | null>(null);
  const [nota, setNota] = useState('');
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [est, setEst] = useState<Estimacion | null>(null);
  const [alimentos, setAlimentos] = useState<AlimentoEstimado[]>([]);
  const [nombre, setNombre] = useState('');
  const [reemplaza, setReemplaza] = useState('');

  const elegir = () => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'image/*';
    i.onchange = async () => {
      const f = i.files?.[0];
      if (!f) return;
      try { setFoto(await prepararFoto(f)); setEst(null); setError(null); }
      catch { setError('No se pudo abrir la foto.'); }
    };
    i.click();
  };

  const analizar = async () => {
    if (!foto) return;
    if (!navigator.onLine) { setError('Sin conexión a internet. El análisis de fotos necesita internet.'); return; }
    setCargando(true); setError(null);
    try {
      const r = await analizarFoto(clave, foto.base64, nota);
      setEst(r);
      setAlimentos(r.alimentos);
      setNombre(r.alimentos.slice(0, 3).map(a => a.nombre).join(', ') || 'Comida');
      setReemplaza(r.encajaCon !== 'ninguna' ? r.encajaCon : '');
    } catch (e) {
      setError(e instanceof ErrorFoto ? e.message : 'No se pudo analizar la foto.');
    } finally { setCargando(false); }
  };

  const cambiar = (i: number, campo: 'kcal' | 'proteina', n: number) =>
    setAlimentos(alimentos.map((a, j) => j === i ? { ...a, [campo]: n } : a));
  const quitar = (i: number) => setAlimentos(alimentos.filter((_, j) => j !== i));
  const sum = alimentos.reduce((s, a) => ({ kcal: s.kcal + a.kcal, proteina: s.proteina + a.proteina }), { kcal: 0, proteina: 0 });

  const guardarla = async () => {
    if (!est || !foto) return;
    await agregarComida({
      fecha, tipo: 'foto', aproximado: true, nombre: nombre.trim() || 'Comida', kcal: sum.kcal, proteina: sum.proteina,
      alimentos, plantillaId: reemplaza || undefined, nota: est.comentario, miniatura: foto.miniatura
    });
    toast('Comida registrada.');
    cerrar();
  };

  return (
    <div class="tarjeta">
      <h2>Registrar por foto</h2>
      {!foto && <div class="chico suave">Toma la foto desde arriba, con todo el plato a la vista.</div>}
      {foto && <img src={foto.vista} alt="Foto del plato" style="width:100%;border-radius:12px;max-height:300px;object-fit:cover" />}
      <button class={`btn ${foto ? '' : 'primario grande'}`} onClick={elegir} disabled={cargando}>{foto ? '📷 Cambiar foto' : '📷 Tomar o elegir foto'}</button>

      {foto && !est && (
        <>
          <label class="campo-tit">Nota opcional</label>
          <input type="text" placeholder="Ej: arroz con 1 cdta de aceite, pollo a la plancha" value={nota} onInput={e => setNota((e.target as HTMLInputElement).value)} />
          <button class="btn primario grande" onClick={analizar} disabled={cargando}>{cargando ? 'Analizando… (unos segundos)' : '🔍 Analizar con Claude'}</button>
        </>
      )}

      {error && <div class="tarjeta roja chico">{error}</div>}

      {est && (
        <>
          <div class="tarjeta amarilla chico">
            <b>Estimación aproximada</b> (confianza {est.confianza}). Revisa y corrige los números si hace falta.
          </div>
          {alimentos.map((a, i) => (
            <div key={i} class="col" style="gap:4px;border-bottom:1px solid var(--borde);padding-bottom:8px">
              <div class="fila entre"><span><b>{a.nombre}</b> <span class="chico suave">{a.cantidad}</span></span>
                <button class="btn chico" aria-label={`Quitar ${a.nombre}`} onClick={() => quitar(i)}>✕</button></div>
              <div class="fila">
                <NumeroCampo valor={a.kcal} onCambio={n => cambiar(i, 'kcal', n)} unidad="kcal" />
                <NumeroCampo valor={a.proteina} onCambio={n => cambiar(i, 'proteina', n)} unidad="g prot." />
              </div>
            </div>
          ))}
          <div><b>Total ≈ {Math.round(sum.kcal)} kcal · {Math.round(sum.proteina)} g proteína</b></div>
          {est.comentario && <div class="chico suave">{est.comentario}</div>}
          <label class="campo-tit">Nombre</label>
          <input type="text" value={nombre} onInput={e => setNombre((e.target as HTMLInputElement).value)} />
          <SelectorReemplazo valor={reemplaza} onCambio={setReemplaza} />
          <button class="btn primario grande" onClick={guardarla}>Guardar</button>
        </>
      )}
      <button class="btn" onClick={cerrar} disabled={cargando}>Cancelar</button>
    </div>
  );
}
