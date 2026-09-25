import { create } from 'zustand';

import { playAlert } from '@/system/sounds';

import { useSettingsStore } from './settings';

export interface AppNotification {
  id: string;
  /** App that sent it, or "system". */
  appId: string;
  title: string;
  body?: string;
  time: number;
  /** Called when the notification is clicked. */
  onClick?: () => void;
}

interface NotificationsState {
  items: AppNotification[];
  /** Ids waiting to be shown as banners. */
  banners: string[];
  notify: (notification: Omit<AppNotification, 'id' | 'time'>) => string;
  dismissBanner: (id: string) => void;
  remove: (id: string) => void;
  clear: (appId?: string) => void;
}

const LIMIT = 100;
let nextId = 1;

export const useNotificationsStore = create<NotificationsState>()((set) => ({
  items: [],
  banners: [],
  notify: (notification) => {
    const id = `n${nextId++}`;
    const item: AppNotification = { ...notification, id, time: Date.now() };
    const quiet = useSettingsStore.getState().doNotDisturb;
    set((state) => ({
      items: [item, ...state.items].slice(0, LIMIT),
      banners: quiet ? state.banners : [...state.banners, id],
    }));
    if (!quiet) playAlert();
    return id;
  },
  dismissBanner: (id) => set((state) => ({ banners: state.banners.filter((b) => b !== id) })),
  remove: (id) =>
    set((state) => ({
      items: state.items.filter((n) => n.id !== id),
      banners: state.banners.filter((b) => b !== id),
    })),
  clear: (appId) =>
    set((state) => ({
      items: appId ? state.items.filter((n) => n.appId !== appId) : [],
      banners: appId
        ? state.banners.filter((b) => state.items.find((n) => n.id === b)?.appId !== appId)
        : [],
    })),
}));

/** Posts a notification from anywhere in the system. */
export function notify(notification: Omit<AppNotification, 'id' | 'time'>): string {
  return useNotificationsStore.getState().notify(notification);
}
