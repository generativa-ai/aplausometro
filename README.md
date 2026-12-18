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

## Puntaje

- Aplausos (0–100) = 70 % nivel promedio + 30 % pico sostenido (ventana de 0,5 s).
- Jurado (0–100) = suma de las 3 notas sobre el máximo posible.
- Final = 50 % aplausos + 50 % jurado (configurable en Ajustes).
- Desempate: mayor total del jurado y luego mayor pico de aplauso.

Los datos quedan guardados en el navegador de la laptop (localStorage); el ranking se puede exportar a CSV.
