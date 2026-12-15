import { useEffect, useMemo, useState } from 'preact/hooks';
import { calcular, L, PISO, poseEn, resolver, type AnimResuelta, type Prop, type Vec } from '../lib/esqueleto';
import { animaciones } from '../lib/animaciones';

// ---- Un solo reloj para todas las figuras (≈30 cuadros por segundo) ----
const oyentes = new Set<(t: number) => void>();
let corriendo = false;
let ultimo = 0;
function bucle(ahora: number) {
  if (!oyentes.size) { corriendo = false; return; }
  if (ahora - ultimo > 32) {
    ultimo = ahora;
    for (const f of oyentes) f(ahora / 1000);
  }
  requestAnimationFrame(bucle);
}
function useReloj(activo: boolean): number {
  const [t, setT] = useState(performance.now() / 1000);
  useEffect(() => {
    if (!activo) return;
    oyentes.add(setT);
    if (!corriendo) { corriendo = true; requestAnimationFrame(bucle); }
    return () => { oyentes.delete(setT); };
  }, [activo]);
  return t;
}

const C = {
  cerca: '#3ddc97',
  lejos: '#1f8a5e',
  equipo: '#5d6978',
  peso: '#c9d1da',
  banda: '#ff9f43',
  piso: '#2b3441'
};

function punto(ref: Vec | string, pts: Record<string, Vec>): Vec {
  return typeof ref === 'string' ? (pts[ref] ?? [0, 0]) : ref;
}

function PropAtras({ p }: { p: Prop }) {
  switch (p.t) {
    case 'banca': {
      const y = p.y ?? 95;
      return (
        <g stroke={C.equipo} stroke-linecap="round">
          <line x1={p.x + 6} y1={y} x2={p.x + 6} y2={PISO} stroke-width="3" />
          <line x1={p.x + p.w - 6} y1={y} x2={p.x + p.w - 6} y2={PISO} stroke-width="3" />
          <line x1={p.x} y1={y + 2.5} x2={p.x + p.w} y2={y + 2.5} stroke-width="5" />
          {p.respaldo && (() => {
            const r = p.respaldo!;
            const fin: Vec = [r.x + r.len * Math.cos((r.ang * Math.PI) / 180), r.y + r.len * Math.sin((r.ang * Math.PI) / 180)];
            return <line x1={r.x} y1={r.y + 2.5} x2={fin[0]} y2={fin[1] + 2.5} stroke-width="5" />;
          })()}
        </g>
      );
    }
    case 'pared':
      return <rect x={p.x} y={0} width={6} height={PISO} fill={C.equipo} opacity="0.6" />;
    case 'escalon':
      return <rect x={p.x} y={PISO - p.h} width={p.w} height={p.h} rx="1.5" fill={C.equipo} />;
    case 'predicador':
      return (
        <g stroke={C.equipo} stroke-linecap="round">
          <line x1={p.de[0]} y1={p.de[1]} x2={p.a[0]} y2={p.a[1]} stroke-width="5" />
          <line x1={p.a[0]} y1={p.a[1]} x2={p.a[0]} y2={PISO} stroke-width="3" />
        </g>
      );
    case 'anclaje':
      return <circle cx={p.p[0]} cy={p.p[1]} r="2.5" fill={C.equipo} />;
    default:
      return null;
  }
}

function PropDelante({ p, pts, fase }: { p: Prop; pts: Record<string, Vec>; fase: number }) {
  switch (p.t) {
    case 'mancuerna': {
      const [x, y] = punto(p.en, pts);
      return <g><circle cx={x} cy={y} r="5.5" fill={C.peso} stroke="#0e1116" stroke-width="1.5" /><circle cx={x} cy={y} r="1.6" fill="#0e1116" /></g>;
    }
    case 'barra': {
      const [x, y] = punto(p.en, pts);
      const cx = x + (p.dx ?? 0), cy = y + (p.dy ?? 0);
      return <g><circle cx={cx} cy={cy} r="11" fill={C.peso} stroke="#0e1116" stroke-width="1.5" /><circle cx={cx} cy={cy} r="2.2" fill="#0e1116" /></g>;
    }
    case 'rueda': {
      const [x, y] = punto(p.en, pts);
      return <circle cx={x} cy={y + 1} r="6.5" fill="none" stroke={C.peso} stroke-width="3" />;
    }
    case 'banda': {
      const a = punto(p.de, pts), b = punto(p.a, pts);
      return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={C.banda} stroke-width="2" stroke-linecap="round" />;
    }
    case 'maquina': {
      const piv = punto(p.pivote, pts), en = punto(p.en, pts);
      return (
        <g stroke={C.equipo} stroke-linecap="round">
          <line x1={piv[0]} y1={piv[1]} x2={en[0]} y2={en[1]} stroke-width="2.5" />
          <circle cx={en[0]} cy={en[1]} r="4.5" fill={C.peso} stroke="none" />
        </g>
      );
    }
    case 'soga': {
      const m1 = pts.m1, m2 = pts.m2;
      const ang = Math.PI * 2 * fase - Math.PI / 2;
      const cx = (m1[0] + m2[0]) / 2 + 16 * Math.cos(ang);
      const cy = 64 + 72 * Math.sin(ang);
      return <path d={`M${m1[0]},${m1[1]} Q${cx},${cy} ${m2[0]},${m2[1]}`} fill="none" stroke={C.banda} stroke-width="1.8" />;
    }
    default:
      return null;
  }
}

function Linea({ a, b, color, w = 6 }: { a: Vec; b: Vec; color: string; w?: number }) {
  return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} stroke-width={w} stroke-linecap="round" />;
}

export function Dibujo({ an, seg }: { an: AnimResuelta; seg: number }) {
  const { pose, fase } = poseEn(an, seg);
  const { puntos: p, espalda } = calcular(pose, an.vista);
  const frente = an.vista === 'frente';
  const cLejos = frente ? C.cerca : C.lejos;
  const brazo = (i: 1 | 2, color: string) => (
    <g><Linea a={p['s' + i]} b={p['e' + i]} color={color} w={5.5} /><Linea a={p['e' + i]} b={p['m' + i]} color={color} w={5} /></g>
  );
  const pierna = (i: 1 | 2, color: string) => (
    <g>
      <Linea a={p['h' + i]} b={p['r' + i]} color={color} w={6.5} />
      <Linea a={p['r' + i]} b={p['t' + i]} color={color} w={6} />
      <Linea a={p['t' + i]} b={p['pt' + i]} color={color} w={4.5} />
    </g>
  );
  const atras = an.props.filter(x => ['banca', 'pared', 'escalon', 'predicador', 'anclaje'].includes(x.t));
  const delante = an.props.filter(x => !atras.includes(x));
  return (
    <svg viewBox="20 2 170 122" role="img">
      <line x1="0" y1={PISO + 1.5} x2="200" y2={PISO + 1.5} stroke={C.piso} stroke-width="3" />
      {atras.map((x, i) => <PropAtras key={i} p={x} />)}
      {brazo(2, cLejos)}
      {pierna(2, cLejos)}
      {frente && <Linea a={p.s1} b={p.s2} color={C.cerca} w={6} />}
      {frente && <Linea a={p.h1} b={p.h2} color={C.cerca} w={6} />}
      <path d={`M${p.cad[0]},${p.cad[1]} Q${espalda[0]},${espalda[1]} ${p.hombro[0]},${p.hombro[1]}`} fill="none" stroke={C.cerca} stroke-width="8" stroke-linecap="round" />
      <circle cx={p.cab[0]} cy={p.cab[1]} r={L.cabeza} fill={C.cerca} />
      {pierna(1, C.cerca)}
      {brazo(1, C.cerca)}
      {delante.map((x, i) => <PropDelante key={i} p={x} pts={p} fase={fase} />)}
    </svg>
  );
}

/** Figura animada de un ejercicio. Si no hay animación, no muestra nada. */
export function Figura({ id, chica = false }: { id?: string; chica?: boolean }) {
  const an = useMemo(() => (id ? resolver(id, animaciones) : null), [id]);
  const seg = useReloj(!!an);
  if (!an) return null;
  return (
    <div class={`figura ${chica ? 'chica' : ''}`} aria-hidden="true">
      <Dibujo an={an} seg={seg} />
    </div>
  );
}
