
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "REMPLACE_PAR_TA_CLE_API",
  authDomain: "dma-danse-moderne-academy.firebaseapp.com",
  projectId: "dma-danse-moderne-academy",
  storageBucket: "dma-danse-moderne-academy.firebasestorage.app",
  messagingSenderId: "626126740301",
  appId: "1:626126740301:web:a707607992221b9e0ab504"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
