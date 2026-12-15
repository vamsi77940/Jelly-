import { create } from 'zustand';
import { readJSON, writeJSON } from '@/lib/storage';
import { createId } from '@/lib/id';
import type { CalendarEvent, EventCategory } from '@/types';

interface NewEventInput {
  title: string;
  date: string;
  time: string | null;
  category: EventCategory;
}

interface CalendarState {
  events: CalendarEvent[];
  hydrate: () => void;
  addEvent: (input: NewEventInput) => CalendarEvent;
  updateEvent: (id: string, updates: Partial<NewEventInput>) => void;
  deleteEvent: (id: string) => void;
}

function persist(events: CalendarEvent[]) {
  writeJSON('calendarEvents', events);
}

export const useCalendarStore = create<CalendarState>((set, get) => ({
  events: readJSON<CalendarEvent[]>('calendarEvents', []),

  hydrate: () => set({ events: readJSON<CalendarEvent[]>('calendarEvents', []) }),

  addEvent: (input) => {
    const title = input.title.trim();
    if (!title || !input.date) throw new Error('Event title and date are required.');
    const duplicate = get().events.some((event) =>
      event.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase()
      && event.date === input.date
      && event.time === input.time
    );
    if (duplicate) throw new Error('A matching event already exists on this date and time.');

    const event: CalendarEvent = {
      id: createId(),
      title,
      date: input.date,
      time: input.time,
      category: input.category,
      createdAt: new Date().toISOString(),
    };
    const events = [...get().events, event];
    set({ events });
    persist(events);
    return event;
  },

  updateEvent: (id, updates) => {
    const current = get().events.find((event) => event.id === id);
    if (!current) return;
    const title = updates.title?.trim() ?? current.title;
    const date = updates.date ?? current.date;
    const time = updates.time === undefined ? current.time : updates.time;
    if (!title || !date) throw new Error('Event title and date are required.');
    const duplicate = get().events.some((event) =>
      event.id !== id
      && event.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase()
      && event.date === date
      && event.time === time
    );
    if (duplicate) throw new Error('A matching event already exists on this date and time.');
    const events = get().events.map((event) =>
      event.id === id ? { ...event, ...updates, title, date, time } : event
    );
    set({ events });
    persist(events);
  },

  deleteEvent: (id) => {
    const events = get().events.filter((e) => e.id !== id);
    set({ events });
    persist(events);
  },
}));

