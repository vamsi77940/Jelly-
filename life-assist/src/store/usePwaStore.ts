import { create } from 'zustand';

export interface InstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  deferredPrompt: InstallPromptEvent | null;
  isInstallable: boolean;
  setDeferredPrompt: (prompt: InstallPromptEvent) => void;
  clearDeferredPrompt: () => void;
  triggerInstall: () => Promise<boolean>;
}

export const usePwaStore = create<PwaState>((set, get) => ({
  deferredPrompt: null,
  isInstallable: false,
  setDeferredPrompt: (prompt) => set({ deferredPrompt: prompt, isInstallable: true }),
  clearDeferredPrompt: () => set({ deferredPrompt: null, isInstallable: false }),
  triggerInstall: async () => {
    const prompt = get().deferredPrompt;
    if (!prompt) return false;
    get().clearDeferredPrompt();

    try {
      await prompt.prompt();
      const choiceResult = await prompt.userChoice;
      return choiceResult.outcome === 'accepted';
    } catch (err) {
      console.error('[PWA] Installation prompt failed:', err);
      return false;
    }
  },
}));

