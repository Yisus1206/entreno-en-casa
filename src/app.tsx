import { useEffect, useState } from 'preact/hooks';
import { cargado, hoy } from './lib/store';
import { sesion } from './lib/sesionActiva';
import { hoyISO } from './lib/fechas';
import { Hoy } from './screens/Hoy';
import { Sesion } from './screens/Sesion';
import { Historial } from './screens/Historial';
import { Ajustes } from './screens/Ajustes';
import { Galeria } from './screens/Galeria';
import { Comidas } from './screens/Comidas';
import { Progreso } from './screens/Progreso';
import { Confirmacion, Toast } from './components/comunes';

type Vista = 'hoy' | 'comidas' | 'progreso' | 'historial' | 'ajustes' | 'sesion' | 'galeria';

export function App() {
  const [vista, setVista] = useState<Vista>('hoy');

  useEffect(() => {
    const f = () => { if (document.visibilityState === 'visible') hoy.value = hoyISO(); };
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);

  if (!cargado.value) return <div class="contenido suave">Cargando…</div>;

  if (vista === 'sesion' && sesion.value) {
    return (
      <div class="app" style="padding-bottom:0">
        <Sesion salir={() => setVista('hoy')} />
        <Toast />
        <Confirmacion />
      </div>
    );
  }

  const tabs: { id: Vista; ico: string; txt: string }[] = [
    { id: 'hoy', ico: '🏋', txt: 'Hoy' },
    { id: 'comidas', ico: '🍽', txt: 'Comidas' },
    { id: 'progreso', ico: '📈', txt: 'Progreso' },
    { id: 'historial', ico: '📋', txt: 'Historial' },
    { id: 'ajustes', ico: '⚙', txt: 'Ajustes' }
  ];

  return (
    <div class="app">
      {vista === 'hoy' && <Hoy abrirSesion={() => setVista('sesion')} />}
      {vista === 'comidas' && <Comidas />}
      {vista === 'progreso' && <Progreso />}
      {vista === 'historial' && <Historial />}
      {vista === 'ajustes' && <Ajustes verGaleria={() => setVista('galeria')} />}
      {vista === 'galeria' && <Galeria volver={() => setVista('ajustes')} />}
      <nav class="nav">
        <div class="nav-int">
          {tabs.map(t => (
            <button key={t.id} class={vista === t.id ? 'activo' : ''} onClick={() => setVista(t.id)}>
              <span class="ico">{t.ico}</span>{t.txt}
            </button>
          ))}
        </div>
      </nav>
      <Toast />
      <Confirmacion />
    </div>
  );
}
