import { useState } from 'preact/hooks';
import { ajustes, apiKey, descargas, equipo, guardar, rutinaOriginal, rutinaPersonal, semanaActual } from '../lib/store';
import { descargarRespaldo, importarTodo } from '../lib/respaldo';
import { recargarSesion } from '../lib/sesionActiva';
import { avisoFin, wakeSoportado } from '../lib/aviso';
import { confirmar, Stepper, toast } from '../components/comunes';
import type { Rutina } from '../lib/tipos';

function leerArchivo(): Promise<string | null> {
  return new Promise(res => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'application/json,.json';
    i.onchange = () => {
      const f = i.files?.[0];
      if (!f) return res(null);
      f.text().then(res);
    };
    i.click();
  });
}

export function Ajustes({ verGaleria }: { verGaleria: () => void }) {
  const a = ajustes.value;
  const eq = equipo.value;
  const semana = semanaActual.value;
  const [fecha, setFecha] = useState(a.fechaInicio ?? '');
  const enDescarga = descargas.value.includes(semana);

  const setEquipo = (k: 'mangoKg' | 'barraKg' | 'discos' | 'discoKg', v: number) => guardar('ajustes', { ...ajustes.value, [k]: v });

  const importar = async () => {
    const t = await leerArchivo();
    if (!t) return;
    if (!(await confirmar('Importar reemplaza TODOS los datos de este teléfono por los del archivo. ¿Continuar?', 'Sí, importar'))) return;
    try {
      await importarTodo(t);
      recargarSesion();
      setFecha(ajustes.value.fechaInicio ?? '');
      toast('Datos importados.');
    } catch (e) {
      toast('Error: ' + (e as Error).message, 5000);
    }
  };

  const cargarRutina = async () => {
    const t = await leerArchivo();
    if (!t) return;
    try {
      const r = JSON.parse(t) as Rutina;
      if (!r.dias || !r.ejercicios || !r.calentamiento) throw new Error('Faltan "dias", "ejercicios" o "calentamiento".');
      await guardar('rutinaPersonal', r);
      toast('Rutina personalizada cargada.');
    } catch (e) {
      toast('Rutina no válida: ' + (e as Error).message, 5000);
    }
  };

  const descargarRutina = () => {
    const blob = new Blob([JSON.stringify(rutinaPersonal.value ?? rutinaOriginal, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const el = document.createElement('a');
    el.href = url; el.download = 'rutina.json'; el.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <div class="contenido">
      <h1>Ajustes</h1>

      <div class="tarjeta">
        <h2>Programa</h2>
        <label class="campo-tit">Fecha de inicio</label>
        <input type="date" value={fecha} onInput={e => setFecha((e.target as HTMLInputElement).value)} />
        <button class="btn primario" disabled={!fecha || fecha === a.fechaInicio} onClick={() => { void guardar('ajustes', { ...ajustes.value, fechaInicio: fecha }); toast('Fecha guardada.'); }}>
          Guardar fecha
        </button>
        {semana > 0 && <div class="suave">Estás en la semana {semana}.</div>}
        <button class={`btn ${enDescarga ? '' : 'aviso'}`} disabled={semana < 1} onClick={() => {
          void guardar('descargas', enDescarga ? descargas.value.filter(x => x !== semana) : [...descargas.value, semana]);
        }}>
          {enDescarga ? 'Quitar descarga de esta semana' : 'Marcar esta semana como descarga'}
        </button>
        {descargas.value.length > 0 && <div class="chico suave">Semanas de descarga: {[...descargas.value].sort((x, y) => x - y).join(', ')}</div>}
      </div>

      <div class="tarjeta">
        <h2>Equipo</h2>
        <div class="chico suave">Con esto la app calcula los pesos posibles y cómo poner los discos.</div>
        <label class="campo-tit">Barra vacía</label>
        <Stepper valor={eq.barraKg} onCambio={v => setEquipo('barraKg', v)} paso={0.5} unidad="kg" />
        <label class="campo-tit">Mango de mancuerna (sin discos)</label>
        <Stepper valor={eq.mangoKg} onCambio={v => setEquipo('mangoKg', v)} paso={0.5} unidad="kg" />
        <label class="campo-tit">Número de discos</label>
        <Stepper valor={eq.discos} onCambio={v => setEquipo('discos', Math.max(0, Math.round(v)))} unidad="discos" />
        <label class="campo-tit">Peso de cada disco</label>
        <Stepper valor={eq.discoKg} onCambio={v => setEquipo('discoKg', v)} paso={0.5} unidad="kg" />
      </div>

      <button class="btn grande" onClick={verGaleria}>🏃 Ver todas las animaciones</button>

      <div class="tarjeta">
        <h2>Avisos</h2>
        <button class="btn" onClick={() => avisoFin()}>🔔 Probar sonido y vibración</button>
        <div class="chico suave">Pantalla encendida durante la sesión: {wakeSoportado() ? 'disponible' : 'no disponible en este navegador'}.</div>
      </div>

      <ClaveApi />

      <div class="tarjeta">
        <h2>Mis datos</h2>
        <div class="chico suave">Todo se guarda solo en este teléfono. Haz un respaldo de vez en cuando.</div>
        <button class="btn primario" onClick={() => descargarRespaldo().then(() => toast('Respaldo descargado.'))}>⬇ Exportar todo (JSON)</button>
        <button class="btn" onClick={importar}>⬆ Importar respaldo (JSON)</button>
      </div>

      <div class="tarjeta">
        <h2>Rutina</h2>
        <div class="chico suave">{rutinaPersonal.value ? 'Usando una rutina personalizada.' : 'Usando la rutina original.'}</div>
        <button class="btn" onClick={descargarRutina}>⬇ Descargar rutina.json para editar</button>
        <button class="btn" onClick={cargarRutina}>⬆ Cargar rutina editada</button>
        {rutinaPersonal.value && (
          <button class="btn peligro" onClick={async () => { if (await confirmar('¿Volver a la rutina original?', 'Sí, volver')) void guardar('rutinaPersonal', null); }}>Volver a la rutina original</button>
        )}
      </div>

      <div class="chico suave" style="text-align:center">Entreno en casa · fase 3</div>
    </div>
  );
}

function ClaveApi() {
  const actual = apiKey.value;
  const [texto, setTexto] = useState('');
  const [ver, setVer] = useState(false);
  const guardarla = () => {
    const k = texto.trim();
    if (!k.startsWith('sk-ant-')) { toast('Esa clave no parece de Anthropic (empieza con "sk-ant-").', 4000); return; }
    void guardar('apiKey', k);
    setTexto('');
    toast('API key guardada en este teléfono.');
  };
  return (
    <div class="tarjeta">
      <h2>Fotos de comida</h2>
      <div class="chico suave">
        Para analizar fotos se usa Claude con tu propia API key de Anthropic (cada análisis cuesta unos pocos centavos de dólar).
        La clave se guarda solo en este teléfono y nunca entra en los respaldos. Sin clave, puedes registrar comidas a mano.
      </div>
      {actual ? (
        <>
          <div class="fila entre">
            <span class="etiqueta verde">Clave guardada</span>
            <span class="chico suave">{ver ? actual : `${actual.slice(0, 10)}…${actual.slice(-4)}`}</span>
          </div>
          <button class="btn chico" onClick={() => setVer(!ver)}>{ver ? 'Ocultar' : 'Mostrar'}</button>
          <button class="btn peligro" onClick={async () => {
            if (await confirmar('¿Borrar la API key de este teléfono?', 'Sí, borrar')) { void guardar('apiKey', null); toast('Clave borrada.'); }
          }}>Borrar clave</button>
        </>
      ) : (
        <>
          <label class="campo-tit">API key</label>
          <input type="password" autoComplete="off" placeholder="sk-ant-…" value={texto} onInput={e => setTexto((e.target as HTMLInputElement).value)} />
          <button class="btn primario" disabled={!texto.trim()} onClick={guardarla}>Guardar clave</button>
          <div class="chico suave">La consigues en console.anthropic.com → API keys.</div>
        </>
      )}
    </div>
  );
}
