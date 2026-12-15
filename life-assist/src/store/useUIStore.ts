import { create } from 'zustand';
import { createId } from '@/lib/id';
import type { ToastMessage } from '@/types';

export type ModalName =
  | 'addTask'
  | 'addNote'
  | 'addAlarm'
  | 'editMorningAlarm'
  | 'addHabit'
  | 'addGoal'
  | 'addEvent'
  | null;

type ModalPayload = string | { date?: string; time?: string; eventId?: string };

interface UIState {
  toasts: ToastMessage[];
  activeModal: ModalName;
  modalPayload: ModalPayload | null;
  showToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  openModal: (modal: Exclude<ModalName, null>, payload?: ModalPayload) => void;
  closeModal: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  toasts: [],
  activeModal: null,
  modalPayload: null,
  showToast: (text, tone = 'default') => {
    const id = createId();
    set((state) => ({ toasts: [...state.toasts, { id, text, tone }] }));
    setTimeout(() => {
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, 3200);
  },
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
  openModal: (modal, payload) => set({ activeModal: modal, modalPayload: payload ?? null }),
  closeModal: () => set({ activeModal: null, modalPayload: null }),
}));

