/** The parts of a deck that don't depend on much: themes, properties, the notes master. */
import type { Deck, DeckProps, Theme } from '../../shared/model/types';

import { esc, NS, ROOT_NS, XML_HEAD } from './xml';
import { TREE_HEAD } from './writeElements';

const hexOf = (color: string) => color.replace('#', '').toUpperCase();

const clr = (tag: string, color: string) =>
  `<a:${tag}><a:srgbClr val="${hexOf(color)}"/></a:${tag}>`;

const PH_FILL = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
const PH_LINE = (w: number) =>
  `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${PH_FILL}<a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>`;

/** A theme needs three of each format; these are plain ones, for themes made here. */
const DEFAULT_FORMAT =
  '<a:fmtScheme name="Office"><a:fillStyleLst>' +
  PH_FILL.repeat(3) +
  `</a:fillStyleLst><a:lnStyleLst>${PH_LINE(6350)}${PH_LINE(12700)}${PH_LINE(19050)}</a:lnStyleLst>` +
  '<a:effectStyleLst>' +
  '<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3) +
  `</a:effectStyleLst><a:bgFillStyleLst>${PH_FILL.repeat(3)}</a:bgFillStyleLst></a:fmtScheme>`;

export function themeXml(theme: Theme): string {
  const { colors, fonts } = theme;
  const font = (tag: string, typeface: string) =>
    `<a:${tag}><a:latin typeface="${esc(typeface)}"/><a:ea typeface=""/><a:cs typeface=""/></a:${tag}>`;
  // A kept format that embeds pictures would need relationships this part doesn't carry.
  const format =
    theme.formatXml && !theme.formatXml.includes('r:embed') ? theme.formatXml : DEFAULT_FORMAT;
  return (
    XML_HEAD +
    `<a:theme xmlns:a="${NS.a}" name="${esc(theme.name)}"><a:themeElements>` +
    `<a:clrScheme name="${esc(theme.name)}">` +
    clr('dk1', colors.dk1) +
    clr('lt1', colors.lt1) +
    clr('dk2', colors.dk2) +
    clr('lt2', colors.lt2) +
    clr('accent1', colors.accent1) +
    clr('accent2', colors.accent2) +
    clr('accent3', colors.accent3) +
    clr('accent4', colors.accent4) +
    clr('accent5', colors.accent5) +
    clr('accent6', colors.accent6) +
    clr('hlink', colors.hlink) +
    clr('folHlink', colors.folHlink) +
    '</a:clrScheme>' +
    `<a:fontScheme name="${esc(theme.name)}">${font('majorFont', fonts.major)}${font('minorFont', fonts.minor)}</a:fontScheme>` +
    `${format}</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`
  );
}

export function coreXml(props: DeckProps): string {
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const date = (value: string | undefined): string =>
    value && !Number.isNaN(Date.parse(value))
      ? new Date(value).toISOString().replace(/\.\d+Z$/, 'Z')
      : now;
  return (
    XML_HEAD +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
    'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
    'xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    `<dc:title>${esc(props.title ?? '')}</dc:title><dc:creator>${esc(props.creator ?? '')}</dc:creator>` +
    `<cp:lastModifiedBy>${esc(props.lastModifiedBy ?? props.creator ?? '')}</cp:lastModifiedBy>` +
    `<dcterms:created xsi:type="dcterms:W3CDTF">${date(props.created)}</dcterms:created>` +
    `<dcterms:modified xsi:type="dcterms:W3CDTF">${date(props.modified)}</dcterms:modified>` +
    '</cp:coreProperties>'
  );
}

export function appXml(deck: Deck): string {
  return (
    XML_HEAD +
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">' +
    `<TotalTime>0</TotalTime><Application>Nimbus Slides</Application><PresentationFormat>Custom</PresentationFormat>` +
    `<Slides>${deck.slides.length}</Slides><Notes>${deck.slides.filter((slide) => slide.notes).length}</Notes>` +
    `<HiddenSlides>${deck.slides.filter((slide) => slide.hidden).length}</HiddenSlides><AppVersion>16.0000</AppVersion></Properties>`
  );
}

export const presPropsXml = (): string => `${XML_HEAD}<p:presentationPr ${ROOT_NS}/>`;

export const viewPropsXml = (): string => `${XML_HEAD}<p:viewPr ${ROOT_NS}/>`;

export const tableStylesXml = (): string =>
  `${XML_HEAD}<a:tblStyleLst xmlns:a="${NS.a}" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`;

const NOTES_MAP =
  '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" ' +
  'accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';

/** The page speaker notes print on. PowerPoint insists on one if any slide has notes. */
export const notesMasterXml = (): string =>
  XML_HEAD +
  `<p:notesMaster ${ROOT_NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${TREE_HEAD}` +
  '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr>' +
  '<p:spPr><a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="12700"><a:solidFill><a:prstClr val="black"/></a:solidFill></a:ln></p:spPr></p:sp>' +
  '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr>' +
  '<p:spPr><a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>' +
  '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:pPr lvl="0"/><a:r><a:rPr lang="en-US"/><a:t>Click to edit Master text styles</a:t></a:r></a:p></p:txBody></p:sp>' +
  `</p:spTree></p:cSld>${NOTES_MAP}<p:notesStyle><a:lvl1pPr marL="0" algn="l"><a:defRPr sz="1200"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/></a:defRPr></a:lvl1pPr></p:notesStyle></p:notesMaster>`;

/** One slide's notes page, a paragraph to each line. */
export function notesSlideXml(notes: string): string {
  const paras = notes
    .split('\n')
    .map((line) =>
      line
        ? `<a:p><a:r><a:rPr lang="en-US" dirty="0"/><a:t>${esc(line)}</a:t></a:r></a:p>`
        : '<a:p><a:endParaRPr lang="en-US" dirty="0"/></a:p>',
    )
    .join('');
  return (
    XML_HEAD +
    `<p:notes ${ROOT_NS}><p:cSld><p:spTree>${TREE_HEAD}` +
    '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>' +
    '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/>' +
    `<p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody></p:sp></p:spTree></p:cSld>` +
    '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>'
  );
}
