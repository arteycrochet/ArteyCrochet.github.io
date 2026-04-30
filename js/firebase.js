// Integración con Firebase (SDK modular)
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.23.0/firebase-app.js";
import {
  getFirestore,
  collection,
  getDocs,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  getDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-firestore.js";
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject
} from "https://www.gstatic.com/firebasejs/9.23.0/firebase-storage.js";

// Configuración de Firebase proporcionada por el usuario
const firebaseConfig = {
  apiKey: "AIzaSyC6ZQDt33s32VxPTmS3Gy4eSSCxnJOMj7o",
  authDomain: "arteycrochet-f827d.firebaseapp.com",
  projectId: "arteycrochet-f827d",
  storageBucket: "arteycrochet-f827d.firebasestorage.app",
  messagingSenderId: "1081221554906",
  appId: "1:1081221554906:web:d1907f748b0a4c1d09bbe3"
};

export function initFirebase() {
  if (!firebaseConfig || !firebaseConfig.apiKey) {
    console.warn('Firebase config no encontrada. Usando datos de ejemplo.');
    return { app: null, db: null, storage: null };
  }

  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);
  const storage = getStorage(app);
  return { app, db, storage };
}

export async function loadProducts(db) {
  if (!db) {
    // Datos de ejemplo para desarrollo sin Firebase
    return [
      { id: 'demo1', name: 'Amigurumi Tigre', price: '35.00', image: 'https://via.placeholder.com/320x240?text=Amigurumi', stock: 5, description: 'Pequeño tigre tejido' },
      { id: 'demo2', name: 'Cuadro Abstracto', price: '45.00', image: 'https://via.placeholder.com/320x240?text=Cuadro', stock: 2, description: 'Cuadro para decorar' },
      { id: 'demo3', name: 'Bolso Tejido', price: '28.00', image: 'https://via.placeholder.com/320x240?text=Bolso', stock: 8, description: 'Bolso colorido' }
    ];
  }

  const snapshot = await getDocs(collection(db, 'productos'));
  const products = [];
  snapshot.forEach(d => products.push({ id: d.id, ...d.data() }));
  return products;
}

export async function addProduct(db, product) {
  const docRef = await addDoc(collection(db, 'productos'), { ...product, createdAt: serverTimestamp() });
  return docRef.id;
}

export async function updateProduct(db, id, data) {
  await updateDoc(doc(db, 'productos', id), { ...data, updatedAt: serverTimestamp() });
}

export async function deleteProduct(db, id) {
  await deleteDoc(doc(db, 'productos', id));
}

export async function getProduct(db, id) {
  const snap = await getDoc(doc(db, 'productos', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export function subscribeProducts(db, callback) {
  if (!db || typeof callback !== 'function') return () => {};
  try {
    const q = query(collection(db, 'productos'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snapshot) => {
      const products = [];
      snapshot.forEach(d => products.push({ id: d.id, ...d.data() }));
      callback(products);
    }, (err) => {
      console.error('subscribeProducts error', err);
    });
    return unsub;
  } catch (e) {
    console.warn('subscribeProducts fallback to one-time fetch', e);
    // Fallback: call callback once with current docs
    getDocs(collection(db, 'productos')).then(snapshot => {
      const products = [];
      snapshot.forEach(d => products.push({ id: d.id, ...d.data() }));
      callback(products);
    }).catch(err => console.error(err));
    return () => {};
  }
}

export async function uploadImage(storage, file) {
  if (!storage || !file) return null;
  const path = `productos/${Date.now()}_${file.name}`;
  const storageRef = ref(storage, path);
  const snapshot = await uploadBytes(storageRef, file);
  const url = await getDownloadURL(snapshot.ref);
  return { url, path };
}

export async function deleteImageByPath(storage, path) {
  if (!storage || !path) return;
  try {
    await deleteObject(ref(storage, path));
  } catch (e) {
    console.warn('No se pudo eliminar la imagen en Storage:', e);
  }
}
