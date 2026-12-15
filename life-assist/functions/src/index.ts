import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { logger } from 'firebase-functions';
import { initializeApp } from 'firebase-admin/app';
import { getAppCheck } from 'firebase-admin/app-check';
import { getAuth } from 'firebase-admin/auth';

initializeApp();
const geminiApiKey = defineSecret('GEMINI_API_KEY');

const MODEL = 'gemini-2.5-flash';
const MAX_HISTORY_TURNS = 20;
const MAX_MESSAGE_CHARS = 2000;

interface ChatTurn {
  role: 'user' | 'model';
  text: string;
}

interface ChatRequestBody {
  history?: ChatTurn[];
  prompt?: string;
  tools?: ToolDeclaration[];
  continuation?: ToolContinuation;
}

interface ToolDeclaration {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

interface ToolContinuation {
  modelTurn: { role?: string; parts?: unknown[] };
  toolResults: Array<{ name: string; output: string }>;
}

function isValidTurn(t: unknown): t is ChatTurn {
  if (typeof t !== 'object' || t === null) return false;
  const turn = t as Record<string, unknown>;
  return (
    (turn.role === 'user' || turn.role === 'model') &&
    typeof turn.text === 'string' &&
    turn.text.length <= MAX_MESSAGE_CHARS
  );
}

function isToolDeclaration(t: unknown): t is ToolDeclaration {
  if (typeof t !== 'object' || t === null) return false;
  const tool = t as Record<string, unknown>;
  return typeof tool.name === 'string' && /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(tool.name)
    && typeof tool.description === 'string' && tool.description.length <= 500
    && typeof tool.parameters === 'object' && tool.parameters !== null && !Array.isArray(tool.parameters);
}

function isValidContinuation(t: unknown): t is ToolContinuation {
  if (typeof t !== 'object' || t === null) return false;
  const continuation = t as Record<string, unknown>;
  const modelTurn = continuation.modelTurn as Record<string, unknown> | null;
  return typeof modelTurn === 'object' && modelTurn !== null
    && Array.isArray(modelTurn.parts) && modelTurn.parts.length <= 16
    && Array.isArray(continuation.toolResults) && continuation.toolResults.length <= 16
    && continuation.toolResults.every((result) => {
      if (typeof result !== 'object' || result === null) return false;
      const item = result as Record<string, unknown>;
      return typeof item.name === 'string' && typeof item.output === 'string' && item.output.length <= 4000;
    });
}

/**
 * POST { history: ChatTurn[], prompt: string } -> { text: string }
 *
 * This is the seam the client's AiClient interface (src/lib/ai/types.ts)
 * was built for - the frontend's SecureBackendClient calls this instead of
 * Gemini directly, so the API key never reaches a browser.
 *
 * Firebase App Check is verified here because the built-in
 * enforceAppCheck option applies to callable functions, not onRequest.
 *   - Request size/shape is validated before anything reaches Gemini.
 */
export const assistantChat = onRequest(
  {
    secrets: [geminiApiKey],
    cors: true,
    region: 'us-central1',
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Use POST.' });
      return;
    }

    const authorization = req.get('Authorization') ?? '';
    const bearerToken = /^Bearer\s+(.+)$/i.exec(authorization)?.[1];
    if (!bearerToken) {
      res.status(401).json({ error: 'Sign in to use the assistant.' });
      return;
    }
    try {
      const user = await getAuth().verifyIdToken(bearerToken);
      if (user.firebase?.sign_in_provider === 'anonymous') {
        res.status(403).json({ error: 'Create a Jelly account to use the cloud assistant.' });
        return;
      }
    } catch {
      res.status(401).json({ error: 'Your session is invalid or expired. Sign in again.' });
      return;
    }

    const appCheckToken = req.get('X-Firebase-AppCheck');
    if (!appCheckToken) {
      res.status(401).json({ error: 'App Check verification failed.' });
      return;
    }
    try {
      await getAppCheck().verifyToken(appCheckToken);
    } catch {
      res.status(401).json({ error: 'App Check verification failed.' });
      return;
    }

    const allowedOrigin = process.env.ALLOWED_ORIGIN;
    const origin = req.get('origin');
    if (allowedOrigin && origin && origin !== allowedOrigin) {
      res.status(403).json({ error: 'Origin not allowed.' });
      return;
    }

    const body = req.body as ChatRequestBody | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Invalid request body.' });
      return;
    }
    const prompt = body.prompt;
    const history = body.history ?? [];
    const tools = body.tools ?? [];

    if (typeof prompt !== 'string' || prompt.length === 0 || prompt.length > MAX_MESSAGE_CHARS) {
      res.status(400).json({ error: 'Invalid prompt.' });
      return;
    }
    if (!Array.isArray(history) || history.length > MAX_HISTORY_TURNS || !history.every(isValidTurn)) {
      res.status(400).json({ error: 'Invalid history.' });
      return;
    }
    if (!Array.isArray(tools) || tools.length > 32 || !tools.every(isToolDeclaration)) {
      res.status(400).json({ error: 'Invalid tools.' });
      return;
    }
    if (body.continuation !== undefined && !isValidContinuation(body.continuation)) {
      res.status(400).json({ error: 'Invalid tool continuation.' });
      return;
    }

    try {
      const contents: Array<Record<string, unknown>> = [...history, { role: 'user' as const, text: prompt }].map((turn) => ({
        role: turn.role,
        parts: [{ text: turn.text }],
      }));

      if (body.continuation) {
        contents.push(body.continuation.modelTurn);
        contents.push({
          role: 'user',
          parts: body.continuation.toolResults.map((result) => ({
            functionResponse: { name: result.name, response: { output: result.output } },
          })),
        });
      }

      const generationConfig: Record<string, unknown> = {
        contents,
        systemInstruction: {
          parts: [{ text: 'You are Jelly, a concise, calm, helpful personal assistant. Use available tools to perform requested actions. Never claim an action succeeded unless its tool result confirms it.' }],
        },
      };
      if (tools.length > 0) {
        generationConfig.tools = [{ functionDeclarations: tools }];
      }

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${geminiApiKey.value()}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(generationConfig),
        }
      );

      if (!response.ok) {
        logger.error('Gemini API error', { status: response.status });
        res.status(502).json({ error: 'The assistant is temporarily unavailable.' });
        return;
      }

      const result = (await response.json()) as {
        candidates?: { content?: { role?: string; parts?: { text?: string; functionCall?: { name: string; args?: Record<string, unknown> } }[] } }[];
      };
      const content = result.candidates?.[0]?.content;
      const functionCalls = content?.parts?.flatMap((part) => part.functionCall ? [part.functionCall] : []) ?? [];
      if (functionCalls.length > 0 && content) {
        res.status(200).json({ toolCalls: functionCalls, modelTurn: content });
        return;
      }
      const text = content?.parts?.map((part) => part.text).filter(Boolean).join('\n');

      if (!text) {
        res.status(502).json({ error: 'The assistant returned an empty response.' });
        return;
      }

      res.status(200).json({ text });
    } catch (err) {
      logger.error('assistantChat failed', err);
      res.status(500).json({ error: 'Something went wrong.' });
    }
  }
);

