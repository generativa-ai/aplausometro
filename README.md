# Aplausómetro · Pitch Competition

Aplausómetro para concursos de pitch: registro de participantes, cuenta regresiva del pitch,
medición de aplausos con el micrófono, notas de 3 jurados desde su celular, ranking y podio animado.

- **Panel admin + pantalla del público:** `index.html` (en la laptop conectada a la pantalla).
- **Página del jurado:** `jurado.html` (cada jurado recibe su propio link desde el panel).
- **Base de datos:** Firebase (Firestore + Authentication), plan gratuito.

Sin Firebase configurado, el panel funciona igual en **modo local** (solo en esa laptop, sin links para el jurado).

## Configurar la base de datos (una sola vez, ~10 minutos)

1. Entra a <https://console.firebase.google.com> → **Crear un proyecto** (puedes desactivar Google Analytics).
2. **Firestore Database** → **Crear base de datos** → modo **producción** → elige la ubicación más cercana.
3. **Firestore Database → Reglas**: borra lo que hay, pega el contenido de [`firestore.rules`](firestore.rules),
   reemplaza `ADMIN_EMAIL` por el correo del admin y pulsa **Publicar**.
4. **Authentication** → **Comenzar** → **Correo electrónico/contraseña** → habilitar.
   Luego en **Usuarios** → **Agregar usuario** con ese mismo correo y una contraseña.
5. **Authentication → Configuración → Dominios autorizados** → agrega el dominio de GitHub Pages
   (por ejemplo `generativa-ai.github.io`).
6. **⚙ Configuración del proyecto → General → Tus apps** → ícono web `</>` → registra la app y copia el bloque
   `firebaseConfig` en [`config.js`](config.js). Esos datos no son secretos; la seguridad la dan las reglas.

## Uso el día del evento

1. Abre la página en Chrome en la laptop conectada a la pantalla y entra con el usuario admin.
2. **Abrir pantalla del público** → arrastra la ventana a la pantalla externa → doble clic para pantalla completa.
3. **Links del jurado**: envía a cada jurado su link (Copiar, WhatsApp o QR). Votan desde el celular y las notas
   aparecen solas en el panel. El admin también puede marcar notas a mano.
4. Calibra: **Medir silencio** con la sala callada y **Ensayo de aplauso** con el público.
5. Por participante: **Siguiente** (N) → **Iniciar** pitch (Espacio) → **Medir aplausos** (A).
6. **Ranking final** → **Revelar** 3.º, 2.º, ganador y tabla completa (R). Al mostrar el ranking se cierra la votación.

### Limpiar después de probar

- **Borrar puntajes**: borra aplausos y votos del jurado (en la base y en la laptop). Conserva participantes.
- **Borrar todo**: borra además los participantes. Ajustes, calibración y links del jurado se conservan.
- **Generar links nuevos**: invalida los links anteriores del jurado (útil si un link se compartió por error).

## Puntaje

- Aplausos (0–100) = 70 % nivel promedio + 30 % pico sostenido (ventana de 0,5 s).
- Jurado (0–100) = suma de las 3 notas sobre el máximo posible.
- Final = 50 % aplausos + 50 % jurado (configurable en Ajustes).
- Desempate: mayor total del jurado y luego mayor pico de aplauso.

## Seguridad

- Solo el usuario admin (correo definido en las reglas) puede modificar el evento, ver todos los votos y borrar.
- Cada jurado solo puede escribir y leer **su** nota, con la clave de su link. No puede ver la nota de los demás.
- Con el ranking final en pantalla, la base rechaza votos nuevos del jurado.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | Panel admin y pantalla del público |
| `admin-cloud.js` | Conexión del panel con Firebase (sesión, sincronización, votos, links) |
| `jurado.html` | Página del jurado para el celular |
| `cloud.js` | Funciones comunes de Firebase |
| `config.js` | Datos de tu proyecto de Firebase |
| `firestore.rules` | Reglas de seguridad para pegar en Firebase |
| `vendor/` | Firebase JS SDK (Apache 2.0) y qrcode-generator (MIT), empaquetados |
