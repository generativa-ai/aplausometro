// Configuración de la base de datos (Firebase).
//
// Pega aquí los datos de tu app web de Firebase:
// Consola de Firebase → ⚙ Configuración del proyecto → General → Tus apps → SDK setup and configuration → Config.
//
// Estos datos NO son secretos (Firebase los diseñó para ir en páginas públicas).
// La seguridad la dan las reglas de Firestore (archivo firestore.rules).
//
// Mientras apiKey esté vacío, el aplausómetro funciona en "modo local" (solo en esta laptop, sin links para el jurado).
window.APLAUSOMETRO_CONFIG = {
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
  },
  // Nombre del evento en la base. Déjalo así salvo que quieras varios eventos separados.
  eventId: "main"
};
