import { useEffect, useState } from 'preact/hooks';
import { ajustes, bloqueosDolor, descargas, esDescarga, guardar, hoy, rutina, semanaActual } from '../lib/store';
import { armarSesion, textoObjetivo } from '../lib/programa';
import { diaSemana, fechaLarga, LETRA_DIA, NOMBRE_DIA } from '../lib/fechas';
import { descartarSesion, iniciarSesion, reiniciarSesion, sesion } from '../lib/sesionActiva';
import { activarAudio } from '../lib/aviso';
import { avisoDescarga, type AvisoDescarga } from '../lib/progresion';
import { db } from '../lib/db';
import { confirmar } from '../components/comunes';

export function Hoy({ abrirSesion }: { abrirSesion: () => void }) {
  const r = rutina.value;
  const semana = semanaActual.value;
  const diaHoy = diaSemana(hoy.value);
  const [diaSel, setDiaSel] = useState<string>(String(diaHoy <= 5 ? diaHoy : 0));
  const [aviso, setAviso] = useState<AvisoDescarga | undefined>();
  const [fechaIni, setFechaIni] = useState(hoy.value);
  const descarga = esDescarga(semana);

  useEffect(() => {
    db.sesiones.toArray().then(ss => setAviso(avisoDescarga(semana, descargas.value, ss, r)));
  }, [semana, descargas.value, r]);

  if (!ajustes.value.fechaInicio) {
    return (
      <div class="contenido">
        <h1>¡Bienvenido!</h1>
        <div class="tarjeta">
          <h2>¿Cuándo empieza tu programa?</h2>
          <p class="suave">Con esta fecha la app calcula en qué semana estás y aplica las reglas de cada semana. Lo ideal es un lunes.</p>
          <input type="date" value={fechaIni} onInput={e => setFechaIni((e.target as HTMLInputElement).value)} />
          <button class="btn grande primario" onClick={() => guardar('ajustes', { ...ajustes.value, fechaInicio: fechaIni })}>Guardar fecha de inicio</button>
        </div>
      </div>
    );
  }

  if (semana === 0) {
    return (
      <div class="contenido">
        <h1>Todavía no empieza</h1>
        <div class="tarjeta"><p>Tu programa empieza el {fechaLarga(ajustes.value.fechaInicio)}. Puedes cambiar la fecha en Ajustes.</p></div>
      </div>
    );
  }

  const activa = sesion.value;
  const dia = r.dias[diaSel];
  const bloqueadosSemana = bloqueosDolor.value[String(semana)] ?? [];
  const bloques = dia ? armarSesion(r, diaSel, { semana, descarga, bloqueadosDolor: bloqueadosSemana }) : [];
  const reglaSem = r.semanas[String(semana)];

  const empezar = () => {
    activarAudio();
    iniciarSesion({ fecha: hoy.value, dia: diaSel, semana, descarga, bloqueadosInicio: bloqueadosSemana });
    abrirSesion();
  };

  return (
    <div class="contenido">
      <div>
        <div class="suave chico" style="text-transform:capitalize">{fechaLarga(hoy.value)}</div>
        <h1>Semana {semana}{descarga ? ' · Descarga' : ''}</h1>
      </div>

      {activa && (
        <div class="tarjeta verde">
          <h3>Tienes una sesión en curso</h3>
          <div class="suave">
            {NOMBRE_DIA[Number(activa.dia)]}: {r.dias[activa.dia]?.nombre} · {Object.keys(activa.registros).length} series registradas
          </div>
          <button class="btn grande primario" onClick={() => { activarAudio(); abrirSesion(); }}>▶ Continuar sesión</button>
          <div class="fila">
            <button class="btn aviso crece" onClick={async () => {
              if (!(await confirmar('¿Reiniciar la sesión? Se borran las series y casillas de hoy y el cronómetro vuelve a cero.', 'Sí, reiniciar'))) return;
              activarAudio();
              reiniciarSesion(hoy.value);
              abrirSesion();
            }}>↺ Reiniciar</button>
            <button class="btn peligro crece" onClick={async () => {
              if (await confirmar('¿Descartar la sesión sin guardar? Se pierden las series de hoy.', 'Sí, descartar')) descartarSesion();
            }}>🗑 Descartar</button>
          </div>
        </div>
      )}

      {reglaSem && !descarga && <div class="tarjeta amarilla"><div>{reglaSem.nota}</div></div>}
      {descarga && <div class="tarjeta amarilla"><div>{r.descarga.nota}</div></div>}

      {aviso && !descarga && (
        <div class={`tarjeta ${aviso.nivel === 'toca' ? 'roja' : 'amarilla'}`}>
          <div>{aviso.texto}</div>
          <button class="btn aviso" onClick={() => guardar('descargas', [...descargas.value, semana])}>Hacer esta semana de descarga</button>
        </div>
      )}

      <div class="fila envolver">
        {[1, 2, 3, 4, 5].map(d => (
          <button key={d} class={`chip ${String(d) === diaSel ? 'activo' : ''} ${d === diaHoy ? 'hoy' : ''}`} onClick={() => setDiaSel(String(d))} aria-label={NOMBRE_DIA[d]}>
            {LETRA_DIA[d]}
          </button>
        ))}
      </div>

      {!dia ? (
        <div class="tarjeta">
          <h2>Hoy es descanso</h2>
          <p class="suave">Recupera, camina y come bien. Si te saltaste una sesión, elige el día arriba.</p>
        </div>
      ) : (
        <>
          <div class="tarjeta">
            <div class="fila entre">
              <h2>{NOMBRE_DIA[Number(diaSel)]}: {dia.nombre}</h2>
            </div>
            {dia.nota && <div class="suave">{dia.nota}</div>}
            <ul class="lista">
              <li><span class="etiqueta">Calentamiento</span><span class="suave">6-8 min</span></li>
              {bloques.map(b => (
                <li key={b.key} style={b.bloqueado ? 'opacity:.5' : ''}>
                  {b.grupo && <span class="etiqueta azul">{b.grupo}</span>}
                  <div class="crece">
                    <div style="font-weight:650">{b.ejercicio.nombre}{b.opcional ? ' (opcional)' : ''}</div>
                    {b.bloqueado ? (
                      <div class="chico suave">🔒 {b.bloqueado}</div>
                    ) : (
                      <div class="chico suave">
                        {textoObjetivo(b)}
                        {b.rir ? ` · RIR ${b.rir}` : ''}
                        {b.tipo === 'series' ? ` · desc. ${b.descanso} s` : ''}
                        {b.ejercicio.nuncaFallo ? ' · nunca al fallo' : ''}
                      </div>
                    )}
                    {!b.bloqueado && b.notas.map(n => <div key={n} class="chico" style="color:var(--amarillo)">{n}</div>)}
                  </div>
                </li>
              ))}
              {dia.movilidad && <li><span class="etiqueta">Movilidad de cadera</span><span class="suave">5 min</span></li>}
            </ul>
          </div>
          {!activa && <button class="btn grande primario" onClick={empezar}>▶ Empezar sesión</button>}
        </>
      )}
    </div>
  );
}
