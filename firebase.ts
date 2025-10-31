// Firebase Web SDK initialization (Frontend)
// As credenciais do Firebase Web devem vir de variáveis de ambiente Vite (VITE_*)
// Crie um arquivo .env.local (dev) ou configure variáveis no seu provedor de CI/CD para build de produção.

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

const req = (key: string, value: string | undefined) => {
  if (!value || value.trim() === '') {
    // Em desenvolvimento, ajude com erro claro
    if (import.meta.env.DEV) {
      console.error(`Variável de ambiente ausente: ${key}`);
    }
  }
  return value || '';
};

export const firebaseConfig = {
  apiKey: req('VITE_FIREBASE_API_KEY', import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: req('VITE_FIREBASE_AUTH_DOMAIN', import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: req('VITE_FIREBASE_PROJECT_ID', import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: req('VITE_FIREBASE_STORAGE_BUCKET', import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: req('VITE_FIREBASE_MESSAGING_SENDER_ID', import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: req('VITE_FIREBASE_APP_ID', import.meta.env.VITE_FIREBASE_APP_ID)
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Base URL dos seus Cloud Functions HTTP (inclua o NOME da função exportada)
// Ex.: https://us-central1-SEU_PROJECT_ID.cloudfunctions.net/api
export const FUNCTIONS_BASE_URL = req('VITE_FUNCTIONS_BASE_URL', import.meta.env.VITE_FUNCTIONS_BASE_URL);
