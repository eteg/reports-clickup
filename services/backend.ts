import { FUNCTIONS_BASE_URL } from '../firebase';
import { getAuthIdToken } from './firebaseAuth';

export class BackendError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export const callFunction = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const idToken = await getAuthIdToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> || {})
  };
  if (idToken) headers['Authorization'] = `Bearer ${idToken}`;

  const res = await fetch(`${FUNCTIONS_BASE_URL}${path}`, {
    method: init?.method || 'GET',
    ...init,
    headers,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new BackendError(text || res.statusText, res.status);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return await res.json() as T;
  }
  // @ts-ignore allow text return
  return (await res.text()) as T;
};
