import { useState } from 'preact/hooks';
import { animaciones } from '../lib/animaciones';
import { resolver } from '../lib/esqueleto';
import { rutina } from '../lib/store';
import { Dibujo, Figura } from '../components/Figura';

/** Todas las animaciones, para revisarlas y aprender los ejercicios antes de entrenar. */
export function Galeria({ volver }: { volver: () => void }) {
  const [poses, setPoses] = useState(false);
  const r = rutina.value;
  const nombres: Record<string, string> = {};
  for (const [id, e] of Object.entries(r.ejercicios)) nombres[id] = e.nombre;
  const guiados = [...r.calentamiento, ...r.movilidadCadera, ...Object.values(r.bandas).flat()];
  for (const it of guiados) if (it.anim && !nombres[it.anim]) nombres[it.anim] = it.nombre;

  return (
    <div class="contenido">
      <div class="fila entre">
        <h1>Animaciones</h1>
        <button class="btn chico" onClick={volver}>← Volver</button>
      </div>
      <button class={`btn chico ${poses ? 'primario' : ''}`} onClick={() => setPoses(!poses)}>
        {poses ? 'Ver en movimiento' : 'Ver posiciones clave'}
      </button>
      <div class="galeria">
        {Object.keys(animaciones).map(id => {
          const an = resolver(id, animaciones);
          return (
            <div key={id} class="tarjeta" style={poses ? 'grid-column:1 / -1' : ''}>
              {poses && an ? (
                <div class="fila">
                  {an.keys.map((_, i) => (
                    <div key={i} class="figura crece"><Dibujo an={an} seg={(an.dur * i) / an.keys.length} /></div>
                  ))}
                </div>
              ) : (
                <Figura id={id} />
              )}
              <div class="chico" style="font-weight:650">{nombres[id] ?? id}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
