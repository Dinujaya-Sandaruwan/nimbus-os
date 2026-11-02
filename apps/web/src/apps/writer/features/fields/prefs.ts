import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { idbStorage } from '@/lib/idb-storage';

import { isTimePicture } from './picture';

interface DateTimePrefs {
  /** The picture the Date and Time dialog last put in, chosen when it opens again. */
  picture: string;
  /** Whether the dialog puts in a field that updates rather than plain text. */
  automatic: boolean;
  /** What Alt+Shift+D and Alt+Shift+T put in. */
  datePicture: string;
  timePicture: string;
  used: (picture: string, automatic: boolean) => void;
  /** Set As Default: the picture becomes the date or time key's, as it shows a date or not. */
  setDefault: (picture: string) => void;
}

/** The Date and Time dialog's choices, kept across sessions as Word keeps them. */
export const useDateTimePrefs = create<DateTimePrefs>()(
  persist(
    (set) => ({
      picture: 'M/d/yyyy',
      automatic: false,
      datePicture: 'M/d/yyyy',
      timePicture: 'h:mm AM/PM',
      used: (picture, automatic) => set({ picture, automatic }),
      setDefault: (picture) =>
        set(isTimePicture(picture) ? { timePicture: picture } : { datePicture: picture }),
    }),
    {
      name: 'nimbus.writer.date-time',
      storage: createJSONStorage(() => idbStorage),
      partialize: ({ picture, automatic, datePicture, timePicture }) => ({
        picture,
        automatic,
        datePicture,
        timePicture,
      }),
    },
  ),
);
