import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { avisoFin, pitido } from '../lib/aviso';
import { mmss } from '../lib/fechas';
import { Figura } from './Figura';

/** Hora actual que se refresca cada `ms`. */
export function useAhora(ms = 250): number {
  const [t, setT] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return t;
}

export const toastMsg = signal<string | null>(null);
let toastId: ReturnType<typeof setTimeout> | undefined;
export function toast(msg: string, ms = 2800) {
  toastMsg.value = msg;
  clearTimeout(toastId);
  toastId = setTimeout(() => (toastMsg.value = null), ms);
}
export function Toast() {
  return toastMsg.value ? <div class="toast" role="status">{toastMsg.value}</div> : null;
}

// ---- Confirmación propia (los diálogos del navegador pueden estar bloqueados) ----
interface Pregunta { texto: string; si: string; peligro: boolean; resolver: (v: boolean) => void }
const pregunta = signal<Pregunta | null>(null);

/** Muestra una ventana de confirmación dentro de la app. Devuelve true si el usuario acepta. */
export function confirmar(texto: string, si = 'Sí, continuar', peligro = true): Promise<boolean> {
  return new Promise(resolver => {
    pregunta.value?.resolver(false);
    pregunta.value = { texto, si, peligro, resolver };
  });
}

export function Confirmacion() {
  const p = pregunta.value;
  if (!p) return null;
  const responder = (v: boolean) => { pregunta.value = null; p.resolver(v); };
  return (
    <div class="hoja-fondo" style="z-index:60" onClick={() => responder(false)}>
      <div class="hoja" role="alertdialog" onClick={e => e.stopPropagation()}>
        <div style="font-size:1.1rem;font-weight:650">{p.texto}</div>
        <button class={`btn grande ${p.peligro ? 'peligro' : 'primario'}`} onClick={() => responder(true)}>{p.si}</button>
        <button class="btn grande" onClick={() => responder(false)}>Cancelar</button>
      </div>
    </div>
  );
}

export function Check({ hecho, onClick, children, figura }: { hecho: boolean; onClick: () => void; children: preact.ComponentChildren; figura?: string }) {
  return (
    <button class={`check ${hecho ? 'hecho' : ''}`} onClick={onClick}>
      <span class="caja">{hecho ? '✓' : ''}</span>
      <span class="txt crece">{children}</span>
      {figura && <Figura id={figura} chica />}
    </button>
  );
}

export function Stepper({ valor, onCambio, paso = 1, min = 0, unidad, opciones }: {
  valor: number | undefined; onCambio: (v: number) => void; paso?: number; min?: number; unidad?: string; opciones?: number[];
}) {
  const v = valor ?? 0;
  const bajar = () => {
    if (opciones?.length) {
      const menor = [...opciones].reverse().find(o => o < v - 0.01);
      onCambio(menor ?? opciones[0]);
    } else onCambio(Math.max(min, +(v - paso).toFixed(2)));
  };
  const subir = () => {
    if (opciones?.length) {
      const mayor = opciones.find(o => o > v + 0.01);
      onCambio(mayor ?? opciones[opciones.length - 1]);
    } else onCambio(+(v + paso).toFixed(2));
  };
  return (
    <div class="stepper">
      <button onClick={bajar} aria-label="Menos">−</button>
      <div class="valor">
        <input type="number" inputMode="decimal" value={valor ?? ''} onInput={e => {
          const n = parseFloat((e.target as HTMLInputElement).value);
          if (!isNaN(n)) onCambio(n);
        }} />
        {unidad && <small>{unidad}</small>}
      </div>
      <button onClick={subir} aria-label="Más">+</button>
    </div>
  );
}

/** Cuenta regresiva con pitidos 3-2-1 y aviso final. */
export function CuentaRegresiva({ segundos, etiqueta = 'Iniciar' }: { segundos: number; etiqueta?: string }) {
  const [fin, setFin] = useState<number | null>(null);
  const ahora = useAhora(200);
  const ultimo = useRef(-1);
  const resta = fin ? Math.ceil((fin - ahora) / 1000) : segundos;
  useEffect(() => {
    if (!fin) return;
    if (resta !== ultimo.current) {
      ultimo.current = resta;
      if (resta <= 0) { avisoFin(); setFin(null); }
      else if (resta <= 3) pitido();
    }
  }, [resta, fin]);
  if (!fin) {
    return <button class="btn chico" onClick={e => { e.stopPropagation(); setFin(Date.now() + segundos * 1000); }}>⏱ {etiqueta} {mmss(segundos)}</button>;
  }
  return <button class="btn chico primario reloj" onClick={e => { e.stopPropagation(); setFin(null); }}>{mmss(resta)} ✕</button>;
}

/** Cronómetro hacia arriba para ejercicios por tiempo. Avisa al llegar al mínimo y al máximo. */
export function CronometroTiempo({ rango, onTerminar }: { rango: [number, number]; onTerminar: (seg: number) => void }) {
  const [inicio, setInicio] = useState<number | null>(null);
  const ahora = useAhora(200);
  const avisos = useRef<Set<number>>(new Set());
  const seg = inicio ? Math.floor((ahora - inicio) / 1000) : 0;
  useEffect(() => {
    if (!inicio) return;
    for (const m of rango) {
      if (seg >= m && !avisos.current.has(m)) { avisos.current.add(m); avisoFin(); }
    }
  }, [seg, inicio]);
  if (!inicio) {
    return <button class="btn grande" onClick={() => { avisos.current = new Set(); setInicio(Date.now()); }}>⏱ Iniciar cronómetro ({rango[0]}-{rango[1]} s)</button>;
  }
  const estado = seg >= rango[1] ? 'Tope alcanzado' : seg >= rango[0] ? 'En rango' : `Mínimo ${rango[0]} s`;
  return (
    <div class="col">
      <div class={`temporizador ${seg >= rango[0] ? 'trabajo' : ''}`}>{mmss(seg)}</div>
      <div class="suave" style="text-align:center">{estado}</div>
      <button class="btn grande primario" onClick={() => { setInicio(null); onTerminar(seg); }}>Detener y usar {seg} s</button>
    </div>
  );
}
