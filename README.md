# Entreno en casa

App personal para el celular: rutina guiada, registro de series, registro de comidas y progreso.
Funciona sin internet y guarda todo **solo en tu teléfono**.

Publicada en: https://yisus1206.github.io/entreno-en-casa/

**Estado: las 4 fases listas** (rutina, cronómetros, registro, animaciones, comidas y progreso).

## Fase 4: progreso

- Pestaña **Progreso**: registras el peso (ideal 3 o más veces por semana, en ayunas) y la cintura (una vez por semana, a la altura del ombligo).
- Gráficos por semana del programa: **peso promedio**, **cintura** y, por ejercicio, **peso más alto usado** y **mejor serie** (más repeticiones con ese peso, o más segundos si es por tiempo). Toca un punto para ver su valor; "Ver tabla" muestra los números.
- **Aviso de 4 semanas**: compara la última semana con cintura medida contra la de 4 semanas antes. La cintura "baja" si cae 0,5 cm o más; la fuerza "sube" si al menos un ejercicio mejora su mejor serie. Si ninguna de las dos mejora, avisa en rojo y sugiere bajar 100-150 kcal al día, revisar el sueño o hacer descarga.

## Fase 3: comidas

- Pestaña **Comidas**: el día dividido en desayuno, almuerzo, post entreno, cena y otros, con totales frente a la meta (2300–2500 kcal, 160 g de proteína). Puedes ir a cualquier día anterior para registrar, editar o borrar.
- **Registrar**: eliges el día, la comida y agregas cada alimento con su número y unidad (`Avena cocida - 1 bowl`, `Huevo sancochado - 3 unidades`). La app pone la unidad más común, reconoce el alimento y calcula calorías y proteína aproximadas; con **corregir** pones tus propios valores y los recuerda.
- **Tus recetas**: aparecen solas cuando registras una comida parecida en 2 días distintos. Al usar una puedes cambiar sus ingredientes antes de guardar.
- 1 bowl se cuenta como 2 tazas.
- Para agregar o corregir alimentos, edita [src/data/alimentos.json](src/data/alimentos.json) (`alias` = otras formas de escribirlo, `k` = kcal por 100 g, `p` = proteína por 100 g, `porciones` = [texto, gramos]).
- Decisión: se descartó el análisis por foto con la API de Claude para no pagar una API aparte.

## Fase 2: animaciones

- Cada ejercicio tiene una figura animada propia (dibujada con líneas, sin copiar de otras apps), con su equipo: banca, barra, mancuernas, banda, rueda y soga.
- Hay 55 animaciones: los ejercicios de la rutina, sus alternativas por dolor y los movimientos de calentamiento, banda y movilidad.
- Aparecen en grande en la pantalla de cada ejercicio y en chico al lado de cada casilla del calentamiento, de la banda y de la movilidad.
- **Ajustes → Ver todas las animaciones** muestra la galería. Con **Ver posiciones clave** ves cada movimiento separado en sus posiciones principales.

### Cómo funciona (para editar o agregar animaciones)

Las animaciones están en [src/data/animaciones.json](src/data/animaciones.json) y el motor en [src/lib/esqueleto.ts](src/lib/esqueleto.ts).

- La figura es un esqueleto: cadera, torso, cabeza, 2 brazos y 2 piernas.
- Cada animación tiene una **pose base** y 2 a 4 **poses clave**. El motor pasa de una a otra en bucle, con suavizado.
- En cada pose clave solo escribes lo que cambia respecto de la base.
- Lienzo de 200 × 130 con el piso en `y = 120`. Ángulos: `0` derecha, `90` abajo, `180` izquierda, `-90` arriba.

| Campo | Qué es |
|---|---|
| `x`, `y` | posición de la cadera |
| `t` | ángulo del torso (de la cadera a los hombros) |
| `c` | giro de la cabeza; `cv` curva de la espalda (para el gato-camello) |
| `m1`, `m2` | dónde van las manos; el codo se calcula solo |
| `p1`, `p2` | dónde van los tobillos; la rodilla se calcula sola |
| `a1`, `l1` | alternativa por ángulos: `[brazo, antebrazo]` o `[muslo, pierna]` |
| `f1`, `f2` | ángulo del pie |
| `vista` | `"lado"` (por defecto) o `"frente"` |
| `como` | copia otra animación (por ejemplo, el remo a 60° usa el mismo movimiento que el remo) |
| `props` | equipo: `banca`, `pared`, `escalon`, `predicador`, `mancuerna`, `barra`, `banda`, `rueda`, `maquina`, `soga` |

El "1" es el lado cercano a la cámara y el "2" el lejano (en vista de frente: izquierda y derecha).
Para conectar una animación con un ejercicio, usa el mismo id del ejercicio en `rutina.json`. En el calentamiento, la banda y la movilidad se usa el campo `anim`.

---

## 1. Qué hace la fase 1

- **Hoy**: calcula tu semana del programa a partir de la fecha de inicio y muestra la sesión del día con series, RIR y descansos ya ajustados:
  - Semana 1: 2 series, RIR 4, sin peso muerto rumano, press de hombro, rueda ni soga.
  - Semana 2: 3 series, RIR 3.
  - Semana 3 en adelante: lo que dice cada ejercicio. Búlgara desde la semana 4.
  - Descarga: la app te avisa entre las semanas 6 y 8, o si tus números bajan 2 sesiones seguidas. Con un botón conviertes la semana en descarga (mitad de series, RIR 4).
  - Puedes elegir otro día si te saltaste una sesión.
- **Sesión guiada**, una pantalla por ejercicio (o por par, el viernes):
  - Calentamiento general con casillas y temporizadores.
  - Ejercicios con banda (se saltan si la articulación ya se calentó), aproximación al 50 % x10 y, en el primer ejercicio con peso del día, también al 75 % x5.
  - Cómo poner los discos para el peso sugerido.
  - Registro por serie: peso, reps, RIR y dolor de 0 a 10.
  - El descanso arranca solo al guardar la serie, con sonido y vibración al terminar.
  - Cronómetro de la sesión, cronómetro para planchas y temporizador de intervalos para la soga.
  - Movilidad de cadera al final (martes, jueves y viernes).
  - La pantalla se mantiene encendida durante la sesión.
  - Si cierras la app a la mitad, la sesión sigue ahí al volver.
- **Reglas de seguridad**:
  - Dolor 3/10: la app te ofrece la alternativa del ejercicio.
  - Dolor de más de 3/10: te ofrece dejar el ejercicio el resto de la semana.
  - Aviso si marcas RIR 0-1 en los ejercicios que nunca van al fallo: press de banca, goblet, peso muerto rumano y rueda.
- **Progresión** (doble progresión): cuando llegas al tope del rango en todas las series con el RIR indicado, te sugiere subir de peso. Si ya no hay más peso, te sugiere la siguiente palanca: más reps hasta 30, tempo lento, pausas, etc.
- **Historial** de sesiones con todas las series.
- **Ajustes**: fecha de inicio, peso de la barra, mangos y discos, prueba de sonido, exportar e importar todos tus datos en JSON, y cargar una rutina editada.

---

## 2. Correrla en tu PC

Necesitas [Node.js](https://nodejs.org) versión 20 o superior (ya lo tienes instalado).

Abre PowerShell en esta carpeta y ejecuta:

```powershell
npm install
```

```powershell
npm run dev
```

Abre en el navegador la dirección que aparece (`http://localhost:5173`).
Para verla como en el celular, en Chrome presiona F12 y activa el ícono del teléfono.

---

## 3. Publicarla gratis e instalarla en tu Android

Para instalarla en el celular, la app tiene que estar en internet con `https`. Usamos **GitHub Pages**, que es gratis.
Ahí solo se suben los archivos de la app; **tus datos nunca salen del teléfono**.

### 3.1 Una sola vez: subir el proyecto

1. Crea una cuenta en [github.com](https://github.com) si no tienes.
2. Crea un repositorio nuevo (botón **New**). Nombre, por ejemplo: `entreno`. Puede ser público o privado. Si es privado, GitHub Pages solo funciona con un plan de pago; si quieres que sea gratis, elige **Public**. No contiene datos personales: solo la rutina y el código.
3. En PowerShell, dentro de esta carpeta, ejecuta (cambia `TU_USUARIO`):

```powershell
git init -b main
```

```powershell
git add .
```

```powershell
git commit -m "Fase 1"
```

```powershell
git remote add origin https://github.com/TU_USUARIO/entreno.git
```

```powershell
git push -u origin main
```

4. En GitHub, entra al repositorio y ve a **Settings → Pages**. En **Source** elige **GitHub Actions**.
5. Ve a la pestaña **Actions**. Verás "Publicar en GitHub Pages" corriendo. Cuando termine (unos 2 minutos), tu app estará en:
   `https://TU_USUARIO.github.io/entreno/`

Cada vez que hagas `git push` con cambios, se vuelve a publicar sola.

### 3.2 Instalarla en el celular (Android)

1. Abre el link `https://TU_USUARIO.github.io/entreno/` en **Chrome**.
2. Toca el menú **⋮** y luego **Instalar app** (o **Agregar a pantalla principal**).
3. Ábrela desde el ícono. Desde ese momento **funciona sin internet**.
4. Primera vez: pon tu fecha de inicio. En **Ajustes**, toca **Probar sonido y vibración** y revisa que el teléfono no esté en silencio.

Cuando publiques una versión nueva, la app se actualiza sola la próxima vez que la abras con internet.

---

## 4. Tus datos

- Todo se guarda en el almacenamiento del navegador del teléfono (IndexedDB).
- **Ajustes → Exportar todo** descarga un archivo JSON con todas tus sesiones y ajustes. Hazlo de vez en cuando como respaldo.
- **Ajustes → Importar respaldo** reemplaza los datos del teléfono por los del archivo (sirve para pasar a otro celular).
- Si desinstalas la app o borras los datos de Chrome, se pierden los datos que no hayas exportado.

---

## 5. Editar la rutina y las comidas

- Rutina: [src/data/rutina.json](src/data/rutina.json)
- Comidas: [src/data/comidas.json](src/data/comidas.json) (metas diarias, momentos del día y alimentos que sueles tener)

Hay dos formas de cambiar la rutina:

1. **Desde el celular**: Ajustes → *Descargar rutina.json para editar*. Edítala y luego usa *Cargar rutina editada*. Puedes volver a la original cuando quieras.
2. **En el proyecto**: edita `src/data/rutina.json` y publica con `git push`.

Campos principales de cada bloque del día:

| Campo | Qué significa |
|---|---|
| `ejercicio` | id del ejercicio (de la lista `ejercicios`) |
| `series`, `reps`, `tiempo` | series, rango de reps `[min, max]` o rango de segundos |
| `porLado` | "brazo", "pierna" o "lado" si es por lado |
| `descanso` | segundos de descanso |
| `rir` | RIR objetivo desde la semana 3 |
| `desdeSemana` + `antes` | se desbloquea en esa semana; antes se hace lo indicado en `antes` |
| `variantes` | cambia de ejercicio desde cierta semana (ej.: búlgara desde la 4) |
| `opcional` + `siOmite` | ejercicio opcional y qué hacer si no lo haces |
| `grupo` | ejercicios que se alternan en pares (viernes) |

Cada ejercicio tiene `articulacion` (para la banda), `carga` (`par`, `una`, `barra`, `pierna`, `corporal` o `banda`), `pesoInicial`, `nuncaFallo`, `alternativa` (para dolor) e `indicaciones`.

---

## 6. Decisiones que tomé (revísalas)

- **Series en semanas 1 y 2**: uso el número de la semana como máximo. Un ejercicio de 2 series (por ejemplo, Y-T) no pasa a 3 en la semana 2.
- **Sentadilla dividida**: estática en las semanas 1 a 3 y búlgara desde la semana 4.
- **Pesos iniciales**: 10 kg por mancuerna en los presses y remos, 25 kg en la barra (hip thrust y peso muerto rumano), 5 kg en tríceps, curl y hombro. Si no te calzan, ajusta en la primera serie; la app recuerda lo último que hiciste.
- **Mango de mancuerna**: lo dejé en 0 kg porque no sabías su peso. Cuando lo peses, cámbialo en Ajustes → Equipo.
- **Barra**: 5 kg. Se carga igual en los dos lados, así que con 4 discos los pesos posibles son 5, 15 y 25 kg.
- **Alternativas por dolor**: las elegí yo, priorizando versiones con menos rango o menos carga en la articulación. Puedes cambiarlas en `rutina.json`.
- **Elevación de talones del jueves**: a dos piernas, porque el martes dice "a una pierna" y el jueves no.
- **Planchas por lado**: se anota el tiempo del lado más débil.

---

## 7. Estructura

```
src/
  data/rutina.json      rutina, reglas y ejercicios
  data/comidas.json     metas y alimentos habituales
  data/animaciones.json poses clave de cada animación
  lib/esqueleto.ts      motor de animación (esqueleto, cinemática inversa, interpolación)
  components/Figura.tsx dibuja la figura y el equipo en SVG
  lib/programa.ts       semanas, bloqueos, pantallas de la sesión
  lib/progresion.ts     doble progresión, palancas, aviso de descarga
  lib/cargas.ts         pesos posibles y cómo poner los discos
  lib/sesionActiva.ts   sesión en curso (se guarda al instante)
  lib/aviso.ts          sonido, vibración y pantalla encendida
  lib/respaldo.ts       exportar e importar
  screens/              Hoy, Sesión, Historial, Ajustes, Galería
```
