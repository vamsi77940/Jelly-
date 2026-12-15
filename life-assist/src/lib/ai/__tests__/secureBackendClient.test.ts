import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SecureBackendClient } from '@/lib/ai/secureBackendClient';
import * as firebase from '@/lib/firebase';

vi.mock('@/lib/firebase', () => ({
  getAppCheckToken: vi.fn(),
  getFirebaseIdToken: vi.fn(),
  isSecureBackendConfigured: vi.fn(),
}));

describe('SecureBackendClient', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    vi.mocked(firebase.getAppCheckToken).mockResolvedValue('fake-app-check-token');
    vi.mocked(firebase.getFirebaseIdToken).mockResolvedValue('fake-id-token');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('isConfigured is false for an empty URL', () => {
    expect(new SecureBackendClient('').isConfigured()).toBe(false);
  });

  it('isConfigured is true when a URL is set', () => {
    expect(new SecureBackendClient('https://example.com/chat').isConfigured()).toBe(true);
  });

  it('sends Firebase Auth and App Check tokens and returns the response text', async () => {

    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ text: 'Hello from the assistant' }),
    });

    const client = new SecureBackendClient('https://example.com/chat');
    const result = await client.send([], 'hi');

    expect(result).toBe('Hello from the assistant');
    const [, options] = fetchMock.mock.calls[0];
    expect(options.headers.Authorization).toBe('Bearer fake-id-token');
    expect(options.headers['X-Firebase-AppCheck']).toBe('fake-app-check-token');
  });

  it('requires a signed-in Firebase account', async () => {
    vi.mocked(firebase.getFirebaseIdToken).mockResolvedValue(null);
    await expect(new SecureBackendClient('https://example.com/chat').send([], 'hi'))
      .rejects.toThrow('Sign in to your Jelly account');
  });

  it('requires App Check configuration', async () => {
    vi.mocked(firebase.getAppCheckToken).mockResolvedValue(null);
    await expect(new SecureBackendClient('https://example.com/chat').send([], 'hi'))
      .rejects.toThrow('Firebase App Check site key');
  });

  it('executes returned tools and continues until the assistant responds', async () => {
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          toolCalls: [{ name: 'createTask', args: { title: 'Read' } }],
          modelTurn: { role: 'model', parts: [{ functionCall: { name: 'createTask', args: { title: 'Read' } } }] },
        }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ text: 'Task created.' }) });
    const execute = vi.fn().mockReturnValue('Created task Read.');

    const result = await new SecureBackendClient('https://example.com/chat').send([], 'add a task', [
      { name: 'createTask', description: 'Create a task', parameters: { type: 'object' }, execute },
    ]);

    expect(result).toBe('Task created.');
    expect(execute).toHaveBeenCalledWith({ title: 'Read' });
    const secondRequest = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(secondRequest.continuation.toolResults).toEqual([
      { name: 'createTask', output: 'Created task Read.' },
    ]);
  });

  it('throws the server-provided error message on a non-ok response', async () => {
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: 'Origin not allowed.' }),
    });

    const client = new SecureBackendClient('https://example.com/chat');
    await expect(client.send([], 'hi')).rejects.toThrow('Origin not allowed.');
  });

  it('throws a clear error when the response has no text', async () => {
    const fetchMock = fetch as unknown as ReturnType<typeof vi.fn>;
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });

    const client = new SecureBackendClient('https://example.com/chat');
    await expect(client.send([], 'hi')).rejects.toThrow('empty response');
  });
});

