import { create } from 'zustand';
import { readJSON, writeJSON } from '@/lib/storage';

import { toLocalDateString } from '@/lib/time';

function todayKey(): string {
  return toLocalDateString();
}

export interface BestDay {
  date: string;
  xp: number;
}

interface ProgressState {
  dailyXp: Record<string, number>; // dateKey -> xp earned that day
  peakStreak: number; // longest daily-activity streak ever reached
  rewardedHabitCheckIns: string[];
  rewardedTaskCompletions: string[];
  rewardedGoalMilestones: string[];
  hydrate: () => void;
  addXp: (amount: number) => void;
  awardHabitCheckIn: (habitId: string, date: string) => boolean;
  awardTaskCompletion: (taskId: string) => boolean;
  awardGoalMilestone: (goalId: string, milestoneId: string) => boolean;
  totalXp: () => number;
  currentStreak: () => number;
  bestDay: () => BestDay | null;
}

function persist(dailyXp: Record<string, number>, peakStreak: number) {
  writeJSON('progressDailyXp', dailyXp);
  writeJSON('progressPeakStreak', peakStreak);
}

function computeStreak(dailyXp: Record<string, number>): number {
  let streak = 0;
  const cursor = new Date();
  const hasToday = (dailyXp[todayKey()] ?? 0) > 0;
  if (!hasToday) cursor.setDate(cursor.getDate() - 1);
  while ((dailyXp[toLocalDateString(cursor)] ?? 0) > 0) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export const useProgressStore = create<ProgressState>((set, get) => ({
  dailyXp: readJSON<Record<string, number>>('progressDailyXp', {}),
  peakStreak: readJSON<number>('progressPeakStreak', 0),
  rewardedHabitCheckIns: readJSON<string[]>('progressHabitRewards', []),
  rewardedTaskCompletions: readJSON<string[]>('progressTaskRewards', []),
  rewardedGoalMilestones: readJSON<string[]>('progressGoalRewards', []),

  hydrate: () =>
    set({
      dailyXp: readJSON<Record<string, number>>('progressDailyXp', {}),
      peakStreak: readJSON<number>('progressPeakStreak', 0),
      rewardedHabitCheckIns: readJSON<string[]>('progressHabitRewards', []),
      rewardedTaskCompletions: readJSON<string[]>('progressTaskRewards', []),
      rewardedGoalMilestones: readJSON<string[]>('progressGoalRewards', []),
    }),

  addXp: (amount) => {
    const today = todayKey();
    const dailyXp = { ...get().dailyXp, [today]: (get().dailyXp[today] ?? 0) + amount };
    const streak = computeStreak(dailyXp);
    const peakStreak = Math.max(get().peakStreak, streak);
    set({ dailyXp, peakStreak });
    persist(dailyXp, peakStreak);
  },

  awardHabitCheckIn: (habitId, date) => {
    const rewardKey = `${habitId}:${date}`;
    const rewards = get().rewardedHabitCheckIns;
    if (rewards.includes(rewardKey)) return false;

    const rewardedHabitCheckIns = [...rewards, rewardKey];
    set({ rewardedHabitCheckIns });
    writeJSON('progressHabitRewards', rewardedHabitCheckIns);
    get().addXp(5);
    return true;
  },

  awardTaskCompletion: (taskId) => {
    const rewards = get().rewardedTaskCompletions;
    if (rewards.includes(taskId)) return false;
    const rewardedTaskCompletions = [...rewards, taskId];
    set({ rewardedTaskCompletions });
    writeJSON('progressTaskRewards', rewardedTaskCompletions);
    get().addXp(10);
    return true;
  },

  awardGoalMilestone: (goalId, milestoneId) => {
    const rewardKey = `${goalId}:${milestoneId}`;
    const rewards = get().rewardedGoalMilestones;
    if (rewards.includes(rewardKey)) return false;
    const rewardedGoalMilestones = [...rewards, rewardKey];
    set({ rewardedGoalMilestones });
    writeJSON('progressGoalRewards', rewardedGoalMilestones);
    get().addXp(10);
    return true;
  },

  totalXp: () => Object.values(get().dailyXp).reduce((sum, v) => sum + v, 0),

  currentStreak: () => computeStreak(get().dailyXp),

  bestDay: () => {
    const entries = Object.entries(get().dailyXp);
    if (entries.length === 0) return null;
    const [date, xp] = entries.reduce((best, cur) => (cur[1] > best[1] ? cur : best));
    return { date, xp };
  },
}));

