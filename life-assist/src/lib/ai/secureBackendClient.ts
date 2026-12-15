import type { AiClient, AiTurn, AiTool } from './types';
import { getAppCheckToken, getFirebaseIdToken } from '@/lib/firebase';

/**
 * Production client: calls the Firebase Function in functions/src/index.ts
 * instead of Gemini directly. The API key lives only on the server; this
 * class never sees it. See functions/README.md for deployment.
 */
export class SecureBackendClient implements AiClient {
  label = 'LifeAssist server';

  constructor(private apiUrl: string) {}

  isConfigured() {
    return this.apiUrl.trim().length > 0;
  }

  async send(history: AiTurn[], prompt: string, tools?: AiTool[]): Promise<string> {
    const [appCheckToken, idToken] = await Promise.all([
      getAppCheckToken(),
      getFirebaseIdToken(),
    ]);

    if (!idToken) {
      throw new Error('Sign in to your Jelly account to use the cloud assistant.');
    }
    if (!appCheckToken) {
      throw new Error('Cloud assistant security is not configured. Add the Firebase App Check site key.');
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      'X-Firebase-AppCheck': appCheckToken,
    };

    const declarations = tools?.map((tool) => ({
      name: tool.name,
      description: tool.description,
      parameters: tool.parameters,
    }));
    let continuation: { modelTurn: unknown; toolResults: Array<{ name: string; output: string }> } | undefined;

    // The server chooses tools; this client executes them against local stores.
    for (let turn = 0; turn < 8; turn += 1) {
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({ history, prompt, tools: declarations, continuation }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(result?.error ?? `Request failed (${response.status}).`);
      }
      if (typeof result?.text === 'string' && result.text.trim()) return result.text;
      if (!Array.isArray(result?.toolCalls) || !result?.modelTurn || !tools?.length) {
        throw new Error('The assistant returned an empty response. Try rephrasing.');
      }

      const toolResults: Array<{ name: string; output: string }> = [];
      for (const call of result.toolCalls as Array<{ name?: string; args?: unknown }>) {
        const tool = tools.find((item) => item.name === call?.name);
        if (!tool) {
          toolResults.push({ name: call?.name ?? 'unknown', output: 'Error: tool not found.' });
          continue;
        }
        try {
          toolResults.push({ name: tool.name, output: await tool.execute(call.args ?? {}) });
        } catch (error) {
          toolResults.push({
            name: tool.name,
            output: `Error executing tool: ${error instanceof Error ? error.message : 'Unknown error.'}`,
          });
        }
      }
      continuation = { modelTurn: result.modelTurn, toolResults };
    }

    throw new Error('The assistant reached its tool-call limit. Try a simpler request.');
  }
}

