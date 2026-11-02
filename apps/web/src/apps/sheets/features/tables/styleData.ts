/**
 * Excel's built-in table styles, from presetTableStyles.xml in ECMA-376
 * (as Apache POI ships it), one line each: `element:props;…`. Props are
 * `b` (bold), `cN` (font colour), `fN` (fill) and borders as side
 * (L, R, T, B, H inside horizontal, V inside vertical), line (s thin,
 * m medium, d double, k thick) and colour. A colour is a theme index as
 * in `.xlsx` (0 lt1, 1 dk1, 2 lt2, 3 dk2, 4 to 9 accents), with `~tint`.
 */
export const PRESET_TABLE_STYLES: Readonly<Record<string, string>> = {
  TableStyleLight1:
    'wholeTable:c1 Ts1 Bs1;headerRow:b c1 Bs1;totalRow:b c1 Ts1;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f0~-0.15;firstColumnStripe:f0~-0.15',
  TableStyleLight2:
    'wholeTable:c4~-0.25 Ts4 Bs4;headerRow:b c4~-0.25 Bs4;totalRow:b c4~-0.25 Ts4;firstColumn:b c4~-0.25;lastColumn:b c4~-0.25;firstRowStripe:f4~0.8;firstColumnStripe:f4~0.8',
  TableStyleLight3:
    'wholeTable:c5~-0.25 Ts5 Bs5;headerRow:b c5~-0.25 Bs5;totalRow:b c5~-0.25 Ts5;firstColumn:b c5~-0.25;lastColumn:b c5~-0.25;firstRowStripe:f5~0.8;firstColumnStripe:f5~0.8',
  TableStyleLight4:
    'wholeTable:c6~-0.25 Ts6 Bs6;headerRow:b c6~-0.25 Bs6;totalRow:b c6~-0.25 Ts6;firstColumn:b c6~-0.25;lastColumn:b c6~-0.25;firstRowStripe:f6~0.8;firstColumnStripe:f6~0.8',
  TableStyleLight5:
    'wholeTable:c7~-0.25 Ts7 Bs7;headerRow:b c7~-0.25 Bs7;totalRow:b c7~-0.25 Ts7;firstColumn:b c7~-0.25;lastColumn:b c7~-0.25;firstRowStripe:f7~0.8;firstColumnStripe:f7~0.8',
  TableStyleLight6:
    'wholeTable:c8~-0.25 Ts8 Bs8;headerRow:b c8~-0.25 Bs8;totalRow:b c8~-0.25 Ts8;firstColumn:b c8~-0.25;lastColumn:b c8~-0.25;firstRowStripe:f8~0.8;firstColumnStripe:f8~0.8',
  TableStyleLight7:
    'wholeTable:c9~-0.25 Ts9 Bs9;headerRow:b c9~-0.25 Bs9;totalRow:b c9~-0.25 Ts9;firstColumn:b c9~-0.25;lastColumn:b c9~-0.25;firstRowStripe:f9~0.8;firstColumnStripe:f9~0.8',
  TableStyleLight8:
    'wholeTable:c1 Ls1 Rs1 Ts1 Bs1;headerRow:b c0 f1;totalRow:b c1 Td1;firstColumn:b c1;lastColumn:b c1;firstRowStripe:Ts1;secondRowStripe:Ts1;firstColumnStripe:Ls1;secondColumnStripe:Ls1',
  TableStyleLight9:
    'wholeTable:c1 Ls4 Rs4 Ts4 Bs4;headerRow:b c0 f4;totalRow:b c1 Td4;firstColumn:b c1;lastColumn:b c1;firstRowStripe:Ts4;secondRowStripe:Ts4;firstColumnStripe:Ls4;secondColumnStripe:Ls4',
  TableStyleLight10:
    'wholeTable:c1 Ls5 Rs5 Ts5 Bs5;headerRow:b c0 f5;totalRow:b c1 Td5;firstColumn:b c1;lastColumn:b c1;firstRowStripe:Ts5;secondRowStripe:Ts5;firstColumnStripe:Ls5;secondColumnStripe:Ls5',
  TableStyleLight11:
    'wholeTable:c1 Ls6 Rs6 Ts6 Bs6;headerRow:b c0 f6;totalRow:b c1 Td6;firstColumn:b c1;lastColumn:b c1;firstRowStripe:Ts6;secondRowStripe:Ts6;firstColumnStripe:Ls6;secondColumnStripe:Ls6',
  TableStyleLight12:
    'wholeTable:c1 Ls7 Rs7 Ts7 Bs7;headerRow:b c0 f7;totalRow:b c1 Td7;firstColumn:b c1;lastColumn:b c1;firstRowStripe:Ts7;secondRowStripe:Ts7;firstColumnStripe:Ls7;secondColumnStripe:Ls7',
  TableStyleLight13:
    'wholeTable:c1 Ls8 Rs8 Ts8 Bs8;headerRow:b c0 f8;totalRow:b c1 Td8;firstColumn:b c1;lastColumn:b c1;firstRowStripe:Ts8;secondRowStripe:Ts8;firstColumnStripe:Ls8;secondColumnStripe:Ls8',
  TableStyleLight14:
    'wholeTable:c1 Ls9 Rs9 Ts9 Bs9;headerRow:b c0 f9;totalRow:b c1 Td9;firstColumn:b c1;lastColumn:b c1;firstRowStripe:Ts9;secondRowStripe:Ts9;firstColumnStripe:Ls9;secondColumnStripe:Ls9',
  TableStyleLight15:
    'wholeTable:c1 Ls1 Rs1 Ts1 Bs1 Hs1 Vs1;headerRow:b c1 Bm1;totalRow:b c1 Td1;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f0~-0.15;firstColumnStripe:f0~-0.15',
  TableStyleLight16:
    'wholeTable:c1 Ls4 Rs4 Ts4 Bs4 Hs4 Vs4;headerRow:b c1 Bm4;totalRow:b c1 Td4;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f4~0.8;firstColumnStripe:f4~0.8',
  TableStyleLight17:
    'wholeTable:c1 Ls5 Rs5 Ts5 Bs5 Hs5 Vs5;headerRow:b c1 Bm5;totalRow:b c1 Td5;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f5~0.8;firstColumnStripe:f5~0.8',
  TableStyleLight18:
    'wholeTable:c1 Ls6 Rs6 Ts6 Bs6 Hs6 Vs6;headerRow:b c1 Bm6;totalRow:b c1 Td6;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f6~0.8;firstColumnStripe:f6~0.8',
  TableStyleLight19:
    'wholeTable:c1 Ls7 Rs7 Ts7 Bs7 Hs7 Vs7;headerRow:b c1 Bm7;totalRow:b c1 Td7;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f7~0.8;firstColumnStripe:f7~0.8',
  TableStyleLight20:
    'wholeTable:c1 Ls8 Rs8 Ts8 Bs8 Hs8 Vs8;headerRow:b c1 Bm8;totalRow:b c1 Td8;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f8~0.8;firstColumnStripe:f8~0.8',
  TableStyleLight21:
    'wholeTable:c1 Ls9 Rs9 Ts9 Bs9 Hs9 Vs9;headerRow:b c1 Bm9;totalRow:b c1 Td9;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f9~0.8;firstColumnStripe:f9~0.8',
  TableStyleMedium1:
    'wholeTable:c1 Ls1 Rs1 Ts1 Bs1 Hs1;headerRow:b c0 f1;totalRow:b c1 Td1;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f0~-0.15;firstColumnStripe:f0~-0.15',
  TableStyleMedium2:
    'wholeTable:c1 Ls4~0.4 Rs4~0.4 Ts4~0.4 Bs4~0.4 Hs4~0.4;headerRow:b c0 f4;totalRow:b c1 Td4;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f4~0.8;firstColumnStripe:f4~0.8',
  TableStyleMedium3:
    'wholeTable:c1 Ls5~0.4 Rs5~0.4 Ts5~0.4 Bs5~0.4 Hs5~0.4;headerRow:b c0 f5;totalRow:b c1 Td5;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f5~0.8;firstColumnStripe:f5~0.8',
  TableStyleMedium4:
    'wholeTable:c1 Ls6~0.4 Rs6~0.4 Ts6~0.4 Bs6~0.4 Hs6~0.4;headerRow:b c0 f6;totalRow:b c1 Td6;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f6~0.8;firstColumnStripe:f6~0.8',
  TableStyleMedium5:
    'wholeTable:c1 Ls7~0.4 Rs7~0.4 Ts7~0.4 Bs7~0.4 Hs7~0.4;headerRow:b c0 f7;totalRow:b c1 Td7;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f7~0.8;firstColumnStripe:f7~0.8',
  TableStyleMedium6:
    'wholeTable:c1 Ls8~0.4 Rs8~0.4 Ts8~0.4 Bs8~0.4 Hs8~0.4;headerRow:b c0 f8;totalRow:b c1 Td8;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f8~0.8;firstColumnStripe:f8~0.8',
  TableStyleMedium7:
    'wholeTable:c1 Ls9~0.4 Rs9~0.4 Ts9~0.4 Bs9~0.4 Hs9~0.4;headerRow:b c0 f9;totalRow:b c1 Td9;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f9~0.8;firstColumnStripe:f9~0.8',
  TableStyleMedium8:
    'wholeTable:c1 f0~-0.15 Hs0 Vs0;headerRow:b c0 f1 Bk0;totalRow:b c0 f1 Tk0;firstColumn:b c0 f1;lastColumn:b c0 f1;firstRowStripe:f0~-0.35;firstColumnStripe:f0~-0.35',
  TableStyleMedium9:
    'wholeTable:c1 f4~0.8 Hs0 Vs0;headerRow:b c0 f4 Bk0;totalRow:b c0 f4 Tk0;firstColumn:b c0 f4;lastColumn:b c0 f4;firstRowStripe:f4~0.6;firstColumnStripe:f4~0.6',
  TableStyleMedium10:
    'wholeTable:c1 f5~0.8 Hs0 Vs0;headerRow:b c0 f5 Bk0;totalRow:b c0 f5 Tk0;firstColumn:b c0 f5;lastColumn:b c0 f5;firstRowStripe:f5~0.6;firstColumnStripe:f5~0.6',
  TableStyleMedium11:
    'wholeTable:c1 f6~0.8 Hs0 Vs0;headerRow:b c0 f6 Bk0;totalRow:b c0 f6 Tk0;firstColumn:b c0 f6;lastColumn:b c0 f6;firstRowStripe:f6~0.6;firstColumnStripe:f6~0.6',
  TableStyleMedium12:
    'wholeTable:c1 f7~0.8 Hs0 Vs0;headerRow:b c0 f7 Bk0;totalRow:b c0 f7 Tk0;firstColumn:b c0 f7;lastColumn:b c0 f7;firstRowStripe:f7~0.6;firstColumnStripe:f7~0.6',
  TableStyleMedium13:
    'wholeTable:c1 f8~0.8 Hs0 Vs0;headerRow:b c0 f8 Bk0;totalRow:b c0 f8 Tk0;firstColumn:b c0 f8;lastColumn:b c0 f8;firstRowStripe:f8~0.6;firstColumnStripe:f8~0.6',
  TableStyleMedium14:
    'wholeTable:c1 f9~0.8 Hs0 Vs0;headerRow:b c0 f9 Bk0;totalRow:b c0 f9 Tk0;firstColumn:b c0 f9;lastColumn:b c0 f9;firstRowStripe:f9~0.6;firstColumnStripe:f9~0.6',
  TableStyleMedium15:
    'wholeTable:c1 Ls1 Rs1 Tm1 Bm1 Hs1 Vs1;headerRow:b c0 f1 Bm1;totalRow:Td1;firstColumn:b c0 f1;lastColumn:b c0 f1;firstRowStripe:f0~-0.15;firstColumnStripe:f0~-0.15',
  TableStyleMedium16:
    'wholeTable:c1 Tm1 Bm1;headerRow:b c0 f4 Bm1;totalRow:Td1;firstColumn:b c0 f4;lastColumn:b c0 f4;firstRowStripe:f0~-0.15;firstColumnStripe:f0~-0.15',
  TableStyleMedium17:
    'wholeTable:c1 Tm1 Bm1;headerRow:b c0 f5 Bm1;totalRow:Td1;firstColumn:b c0 f5;lastColumn:b c0 f5;firstRowStripe:f0~-0.15;firstColumnStripe:f0~-0.15',
  TableStyleMedium18:
    'wholeTable:c1 Tm1 Bm1;headerRow:b c0 f6 Bm1;totalRow:Td1;firstColumn:b c0 f6;lastColumn:b c0 f6;firstRowStripe:f0~-0.15;firstColumnStripe:f0~-0.15',
  TableStyleMedium19:
    'wholeTable:c1 Tm1 Bm1;headerRow:b c0 f7 Bm1;totalRow:Td1;firstColumn:b c0 f7;lastColumn:b c0 f7;firstRowStripe:f0~-0.15;firstColumnStripe:f0~-0.15',
  TableStyleMedium20:
    'wholeTable:c1 Tm1 Bm1;headerRow:b c0 f8 Bm1;totalRow:Td1;firstColumn:b c0 f8;lastColumn:b c0 f8;firstRowStripe:f0~-0.15;firstColumnStripe:f0~-0.15',
  TableStyleMedium21:
    'wholeTable:c1 Tm1 Bm1;headerRow:b c0 f9 Bm1;totalRow:Td1;firstColumn:b c0 f9;lastColumn:b c0 f9;firstRowStripe:f0~-0.15;firstColumnStripe:f0~-0.15',
  TableStyleMedium22:
    'wholeTable:c1 f0~-0.15 Ls1 Rs1 Ts1 Bs1 Hs1 Vs1;headerRow:b c1;totalRow:b c1 Tm1;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f0~-0.35;firstColumnStripe:f0~-0.35',
  TableStyleMedium23:
    'wholeTable:c1 f4~0.8 Ls4~0.4 Rs4~0.4 Ts4~0.4 Bs4~0.4 Hs4~0.4 Vs4~0.4;headerRow:b c1;totalRow:b c1 Tm4;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f4~0.6;firstColumnStripe:f4~0.6',
  TableStyleMedium24:
    'wholeTable:c1 f5~0.8 Ls5~0.4 Rs5~0.4 Ts5~0.4 Bs5~0.4 Hs5~0.4 Vs5~0.4;headerRow:b c1;totalRow:b c1 Tm5;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f5~0.6;firstColumnStripe:f5~0.6',
  TableStyleMedium25:
    'wholeTable:c1 f6~0.8 Ls6~0.4 Rs6~0.4 Ts6~0.4 Bs6~0.4 Hs6~0.4 Vs6~0.4;headerRow:b c1;totalRow:b c1 Tm6;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f6~0.6;firstColumnStripe:f6~0.6',
  TableStyleMedium26:
    'wholeTable:c1 f7~0.8 Ls7~0.4 Rs7~0.4 Ts7~0.4 Bs7~0.4 Hs7~0.4 Vs7~0.4;headerRow:b c1;totalRow:b c1 Tm7;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f7~0.6;firstColumnStripe:f7~0.6',
  TableStyleMedium27:
    'wholeTable:c1 f8~0.8 Ls8~0.4 Rs8~0.4 Ts8~0.4 Bs8~0.4 Hs8~0.4 Vs8~0.4;headerRow:b c1;totalRow:b c1 Tm8;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f8~0.6;firstColumnStripe:f8~0.6',
  TableStyleMedium28:
    'wholeTable:c1 f9~0.8 Ls9~0.4 Rs9~0.4 Ts9~0.4 Bs9~0.4 Hs9~0.4 Vs9~0.4;headerRow:b c1;totalRow:b c1 Tm9;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f9~0.6;firstColumnStripe:f9~0.6',
  TableStyleDark1:
    'wholeTable:c0 f1~0.45;headerRow:b c0 f1 Bm0;totalRow:b c0 f1~0.15 Tm0;firstColumn:b c0 f1~0.25 Rm0;lastColumn:b c0 f1~0.25 Lm0;firstRowStripe:f1~0.25;firstColumnStripe:f1~0.25',
  TableStyleDark2:
    'wholeTable:c0 f4;headerRow:b c0 f1 Bm0;totalRow:b c0 f4~-0.5 Tm0;firstColumn:b c0 f4~-0.25 Rm0;lastColumn:b c0 f4~-0.25 Lm0;firstRowStripe:f4~-0.25;firstColumnStripe:f4~-0.25',
  TableStyleDark3:
    'wholeTable:c0 f5;headerRow:b c0 f1 Bm0;totalRow:b c0 f5~-0.5 Tm0;firstColumn:b c0 f5~-0.25 Rm0;lastColumn:b c0 f5~-0.25 Lm0;firstRowStripe:f5~-0.25;firstColumnStripe:f5~-0.25',
  TableStyleDark4:
    'wholeTable:c0 f6;headerRow:b c0 f1 Bm0;totalRow:b c0 f6~-0.5 Tm0;firstColumn:b c0 f6~-0.25 Rm0;lastColumn:b c0 f6~-0.25 Lm0;firstRowStripe:f6~-0.25;firstColumnStripe:f6~-0.25',
  TableStyleDark5:
    'wholeTable:c0 f7;headerRow:b c0 f1 Bm0;totalRow:b c0 f7~-0.5 Tm0;firstColumn:b c0 f7~-0.25 Rm0;lastColumn:b c0 f7~-0.25 Lm0;firstRowStripe:f7~-0.25;firstColumnStripe:f7~-0.25',
  TableStyleDark6:
    'wholeTable:c0 f8;headerRow:b c0 f1 Bm0;totalRow:b c0 f8~-0.5 Tm0;firstColumn:b c0 f8~-0.25 Rm0;lastColumn:b c0 f8~-0.25 Lm0;firstRowStripe:f8~-0.25;firstColumnStripe:f8~-0.25',
  TableStyleDark7:
    'wholeTable:c0 f9;headerRow:b c0 f1 Bm0;totalRow:b c0 f9~-0.5 Tm0;firstColumn:b c0 f9~-0.25 Rm0;lastColumn:b c0 f9~-0.25 Lm0;firstRowStripe:f9~-0.25;firstColumnStripe:f9~-0.25',
  TableStyleDark8:
    'wholeTable:f0~-0.15;headerRow:c0 f1;totalRow:b c1 Td1;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f0~-0.35;firstColumnStripe:f0~-0.35',
  TableStyleDark9:
    'wholeTable:f4~0.8;headerRow:c0 f5;totalRow:b c1 Td1;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f4~0.6;firstColumnStripe:f4~0.6',
  TableStyleDark10:
    'wholeTable:f6~0.8;headerRow:c0 f7;totalRow:b c1 Td1;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f6~0.6;firstColumnStripe:f6~0.6',
  TableStyleDark11:
    'wholeTable:f8~0.8;headerRow:c0 f9;totalRow:b c1 Td1;firstColumn:b c1;lastColumn:b c1;firstRowStripe:f8~0.6;firstColumnStripe:f8~0.6',
};
