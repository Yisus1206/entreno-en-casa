import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app';
import { cargarStore } from './lib/store';
import { pedirAlmacenamientoPersistente } from './lib/db';
import './styles.css';

registerSW({ immediate: true });
void pedirAlmacenamientoPersistente();
void cargarStore();

render(<App />, document.getElementById('app')!);
