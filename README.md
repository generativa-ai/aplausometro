# Aplausómetro · Pitch Competition

Aplausómetro para concursos de pitch: registro de participantes, cuenta regresiva del pitch,
medición de aplausos con el micrófono, notas de 3 jurados, ranking y podio animado.

Es un solo archivo (`index.html`), sin dependencias. Funciona en Google Chrome, publicado en
GitHub Pages o abierto como archivo local (sin internet).

## Uso rápido

1. Abre la página en Chrome en la laptop conectada a la pantalla y acepta el permiso del micrófono.
2. **Abrir pantalla del público** → arrastra la ventana a la pantalla externa → doble clic para pantalla completa.
3. Calibra: **Medir silencio** con la sala callada y **Ensayo de aplauso** con el público.
4. Por participante: **Siguiente** (N) → **Iniciar** pitch (Espacio) → **Medir aplausos** (A) → notas del jurado.
   - ¿Hay que votar o corregir las notas de una startup que ya pasó? Pulsa **⚖ Jurado** en su fila: el panel del jurado cambia a esa startup sin tocar la pantalla del público ni el cronómetro. **↩ Volver al que está en escena** regresa al participante actual.
5. **Ranking final** → **Revelar** 3.º, 2.º, ganador y tabla completa (R).

## Votación remota del jurado (opcional)

Cada jurado vota desde su celular con su propio link, sin registrarse: solo escribe su nombre. Las notas llegan solas al panel y se suman al ranking.

1. Crea un proyecto gratis en [supabase.com](https://supabase.com).
2. En **SQL Editor** pega y ejecuta `supabase/setup.sql` (se puede volver a ejecutar sin problema).
3. En el panel pulsa **📲 Jurado remoto**, pega la **URL** del proyecto y la **clave pública** (anon/publishable, en Project Settings → API) y pulsa **Conectar y crear links**. Nunca uses la clave `service_role`.
4. Copia o envía por WhatsApp el link de cada jurado. Abre el panel desde la página publicada (https) para que los links funcionen; si estás en un archivo local, escribe ahí la dirección pública.

Seguridad: las tablas de Supabase quedan cerradas (RLS) y todo pasa por funciones que validan una clave. Cada jurado tiene un token aleatorio de 128 bits (solo se guarda su hash) y el panel una clave de administrador que queda en tu navegador. Trata cada link como una contraseña: **Regenerar** invalida el anterior. Se puede cerrar la votación con el interruptor del panel. El panel debe seguir abierto durante el evento porque es quien recibe las notas.

## Puntaje

- Aplausos (0–100) = 70 % nivel promedio + 30 % pico sostenido (ventana de 0,5 s).
- Jurado (0–100) = suma de las 3 notas sobre el máximo posible.
- Final = 50 % aplausos + 50 % jurado (configurable en Ajustes).
- Desempate: mayor total del jurado y luego mayor pico de aplauso.

Los datos quedan guardados en el navegador de la laptop (localStorage); el ranking se puede exportar a CSV.
