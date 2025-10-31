import { auth, googleProvider } from '../firebase';
import { signInWithPopup, signOut, onAuthStateChanged, User, getIdToken } from 'firebase/auth';

// Simple auth helpers for the frontend
export const signInWithGoogle = async () => {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
};

export const logout = async () => {
  await signOut(auth);
};

export const onUserChanged = (cb: (user: User | null) => void) => onAuthStateChanged(auth, cb);

export const getAuthIdToken = async (): Promise<string | null> => {
  const user = auth.currentUser;
  if (!user) return null;
  return await getIdToken(user, /* forceRefresh */ false);
};
