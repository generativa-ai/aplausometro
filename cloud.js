// Conexión con Firebase (Firestore + Auth), compartida por el panel admin y la página del jurado.
import * as F from './vendor/firebase.js';

const C = window.APLAUSOMETRO_CONFIG || {};
export const EVENT = C.eventId || 'main';

export function configured() {
  return !!(C.firebase && C.firebase.apiKey && C.firebase.projectId);
}

let app = null, db = null, auth = null;
export function init() {
  if (app) return true;
  if (!configured()) return false;
  app = F.initializeApp(C.firebase);
  db = F.getFirestore(app);
  auth = F.getAuth(app);
  if (C.emulator) {
    F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  return true;
}

const evRef = () => F.doc(db, 'events', EVENT);
const votesCol = () => F.collection(db, 'events', EVENT, 'votes');
const keysCol = () => F.collection(db, 'events', EVENT, 'jurorKeys');
// El id del voto incluye la clave del jurado: solo quien tiene el link puede leerlo o escribirlo.
const voteRef = (pid, j, key) => F.doc(db, 'events', EVENT, 'votes', pid + '_' + j + '_' + key);

function randomKey() {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
}

export const cloud = {
  // Sesión del admin
  onAuth: cb => F.onAuthStateChanged(auth, cb),
  login: (email, pw) => F.signInWithEmailAndPassword(auth, email, pw),
  logout: () => F.signOut(auth),
  resetPassword: email => F.sendPasswordResetEmail(auth, email),

  // Estado del evento (participantes, escenario, ajustes)
  onEvent: (cb, err) => F.onSnapshot(evRef(), { includeMetadataChanges: false },
    s => cb(s.exists() ? s.data() : null, s.metadata), err),
  saveEvent: data => F.setDoc(evRef(), data),

  // Votos del jurado
  onVotes: (cb, err) => F.onSnapshot(votesCol(), qs => cb(qs.docs.map(d => d.data())), err),
  onVote: (pid, j, key, cb, err) => F.onSnapshot(voteRef(pid, j, key), s => cb(s.exists() ? s.data() : null), err),
  setVote: (pid, j, key, v) => F.setDoc(voteRef(pid, j, key), { pid, j, v: v == null ? null : v, at: F.serverTimestamp() }),
  async clearVotes() {
    const qs = await F.getDocs(votesCol());
    for (let i = 0; i < qs.docs.length; i += 400) {
      const b = F.writeBatch(db);
      qs.docs.slice(i, i + 400).forEach(d => b.delete(d.ref));
      await b.commit();
    }
  },

  // Links (claves) del jurado
  async getJurorKeys() {
    const qs = await F.getDocs(keysCol());
    return qs.docs.map(d => ({ key: d.id, j: d.data().j }));
  },
  async regenJurorKeys(n) {
    const qs = await F.getDocs(keysCol());
    const b = F.writeBatch(db);
    qs.docs.forEach(d => b.delete(d.ref));
    const keys = [];
    for (let j = 0; j < n; j++) {
      const key = randomKey();
      keys.push({ key, j });
      b.set(F.doc(db, 'events', EVENT, 'jurorKeys', key), { j });
    }
    await b.commit();
    return keys;
  }
};
