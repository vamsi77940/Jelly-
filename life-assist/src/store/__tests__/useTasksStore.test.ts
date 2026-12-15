import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

async function freshStores() {
  vi.resetModules();
  const [{ useTasksStore }, { useProgressStore }] = await Promise.all([
    import('@/store/useTasksStore'),
    import('@/store/useProgressStore'),
  ]);
  return { useTasksStore, useProgressStore };
}

describe('useTasksStore', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 15, 12));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('prevents duplicate incomplete tasks and awards completion XP once across UI entry points', async () => {
    const { useTasksStore, useProgressStore } = await freshStores();
    const task = useTasksStore.getState().addTask({
      title: 'Read chapter', dueDate: '2026-07-15', dueTime: null, priority: 'medium',
    });

    expect(() => useTasksStore.getState().addTask({
      title: ' read chapter ', dueDate: '2026-07-15', dueTime: null, priority: 'high',
    })).toThrow('matching incomplete task');

    useTasksStore.getState().toggleTask(task.id);
    useTasksStore.getState().toggleTask(task.id);
    useTasksStore.getState().toggleTask(task.id);

    expect(useProgressStore.getState().totalXp()).toBe(10);
    expect(useTasksStore.getState().tasks[0].completed).toBe(true);
  });
});

