import { expect, it, vi } from 'vitest';
import { usePwaStore } from '@/store/usePwaStore';

it('uses each installation prompt once even when triggered twice', async () => {
  const prompt = vi.fn().mockResolvedValue(undefined);
  const event = Object.assign(new Event('beforeinstallprompt'), {
    prompt,
    userChoice: Promise.resolve({ outcome: 'accepted' as const }),
  });
  usePwaStore.getState().setDeferredPrompt(event);

  const first = usePwaStore.getState().triggerInstall();
  const second = usePwaStore.getState().triggerInstall();

  await expect(first).resolves.toBe(true);
  await expect(second).resolves.toBe(false);
  expect(prompt).toHaveBeenCalledTimes(1);
  expect(usePwaStore.getState().isInstallable).toBe(false);
});

