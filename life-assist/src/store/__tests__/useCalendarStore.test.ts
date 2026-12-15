import { beforeEach, describe, expect, it, vi } from 'vitest';

async function freshCalendarStore() {
  vi.resetModules();
  const { useCalendarStore } = await import('@/store/useCalendarStore');
  return useCalendarStore;
}

describe('useCalendarStore', () => {
  beforeEach(() => localStorage.clear());

  it('rejects duplicate events while allowing different times on the same date', async () => {
    const store = await freshCalendarStore();
    const first = store.getState().addEvent({
      title: 'Study group', date: '2026-07-15', time: '18:00', category: 'study',
    });
    expect(() => store.getState().addEvent({
      title: ' study group ', date: '2026-07-15', time: '18:00', category: 'personal',
    })).toThrow('matching event');

    const second = store.getState().addEvent({
      title: 'Study group', date: '2026-07-15', time: '19:00', category: 'study',
    });
    expect(store.getState().events.map((event) => event.id)).toEqual([first.id, second.id]);

    store.getState().updateEvent(first.id, { title: 'Evening study', time: '18:30' });
    expect(store.getState().events[0]).toMatchObject({ title: 'Evening study', time: '18:30' });
    expect(() => store.getState().updateEvent(first.id, { title: second.title, time: second.time }))
      .toThrow('matching event');
  });
});

