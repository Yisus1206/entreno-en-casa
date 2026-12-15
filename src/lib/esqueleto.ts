/**
 * Sistema de animación por esqueleto.
 *
 * Una figura tiene cadera, torso, cabeza, 2 brazos y 2 piernas. Cada pose dice dónde está la
 * cadera (x, y), hacia dónde apunta el torso (t, en grados) y cómo están brazos y piernas:
 *  - por ángulos:  a1: [brazo, antebrazo]   l1: [muslo, pierna]
 *  - o por destino: m1: [x, y] (mano)       p1: [x, y] (tobillo)  -> se resuelve con cinemática inversa.
 * Los ángulos son absolutos: 0 = derecha, 90 = abajo, 180 = izquierda, -90 = arriba.
 * Lienzo de 200 x 130; el piso está en y = 120.
 * "1" es el lado cercano (o izquierdo en vista de frente) y "2" el lejano (o derecho).
 *
 * Una animación es una lista de poses clave; el motor pasa de una a otra en bucle con suavizado.
 */

export type Vec = [number, number];

export interface Pose {
  x: number;
  y: number;
  /** ángulo del torso, de la cadera hacia los hombros */
  t: number;
  /** giro de la cabeza respecto del torso */
  c?: number;
  /** curvatura de la espalda (+ hacia abajo, - arqueada hacia arriba) */
  cv?: number;
  a1?: [number, number]; a2?: [number, number];
  m1?: Vec; m2?: Vec;
  l1?: [number, number]; l2?: [number, number];
  p1?: Vec; p2?: Vec;
  /** ángulo del pie */
  f1?: number; f2?: number;
  /** escala del brazo o antebrazo (acortar = apunta hacia la cámara) */
  ea1?: number; ea2?: number; ef1?: number; ef2?: number;
  ep1?: number; ep2?: number;
  /** hacia dónde se dobla codo (bm) o rodilla (bp): 1 o -1 */
  bm1?: number; bm2?: number; bp1?: number; bp2?: number;
  /** valor libre para accesorios (ej.: soga) */
  u?: number;
}

export type Prop =
  | { t: 'banca'; x: number; w: number; y?: number; respaldo?: { x: number; y: number; ang: number; len: number } }
  | { t: 'pared'; x: number }
  | { t: 'escalon'; x: number; w: number; h: number }
  | { t: 'predicador'; de: Vec; a: Vec }
  | { t: 'anclaje'; p: Vec }
  | { t: 'mancuerna'; en: string }
  | { t: 'barra'; en: string; dx?: number; dy?: number }
  | { t: 'rueda'; en: string }
  | { t: 'banda'; de: Vec | string; a: string }
  | { t: 'maquina'; pivote: string; en: string }
  | { t: 'soga' };

export interface Animacion {
  como?: string;
  vista?: 'lado' | 'frente';
  dur?: number;
  props?: Prop[];
  base?: Partial<Pose>;
  keys?: Partial<Pose>[];
}

export const L = { torso: 34, cuello: 11, cabeza: 7.5, brazo: 18, antebrazo: 17, muslo: 25, pierna: 24, pie: 9 };
export const PISO = 120;

const rad = (g: number) => (g * Math.PI) / 180;
const dir = (g: number): Vec => [Math.cos(rad(g)), Math.sin(rad(g))];
const sum = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k];

/** Cinemática inversa de 2 segmentos: devuelve articulación media y extremo. */
export function ik(raiz: Vec, destino: Vec, l1: number, l2: number, doblez: number): [Vec, Vec] {
  const dx = destino[0] - raiz[0], dy = destino[1] - raiz[1];
  const d = Math.min(Math.max(Math.hypot(dx, dy), Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
  const base = Math.atan2(dy, dx);
  const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const ang = base + doblez * a;
  const medio: Vec = [raiz[0] + l1 * Math.cos(ang), raiz[1] + l1 * Math.sin(ang)];
  const vx = destino[0] - medio[0], vy = destino[1] - medio[1];
  const n = Math.hypot(vx, vy) || 1;
  return [medio, [medio[0] + (vx / n) * l2, medio[1] + (vy / n) * l2]];
}

export interface Esqueleto {
  puntos: Record<string, Vec>;
  /** punto de control de la espalda (curva) */
  espalda: Vec;
}

export function calcular(p: Pose, vista: 'lado' | 'frente' = 'lado'): Esqueleto {
  const cad: Vec = [p.x, p.y];
  const hombro = sum(cad, dir(p.t), L.torso);
  const medio = sum(cad, dir(p.t), L.torso / 2);
  const espalda = sum(medio, dir(p.t + 90), p.cv ?? 0);
  const cab = sum(hombro, dir(p.t + (p.c ?? 0)), L.cuello);
  const frente = vista === 'frente';
  const s1 = frente ? sum(hombro, dir(p.t - 90), 9) : hombro;
  const s2 = frente ? sum(hombro, dir(p.t + 90), 9) : hombro;
  const h1 = frente ? sum(cad, dir(p.t - 90), 6) : cad;
  const h2 = frente ? sum(cad, dir(p.t + 90), 6) : cad;
  const pts: Record<string, Vec> = { cad, hombro, cab, s1, s2, h1, h2 };

  for (const i of [1, 2] as const) {
    const s = i === 1 ? s1 : s2;
    const ea = (i === 1 ? p.ea1 : p.ea2) ?? 1;
    const ef = (i === 1 ? p.ef1 : p.ef2) ?? 1;
    const lb = L.brazo * ea, la = L.antebrazo * ea * ef;
    const ang = i === 1 ? p.a1 : p.a2;
    const m = (i === 1 ? p.m1 : p.m2) ?? (i === 2 ? p.m1 : undefined);
    let codo: Vec, mano: Vec;
    if (ang) {
      codo = sum(s, dir(ang[0]), lb);
      mano = sum(codo, dir(ang[1]), la);
    } else if (m) {
      [codo, mano] = ik(s, m, lb, la, (i === 1 ? p.bm1 : p.bm2) ?? 1);
    } else {
      codo = sum(s, [0, 1], lb);
      mano = sum(codo, [0, 1], la);
    }
    pts['e' + i] = codo;
    pts['m' + i] = mano;
  }

  for (const i of [1, 2] as const) {
    const h = i === 1 ? h1 : h2;
    const ep = (i === 1 ? p.ep1 : p.ep2) ?? 1;
    const lm = L.muslo * ep, lp = L.pierna * ep;
    const ang = i === 1 ? p.l1 : p.l2;
    const pd = (i === 1 ? p.p1 : p.p2) ?? (i === 2 ? p.p1 : undefined);
    let rod: Vec, tob: Vec;
    if (ang) {
      rod = sum(h, dir(ang[0]), lm);
      tob = sum(rod, dir(ang[1]), lp);
    } else if (pd) {
      [rod, tob] = ik(h, pd, lm, lp, (i === 1 ? p.bp1 : p.bp2) ?? (frente ? (i === 1 ? 1 : -1) : -1));
    } else {
      rod = sum(h, [0, 1], lm);
      tob = sum(rod, [0, 1], lp);
    }
    const fang = (i === 1 ? p.f1 : p.f2) ?? (frente ? (i === 1 ? 180 : 0) : 0);
    pts['r' + i] = rod;
    pts['t' + i] = tob;
    pts['pt' + i] = sum(tob, dir(fang), frente ? 4 : L.pie);
  }

  // En vista de lado, el lado lejano se corre un poco para dar profundidad.
  if (!frente) {
    for (const k of ['e2', 'm2', 'r2', 't2', 'pt2']) pts[k] = sum(pts[k], [2.5, -1.5]);
  }
  return { puntos: pts, espalda };
}

// ---------- Interpolación ----------
const NO_INTERP = new Set(['bm1', 'bm2', 'bp1', 'bp2']);

export function interpolar(a: Partial<Pose>, b: Partial<Pose>, f: number): Partial<Pose> {
  const r: Record<string, unknown> = {};
  const claves = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of claves) {
    const va = (a as Record<string, unknown>)[k], vb = (b as Record<string, unknown>)[k];
    if (NO_INTERP.has(k) || va === undefined || vb === undefined) { r[k] = va ?? vb; continue; }
    if (typeof va === 'number' && typeof vb === 'number') r[k] = va + (vb - va) * f;
    else if (Array.isArray(va) && Array.isArray(vb)) r[k] = va.map((x: number, i: number) => x + ((vb[i] as number) - x) * f);
    else r[k] = va;
  }
  return r;
}

const suave = (f: number) => 0.5 - 0.5 * Math.cos(Math.PI * f);

export interface AnimResuelta { vista: 'lado' | 'frente'; dur: number; props: Prop[]; keys: Pose[] }

/** Une una animación con la que copia ("como") y completa cada pose clave con la base. */
export function resolver(id: string, todas: Record<string, Animacion>, prof = 0): AnimResuelta | null {
  const a = todas[id];
  if (!a || prof > 5) return null;
  let padre: AnimResuelta | null = null;
  if (a.como) padre = resolver(a.como, todas, prof + 1);
  const baseDef: Pose = { x: 100, y: 71, t: -90 };
  const base = { ...baseDef, ...(padre?.keys[0] ?? {}), ...(a.base ?? {}) } as Pose;
  if (padre && !a.keys) {
    return {
      vista: a.vista ?? padre.vista,
      dur: a.dur ?? padre.dur,
      props: a.props ?? padre.props,
      keys: a.base ? padre.keys.map(k => ({ ...k, ...a.base })) : padre.keys
    };
  }
  const keys = (a.keys?.length ? a.keys : [{}]).map(k => ({ ...base, ...k }) as Pose);
  return { vista: a.vista ?? padre?.vista ?? 'lado', dur: a.dur ?? padre?.dur ?? 3, props: a.props ?? padre?.props ?? [], keys };
}

/** Pose en el instante `seg` (en bucle) y fase 0..1 del ciclo. */
export function poseEn(an: AnimResuelta, seg: number): { pose: Pose; fase: number } {
  const n = an.keys.length;
  const fase = ((seg % an.dur) + an.dur) % an.dur / an.dur;
  if (n === 1) return { pose: an.keys[0], fase };
  const pos = fase * n;
  const i = Math.floor(pos);
  const f = suave(pos - i);
  return { pose: interpolar(an.keys[i], an.keys[(i + 1) % n], f) as Pose, fase };
}
