import express from 'express';
import cors from 'cors';
import fetch from 'node-fetch';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onRequest } from 'firebase-functions/v2/https';

initializeApp({ credential: applicationDefault() });
const db = getFirestore();

// ====== CONFIGURAÇÃO VIA VARIÁVEIS DE AMBIENTE ======
// Segredos (definidos no Firebase Secret Manager): CLICKUP_CLIENT_ID, CLICKUP_CLIENT_SECRET
// Não-segredos (definidos via env): FUNCTIONS_BASE_URL

const CLICKUP_CLIENT_ID = process.env.CLICKUP_CLIENT_ID;
const CLICKUP_CLIENT_SECRET = process.env.CLICKUP_CLIENT_SECRET;
// URL público desta Function (com o nome exportado, ex.: /api). Ex.: https://us-central1-SEU_PROJECT.cloudfunctions.net/api
const FUNCTIONS_BASE_URL = process.env.FUNCTIONS_BASE_URL;
// Caminho do callback configurado no app ClickUp: `${FUNCTIONS_BASE_URL}/clickup/callback`
const CLICKUP_REDIRECT_URI = FUNCTIONS_BASE_URL ? `${FUNCTIONS_BASE_URL}/clickup/callback` : undefined;


const app = express();
app.use(cors({ origin: true }));
app.use(express.json({ limit: '10mb' }));

// Detecta a BASE URL da Function (ex.: https://...cloudfunctions.net/api)
const detectFunctionsBaseUrl = (req: express.Request): string | undefined => {
  if (FUNCTIONS_BASE_URL && FUNCTIONS_BASE_URL.trim() !== '') return FUNCTIONS_BASE_URL;
  const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
  const host = req.get('host');
  if (!host) return undefined;
  // Ex.: originalUrl = "/api/clickup/init" => prefix = "/api"
  const original = req.originalUrl || '';
  const prefix = original.replace(/\/(clickup|gemini)\/.*/, '');
  return `${proto}://${host}${prefix || ''}`;
};

// ====== Middleware de autenticação Firebase (ID token) ======
const requireAuth: express.RequestHandler = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length)
      : null;
    if (!token) return res.status(401).send('Missing Authorization bearer token');
    const decoded = await getAuth().verifyIdToken(token);
    (req as any).uid = decoded.uid;
    next();
  } catch (e) {
    console.error('Auth error', e);
    res.status(401).send('Unauthorized');
  }
};

// ====== Helpers ======
const saveClickUpToken = async (uid: string, tokenObj: any) => {
  await db.collection('clickupTokens').doc(uid).set({
    ...tokenObj,
    updatedAt: new Date(),
  }, { merge: true });
};

const getClickUpToken = async (uid: string) => {
  const snap = await db.collection('clickupTokens').doc(uid).get();
  return snap.exists ? snap.data() as any : null;
};

const refreshClickUpTokenIfNeeded = async (uid: string) => {
  const token = await getClickUpToken(uid);
  if (!token) return null;
  // ClickUp tokens atualmente não expiram rapidamente, mas se houver refresh_token, implemente aqui.
  return token;
};

// ====== CLICKUP OAUTH FLOW ======
app.get('/clickup/init', requireAuth, async (req, res) => {
  if (!CLICKUP_CLIENT_ID) {
    console.error('CLICKUP_CLIENT_ID ausente. Configure os segredos do Functions.');
    return res.status(500).send('Configuração do ClickUp ausente. Ver README > Variáveis de ambiente & Segredos.');
  }
  const baseUrl = detectFunctionsBaseUrl(req);
  if (!baseUrl) {
    console.error('Não foi possível detectar FUNCTIONS_BASE_URL. Configure FUNCTIONS_BASE_URL ou acesse via domínio público das Functions.');
    return res.status(500).send('FUNCTIONS_BASE_URL ausente. Ver README > Variáveis de ambiente & Segredos.');
  }
  const redirectUri = `${baseUrl}/clickup/callback`;

  const uid = (req as any).uid as string;
  const state = Math.random().toString(36).slice(2);
  await db.collection('clickupStates').doc(state).set({ uid, createdAt: Date.now() }, { merge: true });

  const authUrl = `https://app.clickup.com/api?client_id=${encodeURIComponent(CLICKUP_CLIENT_ID)}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(state)}`;
  res.json({ url: authUrl });
});

app.get('/clickup/callback', async (req, res) => {
  if (!CLICKUP_CLIENT_ID || !CLICKUP_CLIENT_SECRET) {
    console.error('CLICKUP_CLIENT_ID/CLICKUP_CLIENT_SECRET ausentes. Configure os segredos do Functions.');
    return res.status(500).send('Configuração do ClickUp ausente. Ver README > Variáveis de ambiente & Segredos.');
  }
  const code = req.query.code as string | undefined;
  const state = req.query.state as string | undefined;
  if (!code || !state) return res.status(400).send('Missing code/state');

  const stateDoc = await db.collection('clickupStates').doc(state).get();
  if (!stateDoc.exists) return res.status(400).send('Invalid state');
  const { uid } = stateDoc.data() as any;

  // Troca o code por access token
  const tokenResp = await fetch('https://api.clickup.com/api/v2/oauth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: CLICKUP_CLIENT_ID,
      client_secret: CLICKUP_CLIENT_SECRET,
      code,
    }),
  });
  if (!tokenResp.ok) {
    const t = await tokenResp.text();
    console.error('ClickUp token exchange failed', t);
    return res.status(500).send('ClickUp token exchange failed');
  }
  const tokenJson = await tokenResp.json();
  await saveClickUpToken(uid, tokenJson);

  // Limpa state
  await db.collection('clickupStates').doc(state).delete().catch(() => {});

  res.status(200).send('ClickUp autorizado com sucesso. Você pode fechar esta aba e voltar ao app.');
});

app.get('/clickup/status', requireAuth, async (req, res) => {
  const uid = (req as any).uid as string;
  const token = await getClickUpToken(uid);
  res.json({ connected: !!token });
});

// ====== CLICKUP API PROXY (usando token do usuário) ======
const CLICKUP_API_BASE = 'https://api.clickup.com/api/v2';

const callClickUp = async (uid: string, endpoint: string) => {
  const token = await refreshClickUpTokenIfNeeded(uid);
  if (!token?.access_token) throw new Error('Missing ClickUp access token');
  const resp = await fetch(`${CLICKUP_API_BASE}${endpoint}`, {
    headers: {
      Authorization: token.access_token,
      'Content-Type': 'application/json'
    }
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`ClickUp error: ${resp.status} ${text}`);
  }
  return await resp.json();
};

app.get('/clickup/teams', requireAuth, async (req, res) => {
  try {
    const uid = (req as any).uid as string;
    const data = await callClickUp(uid, '/team');
    res.json(data);
  } catch (e: any) {
    res.status(500).send(e.message || 'ClickUp teams error');
  }
});

app.get('/clickup/spaces/:teamId', requireAuth, async (req, res) => {
  try {
    const uid = (req as any).uid as string;
    const data = await callClickUp(uid, `/team/${req.params.teamId}/space?archived=false`);
    res.json(data);
  } catch (e: any) {
    res.status(500).send(e.message || 'ClickUp spaces error');
  }
});

app.get('/clickup/folders/:spaceId', requireAuth, async (req, res) => {
  try {
    const uid = (req as any).uid as string;
    const data = await callClickUp(uid, `/space/${req.params.spaceId}/folder?archived=false`);
    res.json(data);
  } catch (e: any) {
    res.status(500).send(e.message || 'ClickUp folders error');
  }
});

app.get('/clickup/lists/:folderId', requireAuth, async (req, res) => {
  try {
    const uid = (req as any).uid as string;
    const data = await callClickUp(uid, `/folder/${req.params.folderId}/list?archived=false`);
    res.json(data);
  } catch (e: any) {
    res.status(500).send(e.message || 'ClickUp lists error');
  }
});

app.get('/clickup/tasks/:listId', requireAuth, async (req, res) => {
  try {
    const uid = (req as any).uid as string;
    const page = req.query.page || '0';
    const data = await callClickUp(uid, `/list/${req.params.listId}/task?archived=false&include_closed=true&subtasks=true&page=${page}&include_timl=true`);
    res.json(data);
  } catch (e: any) {
    res.status(500).send(e.message || 'ClickUp tasks error');
  }
});

app.get('/clickup/task-comments/:taskId', requireAuth, async (req, res) => {
  try {
    const uid = (req as any).uid as string;
    const data = await callClickUp(uid, `/task/${req.params.taskId}/comment`);
    res.json(data);
  } catch (e: any) {
    res.status(500).send(e.message || 'ClickUp comments error');
  }
});

app.get('/clickup/custom-task-types/:teamId', requireAuth, async (req, res) => {
  try {
    const uid = (req as any).uid as string;
    const data = await callClickUp(uid, `/team/${req.params.teamId}/custom_item`);
    res.json(data);
  } catch (e: any) {
    res.status(500).send(e.message || 'ClickUp custom types error');
  }
});

// ====== GEMINI DESATIVADO NO BACKEND ======
// As rotas abaixo foram descontinuadas. O cliente deve chamar o Gemini diretamente usando a chave do usuário.
app.post('/gemini/generateTaskSummaries', requireAuth, async (_req, res) => {
  res.status(410).json({ error: 'Gemini no backend foi descontinuado. Use o cliente com a sua API key do Gemini.' });
});

app.post('/gemini/generateFinalSummary', requireAuth, async (_req, res) => {
  res.status(410).json({ error: 'Gemini no backend foi descontinuado. Use o cliente com a sua API key do Gemini.' });
});

export const api = onRequest({ region: 'us-central1', cors: true }, app);
