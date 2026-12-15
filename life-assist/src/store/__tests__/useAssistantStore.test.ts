import { expect, it, vi } from 'vitest';
import { useAssistantStore } from '@/store/useAssistantStore';
import { UnconfiguredAiClient } from '@/lib/ai/types';

it('preserves the provider reply without adding an action confirmation', async () => {
  const text = 'I could not update your schedule. The requested goal was missing. '.repeat(5);
  const send = vi.spyOn(UnconfiguredAiClient.prototype, 'send').mockResolvedValue(text);
  try {
    await useAssistantStore.getState().sendMessage('Update my schedule');
    expect(useAssistantStore.getState().messages.slice(-1)[0]?.text).toBe(text);
  } finally {
    send.mockRestore();
  }
});

