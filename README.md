# Aplausómetro · Pitch Competition

Aplausómetro para concursos de pitch: registro de participantes, cuenta regresiva del pitch,
medición de aplausos con el micrófono, notas de 3 jurados, ranking y podio animado.

Es una página estática (`index.html` + `config.js`), sin dependencias ni compilación. Se publica en
**Vercel** y los votos del jurado pasan por **Supabase**. También funciona abierta como archivo local
(sin internet), pero sin votación remota.

## Puesta en marcha (una sola vez, ~10 minutos)

### 1. Supabase (base de datos)

1. Crea un proyecto gratis en [supabase.com](https://supabase.com).
2. En **SQL Editor** pega y ejecuta todo [`supabase/setup.sql`](supabase/setup.sql) (se puede volver a ejecutar sin problema).
3. En **Project Settings → API** copia la **URL** del proyecto y la clave pública (**anon** o **publishable**)
   y pégalas en [`config.js`](config.js). Nunca pongas ahí la clave `service_role` / secret.

### 2. Vercel (publicación)

1. En [vercel.com](https://vercel.com) → **Add New… → Project** → importa el repositorio `generativa-ai/aplausometro`.
2. Framework Preset: **Other**. No hace falta comando de build ni carpeta de salida. Pulsa **Deploy**.
3. Vercel te da la dirección (por ejemplo `https://aplausometro.vercel.app`). Cada cambio que se sube a `main`
   se publica solo.

### 3. Conectar el panel

1. Abre la dirección de Vercel en Chrome (en la laptop del evento) → **📲 Jurado remoto** → **Conectar y crear links**.
   El primer panel que se conecta queda como administrador.
2. Pulsa **🔑 Copiar clave de administrador** y guárdala: con ella abres el panel desde otro computador
   (en “Ya me conecté antes desde otro navegador”).

## Uso rápido

1. Abre la página en Chrome en la laptop conectada a la pantalla y acepta el permiso del micrófono.
2. **Abrir pantalla del público** → arrastra la ventana a la pantalla externa → doble clic para pantalla completa.
3. Calibra: **Medir silencio** con la sala callada y **Ensayo de aplauso** con el público.
4. Por participante: **Siguiente** (N) → **Iniciar** pitch (Espacio) → **Medir aplausos** (A) → notas del jurado.
   - ¿Hay que votar o corregir las notas de una startup que ya pasó? Pulsa **⚖ Jurado** en su fila: el panel del jurado cambia a esa startup sin tocar la pantalla del público ni el cronómetro. **↩ Volver al que está en escena** regresa al participante actual.
5. **Ranking final** → **Revelar** 3.º, 2.º, ganador y tabla completa (R).

## Pantalla del público en otra computadora

En **📲 Jurado remoto** aparece el bloque **🖥 Pantalla del público en otra computadora** con un link. Ábrelo en Chrome en la otra computadora (proyector, otra laptop) y pulsa **F** para pantalla completa: muestra en línea el mismo contenido que la pantalla local (startups, cronómetro, aplausos en vivo, puntaje y podio) con ~1 s de retraso.

- Requiere haber ejecutado la versión actual de `supabase/setup.sql` (es seguro volver a ejecutarlo). Si aparece un aviso rojo, ejecútalo y pulsa **Crear link de pantalla**.
- El panel (la laptop con el micrófono) debe seguir abierto: es quien publica. El botón **🖥 Abrir pantalla del público** sigue funcionando para una segunda ventana en la misma computadora.
- **Regenerar** invalida el link anterior de la pantalla. Trátalo como una contraseña.

## Votación remota del jurado

Cada jurado vota desde su celular con su propio link, sin registrarse: solo escribe su nombre. Las notas llegan solas al panel y se suman al ranking.

- En **📲 Jurado remoto** copia o envía por WhatsApp el link de cada jurado. Abre el panel desde la dirección de Vercel para que los links funcionen.
- **Votación abierta**: interruptor para abrir o cerrar la votación.
- **Regenerar**: invalida el link de un jurado, crea uno nuevo y borra su nombre (vuelve a "Jurado N"). Úsalo para quitar un nombre de prueba.

### Limpiar después de probar

- **Borrar puntajes**: borra aplausos y notas del jurado, también en Supabase. Conserva los participantes.
- **Borrar todo**: borra además los participantes (los jurados dejan de verlos). Ajustes, calibración y links se conservan.
- Si quieres empezar de cero también con los links y el administrador, ejecuta en Supabase → SQL Editor:
  `truncate jury_admin, jury_slots, jury_votes, jury_state;`

Seguridad: las tablas de Supabase quedan cerradas (RLS) y todo pasa por funciones que validan una clave. Cada jurado tiene un token aleatorio de 128 bits (solo se guarda su hash) y el panel una clave de administrador que queda en tu navegador. Trata cada link como una contraseña: **Regenerar** invalida el anterior. Se puede cerrar la votación con el interruptor del panel. El panel debe seguir abierto durante el evento porque es quien recibe las notas.

## Puntaje

- Aplausos (0–100) = 70 % nivel promedio + 30 % pico sostenido (ventana de 0,5 s).
- Jurado (0–100) = suma de las 3 notas sobre el máximo posible.
- Final = 50 % aplausos + 50 % jurado (configurable en Ajustes).
- Desempate: mayor total del jurado y luego mayor pico de aplauso.

Los datos quedan guardados en el navegador de la laptop (localStorage); el ranking se puede exportar a CSV.
