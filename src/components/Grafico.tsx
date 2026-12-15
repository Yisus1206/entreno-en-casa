import { useState } from 'preact/hooks';

export interface Punto { etiqueta: string; valor: number; detalle?: string }

const ANCHO = 340, ALTO = 160, IZQ = 40, DER = 14, ARR = 22, ABA = 24;

const fmt = (n: number, dec: number) => n.toLocaleString('es', { maximumFractionDigits: dec });

function marcasEje(min: number, max: number): number[] {
  if (min === max) { min -= 1; max += 1; }
  const crudo = (max - min) / 3;
  const pot = 10 ** Math.floor(Math.log10(crudo));
  const paso = [1, 2, 2.5, 5, 10].map(f => f * pot).find(p => p >= crudo) ?? crudo;
  const desde = Math.floor(min / paso) * paso;
  const hasta = Math.ceil(max / paso) * paso;
  const out: number[] = [];
  for (let v = desde; v <= hasta + paso / 2; v += paso) out.push(+v.toFixed(6));
  return out;
}

/** Gráfico de una sola línea. Toca un punto para ver su valor. */
export function GraficoLinea({ puntos, unidad, decimales = 1, titulo }: { puntos: Punto[]; unidad: string; decimales?: number; titulo: string }) {
  const [sel, setSel] = useState<number | null>(null);
  if (puntos.length === 0) return <div class="chico suave">Sin datos todavía.</div>;

  const vals = puntos.map(p => p.valor);
  const ticks = marcasEje(Math.min(...vals), Math.max(...vals));
  const yMin = ticks[0], yMax = ticks[ticks.length - 1];
  const x = (i: number) => (puntos.length === 1 ? (IZQ + ANCHO - DER) / 2 : IZQ + (i * (ANCHO - IZQ - DER)) / (puntos.length - 1));
  const y = (v: number) => ARR + ((yMax - v) * (ALTO - ARR - ABA)) / (yMax - yMin || 1);
  const ruta = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`).join(' ');
  const cadaN = Math.ceil(puntos.length / 7);
  const ultimo = puntos.length - 1;
  const activo = sel ?? ultimo;

  return (
    <figure class="grafico" style="margin:0">
      <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" aria-label={`${titulo}: ${puntos.map(p => `${p.etiqueta} ${fmt(p.valor, decimales)} ${unidad}`).join(', ')}`}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={IZQ} x2={ANCHO - DER} y1={y(t)} y2={y(t)} class="g-rejilla" />
            <text x={IZQ - 6} y={y(t) + 4} text-anchor="end" class="g-texto">{fmt(t, decimales)}</text>
          </g>
        ))}
        {puntos.map((p, i) => (i % cadaN === 0 || i === ultimo) && (
          <text key={'e' + i} x={x(i)} y={ALTO - 6} text-anchor="middle" class="g-texto">{p.etiqueta}</text>
        ))}
        {puntos.length > 1 && <path d={ruta} class="g-linea" />}
        {sel != null && <line x1={x(sel)} x2={x(sel)} y1={ARR - 4} y2={ALTO - ABA} class="g-guia" />}
        {puntos.map((p, i) => (
          <circle key={'c' + i} cx={x(i)} cy={y(p.valor)} r={i === activo ? 5 : 4} class="g-punto" />
        ))}
        {(() => {
          // La etiqueta va del lado contrario a la línea para no taparla.
          const px = x(activo), py = y(puntos[activo].valor);
          const ancla = puntos.length === 1 ? 'middle' : activo === 0 ? 'start' : 'end';
          const dx = ancla === 'start' ? 8 : ancla === 'end' ? -8 : 0;
          const vecino = puntos[activo === 0 ? 1 : activo - 1];
          const lineaArriba = vecino != null && y(vecino.valor) < py;
          const ty = lineaArriba ? Math.min(py + 18, ALTO - ABA - 2) : Math.max(py - 10, 12);
          return (
            <text x={px + dx} y={ty} text-anchor={ancla} class="g-valor" paint-order="stroke" stroke="var(--panel)" stroke-width="4">
              {fmt(puntos[activo].valor, decimales)} {unidad}
            </text>
          );
        })()}
        {puntos.map((_, i) => {
          const ancho = (ANCHO - IZQ - DER) / Math.max(1, puntos.length - 1);
          return <rect key={'h' + i} x={x(i) - ancho / 2} y={0} width={ancho} height={ALTO} fill="transparent"
            onClick={() => setSel(sel === i ? null : i)} onMouseEnter={() => setSel(i)} onMouseLeave={() => setSel(null)} />;
        })}
      </svg>
      {sel != null && puntos[sel].detalle && <figcaption class="chico suave">{puntos[sel].etiqueta}: {puntos[sel].detalle}</figcaption>}
      <details class="chico">
        <summary class="suave">Ver tabla</summary>
        <table class="tabla">
          <tbody>
            {[...puntos].reverse().map(p => (
              <tr key={p.etiqueta}><td>{p.etiqueta}</td><td>{fmt(p.valor, decimales)} {unidad}</td><td class="suave">{p.detalle ?? ''}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
