/**
 * A document's or workbook's theme as the Office apps keep it: twelve
 * colours by their DrawingML names, and a font for headings and body.
 */
export interface OfficeTheme {
  name: string;
  fonts: { major: string; minor: string };
  colors: ThemeColors;
}

export interface ThemeColors {
  dk1: string;
  lt1: string;
  dk2: string;
  lt2: string;
  accent1: string;
  accent2: string;
  accent3: string;
  accent4: string;
  accent5: string;
  accent6: string;
  hlink: string;
  folHlink: string;
}

/** The Office theme the 2013 to 2022 Office apps start new files with. */
export const OFFICE_THEME: OfficeTheme = {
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
