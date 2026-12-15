// Sonido (generado en la app), vibración y pantalla encendida.

let ctx: AudioContext | null = null;

/** Llamar desde un toque del usuario para que el navegador permita el sonido. */
export function activarAudio() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* sin audio */ }
}

function tono(frec: number, inicio: number, dur: number, vol = 0.35) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.value = frec;
  const t = ctx.currentTime + inicio;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** Aviso fuerte: fin de descanso o de intervalo. */
export function avisoFin() {
  activarAudio();
  tono(880, 0, 0.18); tono(880, 0.25, 0.18); tono(1320, 0.5, 0.4);
  navigator.vibrate?.([300, 120, 300, 120, 500]);
}

/** Pitido corto: cuenta regresiva 3-2-1. */
export function pitido() {
  activarAudio();
  tono(660, 0, 0.1, 0.25);
  navigator.vibrate?.(80);
}

/** Aviso de inicio de trabajo (soga). */
export function avisoInicio() {
  activarAudio();
  tono(1046, 0, 0.25);
  navigator.vibrate?.(250);
}

// ---- Pantalla encendida ----
let wake: WakeLockSentinel | null = null;
let quiereWake = false;

async function pedirWake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      wake = await navigator.wakeLock.request('screen');
    }
  } catch { /* el navegador lo negó */ }
}

document.addEventListener('visibilitychange', () => {
  if (quiereWake && document.visibilityState === 'visible') void pedirWake();
});

export function mantenerPantalla(si: boolean) {
  quiereWake = si;
  if (si) void pedirWake();
  else { void wake?.release(); wake = null; }
}

export function wakeSoportado() {
  return 'wakeLock' in navigator;
}
