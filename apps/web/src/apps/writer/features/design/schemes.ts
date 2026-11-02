import { OFFICE_THEME } from '@/components/office/theme';

import type { Theme, ThemeColors } from '../../shared/model/types';

/**
 * Design ▸ Themes, Colors and Fonts: the themes Word offers and the colour
 * and font schemes they're made of, which can be mixed.
 */

export interface ColorScheme {
  name: string;
  colors: ThemeColors;
}

export interface FontScheme {
  name: string;
  major: string;
  minor: string;
}

/** Dark 2, Light 2, the six accents and the two hyperlink colours, on black and white text. */
const scheme = (name: string, hex: string): ColorScheme => {
  const [dk2, lt2, accent1, accent2, accent3, accent4, accent5, accent6, hlink, folHlink] = hex
    .split(' ')
    .map((value) => `#${value.toLowerCase()}`) as [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ];
  return {
    name,
    colors: {
      dk1: '#000000',
      lt1: '#ffffff',
      dk2,
      lt2,
      accent1,
      accent2,
      accent3,
      accent4,
      accent5,
      accent6,
      hlink,
      folHlink,
    },
  };
};

export const COLOR_SCHEMES: ColorScheme[] = [
  { name: 'Office', colors: OFFICE_THEME.colors },
  scheme(
    'Office 2007 - 2010',
    '1F497D EEECE1 4F81BD C0504D 9BBB59 8064A2 4BACC6 F79646 0000FF 800080',
  ),
  scheme('Grayscale', '000000 F8F8F8 DDDDDD B2B2B2 969696 808080 5F5F5F 4D4D4D 5F5F5F 919191'),
  scheme('Blue Warm', '242852 ACCBF9 4A66AC 629DD1 297FD5 7F8FA9 5AA2AE 9D90A0 9454C3 3EBBF0'),
  scheme('Blue', '17406D DBEFF9 0F6FC6 009DD9 0BD0D9 10CF9B 7CCA62 A5C249 F49100 85DFD0'),
  scheme('Blue II', '335B74 DFE3E5 1CADE4 2683C6 27CED7 42BA97 3E8853 62A39F 6B9F25 B26B02'),
  scheme('Blue Green', '373545 CEDBE6 3494BA 58B6C0 75BDA7 7A8C8E 84ACB6 2683C6 6B9F25 9F6715'),
  scheme('Green', '455F51 E3DED1 549E39 8AB833 C0CF3A 029676 4AB5C4 0989B1 6B9F25 BA6906'),
  scheme('Green Yellow', '455F51 E3DED1 99CB38 63A537 37A76F 44C1A3 4EB3CF 51C3F9 EE7B08 977B2D'),
  scheme('Yellow', '39302A E5DEDB FFCA08 F8931D CE8D3E EC7016 E64823 9C6A6A 2998E3 7F723D'),
  scheme('Yellow Orange', '4E3B30 FBEEC9 F0A22E A5644E B58B80 C3986D A19574 C17529 AD1F1F FFC42F'),
  scheme('Orange', '637052 CCDDEA E48312 BD582C 865640 9B8357 C2BC80 94A088 2998E3 8C8C8C'),
  scheme('Orange Red', '696464 E9E5DC D34817 9B2D1F A28E6A 956251 918485 855D5D CC9900 96A9A9'),
  scheme('Red Orange', '505046 EEECE1 E84C22 FFBD47 B64926 FF8427 CC9900 B22600 CC9900 666699'),
  scheme('Red', '454551 D8D9DC A5300F D55816 E19825 B19C7D 7F5F52 B27D49 6B9F25 B26B02'),
  scheme('Red Violet', '454551 E2D9C8 E32D91 C830CC 4EA6DC 4775E7 8971E1 D54773 6B9F25 8C8C8C'),
  scheme('Violet', '373545 DCD8DC AD84C6 8784C7 5D739A 6997AF 84ACB6 6F8183 69A020 8C8C8C'),
  scheme('Violet II', '632E62 EAE5EB 92278F 9B57D3 755DD9 665EB8 45A5ED 5982DB 0066FF 666699'),
  scheme('Median', '775F55 EBDDC3 94B6D2 DD8047 A5AB81 D8B25C 7BA79D 968C8C F7B615 704404'),
  scheme('Paper', '444D26 FEFAC9 A5B592 F3A447 E7BC29 D092A7 9C85C0 809EC2 8E58B6 7F6F6F'),
  scheme('Marquee', '5E5E5E DDDDDD 418AB3 A6B727 F69200 838383 FEC306 DF5327 F59E00 B2B2B2'),
  scheme('Slipstream', '212745 B4DCFA 4E67C8 5ECCF3 A7EA52 5DCEAF FF8021 F14124 56C7AA 59A8D1'),
  scheme('Aspect', '323232 E3DED1 F07F09 9F2936 1B587C 4E8542 604878 C19859 6B9F25 B26B02'),
];

const fonts = (name: string, major: string, minor = major): FontScheme => ({ name, major, minor });

export const FONT_SCHEMES: FontScheme[] = [
  fonts('Office', 'Calibri Light', 'Calibri'),
  fonts('Office 2007 - 2010', 'Cambria', 'Calibri'),
  fonts('Calibri', 'Calibri'),
  fonts('Arial', 'Arial'),
  fonts('Corbel', 'Corbel'),
  fonts('Candara', 'Candara'),
  fonts('Franklin Gothic', 'Franklin Gothic Medium', 'Franklin Gothic Book'),
  fonts('Century Gothic', 'Century Gothic'),
  fonts('Tw Cen MT', 'Tw Cen MT'),
  fonts('Cambria', 'Cambria'),
  fonts('Garamond', 'Garamond'),
  fonts('Georgia', 'Georgia'),
  fonts('Trebuchet MS', 'Trebuchet MS'),
  fonts('Verdana', 'Verdana'),
  fonts('Arial Black-Arial', 'Arial Black', 'Arial'),
  fonts('Arial-Times New Roman', 'Arial', 'Times New Roman'),
  fonts('Times New Roman-Arial', 'Times New Roman', 'Arial'),
  fonts('Consolas-Verdana', 'Consolas', 'Verdana'),
];

const colorsOf = (name: string) =>
  (COLOR_SCHEMES.find((candidate) => candidate.name === name) ?? COLOR_SCHEMES[0])?.colors ??
  OFFICE_THEME.colors;

const theme = (name: string, colors: ThemeColors, major: string, minor = major): Theme => ({
  name,
  fonts: { major, minor },
  colors,
});

/** Word's built-in themes: a colour scheme and a font scheme each. */
export const THEMES: Theme[] = [
  OFFICE_THEME,
  theme('Office 2007 - 2010', colorsOf('Office 2007 - 2010'), 'Cambria', 'Calibri'),
  theme(
    'Facet',
    scheme('Facet', '2C3C43 EBEBEB 90C226 54A021 E6B91E E76618 C42F1A 918655 99CA3C B9D181').colors,
    'Trebuchet MS',
  ),
  theme('Integral', colorsOf('Blue II'), 'Tw Cen MT Condensed', 'Tw Cen MT'),
  theme(
    'Ion',
    scheme('Ion', '1E5155 EBEBEB B01513 EA6312 E6B729 6AAC90 54849A 9E5E9B 58C1BA 9DFFCB').colors,
    'Century Gothic',
  ),
  theme(
    'Organic',
    scheme('Organic', '212121 DEDEDE 83992A 3C9770 44709D A23C33 D97828 DEB340 A8BF4D B4CA80')
      .colors,
    'Garamond',
  ),
  theme('Retrospect', colorsOf('Orange'), 'Calibri Light', 'Calibri'),
  theme(
    'Slice',
    scheme('Slice', '146194 FFFFFF 052F61 A50E82 14967C 6A9E1F E87D37 C62324 0D2E46 356A95').colors,
    'Century Gothic',
  ),
  theme(
    'Wisp',
    scheme('Wisp', '4E3B30 FBEEC9 A53010 DE7E18 9F8351 728653 92AA4C 6AAC91 FB4A18 FB9318').colors,
    'Century Gothic',
  ),
  theme('Median', colorsOf('Median'), 'Tw Cen MT'),
  theme('Paper', colorsOf('Paper'), 'Constantia'),
  theme('Slipstream', colorsOf('Slipstream'), 'Trebuchet MS'),
];

const sameColors = (a: ThemeColors, b: ThemeColors) =>
  (Object.keys(a) as (keyof ThemeColors)[]).every((slot) => a[slot] === b[slot]);

/** The colour scheme a theme uses, if it's one of Word's. */
export const colorSchemeOf = (current: Theme) =>
  COLOR_SCHEMES.find((candidate) => sameColors(candidate.colors, current.colors));

/** The font scheme a theme uses, if it's one of Word's. */
export const fontSchemeOf = ({ fonts: { major, minor } }: Theme) =>
  FONT_SCHEMES.find((candidate) => candidate.major === major && candidate.minor === minor);
