import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

async function freshGoalsStore() {
  vi.resetModules();
  const { useGoalsStore } = await import('@/store/useGoalsStore');
  return useGoalsStore;
}

describe('useGoalsStore local date handling', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 15, 12)); // local Wednesday, July 15
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reschedules an overdue weekly goal to the local Monday and resets milestones', async () => {
    const store = await freshGoalsStore();
    store.getState().addGoal({
      title: 'Study',
      goalType: 'weekly',
      targetDate: null,
      weekOf: '2026-07-06',
      monthOf: null,
      milestoneTexts: ['Review notes', 'Practice questions'],
      autoReschedule: true,
    });

    store.getState().toggleMilestone(store.getState().goals[0].id, store.getState().goals[0].milestones[0].id);
    const [rescheduled] = store.getState().rescheduleOverdue();

    expect(rescheduled.weekOf).toBe('2026-07-13');
    expect(rescheduled.milestones.every((milestone) => !milestone.completed)).toBe(true);
  });
});

