import type { Theme } from './types';

/** The Office theme Word 2013 to 2022 starts new documents with. */
export const OFFICE_THEME: Theme = {
  name: 'Office Theme',
  fonts: { major: 'Calibri Light', minor: 'Calibri' },
  colors: {
    dk1: '#000000',
    lt1: '#ffffff',
    dk2: '#44546a',
    lt2: '#e7e6e6',
    accent1: '#4472c4',
    accent2: '#ed7d31',
    accent3: '#a5a5a5',
    accent4: '#ffc000',
    accent5: '#5b9bd5',
    accent6: '#70ad47',
    hlink: '#0563c1',
    folHlink: '#954f72',
  },
};
