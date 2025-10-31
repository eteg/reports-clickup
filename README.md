# Guia de Configuração: Firebase Auth (Google), OAuth2 ClickUp e Gemini no Cliente

Este projeto foi preparado para:
- Autenticação: "Sign in with Google" (Firebase Authentication)
- Autorização ClickUp: OAuth2 completo com troca de código via Cloud Function e armazenamento dos tokens no Firestore por usuário
- Acesso ao Gemini: feito no cliente usando a sua Gemini API Key (Google AI Studio) — sem uso de Vertex AI no backend

Atenção: agora TODAS as configurações sensíveis são feitas por variáveis de ambiente (no build do frontend e em runtime no backend). Não existem mais placeholders hardcoded no código.

## 1) Pré‑requisitos
- Node.js LTS (v18+)
- Uma conta Firebase com um projeto criado
- Firestore habilitado no projeto Firebase
- Um App OAuth no ClickUp (client_id e client_secret)
- Uma conta no Google AI Studio e uma Gemini API Key para uso no cliente (https://aistudio.google.com/app/apikey)

## 2) Frontend (.env Vite)
- Copie o arquivo `.env.example` para `.env.local` e preencha com os valores do seu app Web do Firebase e da URL das Functions.
- Variáveis suportadas (todas públicas, pois o frontend é distribuído ao cliente):
  - `VITE_FIREBASE_API_KEY`
  - `VITE_FIREBASE_AUTH_DOMAIN`
  - `VITE_FIREBASE_PROJECT_ID`
  - `VITE_FIREBASE_STORAGE_BUCKET`
  - `VITE_FIREBASE_MESSAGING_SENDER_ID`
  - `VITE_FIREBASE_APP_ID`
  - `VITE_FUNCTIONS_BASE_URL` (ex.: `https://us-central1-SEU_PROJECT_ID.cloudfunctions.net/api`)
- O arquivo `firebase.ts` lê essas variáveis em tempo de build via `import.meta.env`. Em desenvolvimento, mensagens claras aparecerão no console se alguma variável estiver ausente.

## 3) Backend: Cloud Functions (TypeScript)
Pasta: `functions/`

### 3.1) Segredos (Secret Manager)
Defina os segredos do ClickUp usando o Firebase CLI (ou via Console Firebase > Build > Functions > Secrets):

```bash
firebase functions:secrets:set CLICKUP_CLIENT_ID
firebase functions:secrets:set CLICKUP_CLIENT_SECRET
```

Esses segredos serão injetados em `process.env.CLICKUP_CLIENT_ID` e `process.env.CLICKUP_CLIENT_SECRET` em runtime.

### 3.2) Variáveis de ambiente (não-segredos)
- `FUNCTIONS_BASE_URL` (opcional): a aplicação TENTA detectar automaticamente a URL pública da Function (incluindo o nome exportado, ex.: `/api`). Se preferir, você pode definir manualmente essa variável (ex.: `https://us-central1-SEU_PROJECT_ID.cloudfunctions.net/api`).

### 3.3) Redirect URI do ClickUp
- Após o deploy, obtenha a URL pública da sua função HTTP exportada como `api` (mostrada no output do deploy). O callback deve ser:
  - `${PUBLIC_FUNCTION_URL}/clickup/callback`
  - Exemplo: `https://us-central1-SEU_PROJECT_ID.cloudfunctions.net/api/clickup/callback`
- Configure essa URL no seu App OAuth do ClickUp.

### Endpoints (`functions/src/index.ts`)
- `GET /clickup/init` (autenticado): Gera URL de autorização do ClickUp
- `GET /clickup/callback`: Recebe `code` do ClickUp, troca por token e salva em `Firestore (clickupTokens/{uid})`
- `GET /clickup/status` (autenticado): Indica se o usuário conectou o ClickUp
- Proxies autenticados da API ClickUp usando o token do usuário:
  - `GET /clickup/teams`
  - `GET /clickup/spaces/:teamId`
  - `GET /clickup/folders/:spaceId`
  - `GET /clickup/lists/:folderId`
  - `GET /clickup/tasks/:listId?page=N`
  - `GET /clickup/task-comments/:taskId`
  - `GET /clickup/custom-task-types/:teamId`
- Gemini no backend: descontinuado (retorna 410). O Gemini agora é chamado diretamente do cliente com a sua API Key.

Observações:
- As Functions usam `applicationDefault()` para credenciais do Google Cloud. No Firebase, isso já usa a service account do projeto.

### Instalação e Deploy (exemplo com Firebase CLI)
1. Dentro da pasta raiz do projeto:
   - `npm install`
   - `cd functions && npm install && cd ..`
2. Faça login no Firebase CLI e selecione o projeto:
   - `firebase login`
   - `firebase use <SEU_PROJECT_ID>`
3. Defina os segredos (uma única vez por projeto ou quando trocar valores):
   - `firebase functions:secrets:set CLICKUP_CLIENT_ID`
   - `firebase functions:secrets:set CLICKUP_CLIENT_SECRET`
4. Build e deploy das Functions:
   - `cd functions && npm run build && cd ..`
   - `firebase deploy --only functions`

## 4) Fluxo no Frontend
Você já possui serviços para consumir o backend:
- `services/clickupAuthService.ts`
  - `startClickUpOAuth()` → retorna a URL para redirecionar o usuário ao ClickUp
  - `getClickUpConnectionStatus()` → retorna `{ connected: boolean }`
- `services/clickupService.ts` (atualizado)
  - Se você NÃO passar `apiKey`, ele usa automaticamente o backend autenticado (token do ClickUp salvo por usuário)
- `services/geminiService.ts` (atualizado)
  - Ignora a chave de API; as chamadas vão para o backend (Functions) que aciona o Gemini via Vertex AI com as permissões do projeto

Sugestão de UI mínima (exemplo):
```tsx
import { signInWithGoogle, logout, onUserChanged } from './services/firebaseAuth';
import { startClickUpOAuth, getClickUpConnectionStatus } from './services/clickupAuthService';

// ... em um useEffect, para acompanhar usuário logado
useEffect(() => onUserChanged(setUser), []);

// botão de login
<button onClick={signInWithGoogle}>Entrar com Google</button>
<button onClick={logout}>Sair</button>

// conectar ClickUp (após logado)
const connectClickUp = async () => {
  const { connected } = await getClickUpConnectionStatus();
  if (!connected) {
    const url = await startClickUpOAuth();
    window.open(url, '_blank'); // usuário autoriza e fecha a aba
  }
};
<button onClick={connectClickUp}>Conectar ClickUp</button>
```

Após o login e conexão do ClickUp:
- Chame os serviços do ClickUp sem `apiKey` para usar o backend; ex.: `getTeams(undefined)`.
- Para gerar o resumo, `generateTaskSummaries(..., '')` e `generateFinalSummary(prompt, '')` — o valor da chave é ignorado.

## 5) Mantendo compatibilidade (opcional)
- O projeto ainda aceita o fluxo antigo com `ClickUp API Key` diretamente do cliente.
- O campo de chave do Gemini pode ser removido do UI (recomendado), pois o backend já assume as permissões do projeto.

## 6) Variáveis de ambiente (resumo)
Frontend (`.env.local`):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FUNCTIONS_BASE_URL`

Backend (Functions):
- Segredos: `CLICKUP_CLIENT_ID`, `CLICKUP_CLIENT_SECRET` (via Secret Manager)
- Não-segredos (opcionais): `VERTEX_LOCATION` (default `us-central1`), `FUNCTIONS_BASE_URL` (se não quiser usar auto-detecção)

## 7) Rodar localmente o Frontend
1. Instale as dependências: `npm install`
2. Crie `.env.local` a partir de `.env.example` e preencha os valores (Firebase Web + `VITE_FUNCTIONS_BASE_URL`).
3. Rode o app: `npm run dev`

Se ainda não tiver feito o deploy das Functions, os botões de conexão e chamadas autenticadas retornarão 401/404. Faça o deploy e a configuração de segredos para habilitar o fluxo completo.
