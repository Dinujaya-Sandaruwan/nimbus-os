/**
 * Writes a deck as a .pptx, .potx or .ppsx: a zip of XML parts tied together
 * by content types and relationships, with slides, layouts, masters, themes,
 * notes, pictures and charts each in the part PowerPoint expects.
 */
import { strToU8, zipSync } from 'fflate';

import type { Deck, Fill, Layout, Master, Slide } from '../../shared/model/types';

import type { SaveKind } from './kinds';
import { fillXml, levelStylesXml, type PartContext } from './writeDrawing';
import { shapeTreeXml } from './writeElements';
import {
  appXml,
  coreXml,
  notesMasterXml,
  notesSlideXml,
  presPropsXml,
  tableStylesXml,
  themeXml,
  viewPropsXml,
} from './writeParts';
import { timingXml, transitionXml } from './writeTiming';
import { attrs, emu, esc, NS, ROOT_NS, XML_HEAD } from './xml';

const OFFICE = `${NS.r}/`;
const REL = {
  document: `${OFFICE}officeDocument`,
  app: `${OFFICE}extended-properties`,
  core: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
  master: `${OFFICE}slideMaster`,
  layout: `${OFFICE}slideLayout`,
  slide: `${OFFICE}slide`,
  notes: `${OFFICE}notesSlide`,
  notesMaster: `${OFFICE}notesMaster`,
  theme: `${OFFICE}theme`,
  presProps: `${OFFICE}presProps`,
  viewProps: `${OFFICE}viewProps`,
  tableStyles: `${OFFICE}tableStyles`,
  image: `${OFFICE}image`,
  link: `${OFFICE}hyperlink`,
  chart: `${OFFICE}chart`,
  package: `${OFFICE}package`,
} as const;

const PRESENTATION = 'application/vnd.openxmlformats-officedocument.presentationml';
const MAIN_TYPE: Record<SaveKind, string> = {
  pptx: `${PRESENTATION}.presentation.main+xml`,
  potx: `${PRESENTATION}.template.main+xml`,
  ppsx: `${PRESENTATION}.slideshow.main+xml`,
};

interface Rel {
  id: string;
  type: string;
  target: string;
  external?: boolean;
}

/** The parts being gathered for the zip, with their types and relationships. */
class Package {
  readonly files: Record<string, Uint8Array> = {};
  readonly overrides: [string, string][] = [];
  readonly defaults = new Map<string, string>([
    ['rels', 'application/vnd.openxmlformats-package.relationships+xml'],
    ['xml', 'application/xml'],
  ]);
  readonly rels = new Map<string, Rel[]>();

  add(path: string, xml: string, type: string): void {
    this.files[path] = strToU8(xml);
    this.overrides.push([path, type]);
  }

  addRel(from: string, type: string, target: string, external = false): string {
    const list = this.rels.get(from) ?? [];
    this.rels.set(from, list);
    const id = `rId${list.length + 1}`;
    list.push({ id, type, target, ...(external ? { external } : {}) });
    return id;
  }

  finish(): Uint8Array {
    for (const [from, list] of this.rels) {
      const slash = from.lastIndexOf('/');
      const relsPath = from
        ? `${from.slice(0, slash + 1)}_rels/${from.slice(slash + 1)}.rels`
        : '_rels/.rels';
      this.files[relsPath] = strToU8(
        `${XML_HEAD}<Relationships xmlns="${NS.rels}">${list
          .map(
            (rel) =>
              `<Relationship Id="${rel.id}" Type="${rel.type}" Target="${esc(rel.target)}"${rel.external ? ' TargetMode="External"' : ''}/>`,
          )
          .join('')}</Relationships>`,
      );
    }
    this.files['[Content_Types].xml'] = strToU8(
      `${XML_HEAD}<Types xmlns="${NS.types}">${[...this.defaults]
        .map(([ext, type]) => `<Default Extension="${esc(ext)}" ContentType="${esc(type)}"/>`)
        .join('')}${this.overrides
        .map(([path, type]) => `<Override PartName="/${esc(path)}" ContentType="${type}"/>`)
        .join('')}</Types>`,
    );
    return zipSync(this.files, { level: 6 });
  }
}

class Writer {
  readonly pkg = new Package();
  private readonly mediaParts = new Map<string, string>();
  private chartCount = 0;

  constructor(readonly deck: Deck) {}

  /** A picture's part, written the first time something uses it. */
  private mediaPart(id: string): string {
    const known = this.mediaParts.get(id);
    if (known) return known;
    const media = this.deck.media[id];
    const ext = (media?.ext ?? 'png').toLowerCase();
    const name = `media/image${this.mediaParts.size + 1}.${ext}`;
    this.mediaParts.set(id, name);
    this.pkg.files[`ppt/${name}`] = media?.bytes ?? new Uint8Array();
    this.pkg.defaults.set(ext, media?.mime ?? 'image/png');
    return name;
  }

  context(part: string): PartContext {
    const ids = new Map<string, number>();
    const links = new Map<string, string>();
    const media = new Map<string, string>();
    return {
      media: (id) => {
        const known = media.get(id);
        if (known) return known;
        const rel = this.pkg.addRel(part, REL.image, `../${this.mediaPart(id)}`);
        media.set(id, rel);
        return rel;
      },
      link: (url) => {
        const known = links.get(url);
        if (known) return known;
        const rel = this.pkg.addRel(part, REL.link, url, true);
        links.set(url, rel);
        return rel;
      },
      chart: (xml, workbook) => {
        this.chartCount += 1;
        const path = `ppt/charts/chart${this.chartCount}.xml`;
        const sheet = `ppt/embeddings/Microsoft_Excel_Sheet${this.chartCount}.xlsx`;
        this.pkg.add(
          path,
          xml,
          'application/vnd.openxmlformats-officedocument.drawingml.chart+xml',
        );
        this.pkg.files[sheet] = workbook;
        this.pkg.defaults.set(
          'xlsx',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
        this.pkg.addRel(
          path,
          REL.package,
          `../embeddings/Microsoft_Excel_Sheet${this.chartCount}.xlsx`,
        );
        return this.pkg.addRel(part, REL.chart, `../charts/chart${this.chartCount}.xml`);
      },
      shapeId: (elementId) => {
        const known = ids.get(elementId);
        if (known) return known;
        const next = ids.size + 2;
        ids.set(elementId, next);
        return next;
      },
    };
  }

  backgroundXml(fill: Fill | undefined, ctx: PartContext): string {
    if (!fill) return '';
    return `<p:bg><p:bgPr>${fillXml(fill, ctx)}<a:effectLst/></p:bgPr></p:bg>`;
  }
}

const CLR_MAP_REST =
  'accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"';

const hasDrawn = (master: boolean | undefined): string =>
  master === false ? ' showMasterSp="0"' : '';

function writeLayout(writer: Writer, layout: Layout, index: number, masterPath: string): string {
  const path = `ppt/slideLayouts/slideLayout${index}.xml`;
  writer.pkg.addRel(path, REL.master, `../slideMasters/${masterPath.split('/').pop() ?? ''}`);
  const ctx = writer.context(path);
  writer.pkg.add(
    path,
    XML_HEAD +
      `<p:sldLayout ${ROOT_NS}${attrs({ type: layout.type })} preserve="1"${hasDrawn(layout.showMasterShapes)}>` +
      `<p:cSld name="${esc(layout.name)}">${writer.backgroundXml(layout.bg, ctx)}${shapeTreeXml(layout.elements, ctx, true)}</p:cSld>` +
      '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>',
    `${PRESENTATION}.slideLayout+xml`,
  );
  return path;
}

function writeSlide(
  writer: Writer,
  slide: Slide,
  index: number,
  layoutPath: string,
  hasNotes: boolean,
): string {
  const path = `ppt/slides/slide${index}.xml`;
  writer.pkg.addRel(path, REL.layout, `../slideLayouts/${layoutPath.split('/').pop() ?? ''}`);
  const ctx = writer.context(path);
  const tree = shapeTreeXml(slide.elements, ctx, true);
  // Every shape on the slide has a number by now, so nothing else can claim one.
  const known = new Set<string>();
  const collect = (elements: Slide['elements']) => {
    for (const element of elements) {
      known.add(element.id);
      if (element.kind === 'group') collect(element.children);
    }
  };
  collect(slide.elements);
  const timing = timingXml(slide, (id) => (known.has(id) ? ctx.shapeId(id) : 0));
  writer.pkg.add(
    path,
    XML_HEAD +
      `<p:sld ${ROOT_NS}${slide.hidden ? ' show="0"' : ''}${hasDrawn(slide.showMasterShapes)}>` +
      `<p:cSld>${writer.backgroundXml(slide.bg, ctx)}${tree}</p:cSld>` +
      '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>' +
      `${transitionXml(slide.transition)}${timing}</p:sld>`,
    `${PRESENTATION}.slide+xml`,
  );
  if (hasNotes) {
    const notesPath = `ppt/notesSlides/notesSlide${index}.xml`;
    writer.pkg.addRel(path, REL.notes, `../notesSlides/notesSlide${index}.xml`);
    writer.pkg.addRel(notesPath, REL.notesMaster, '../notesMasters/notesMaster1.xml');
    writer.pkg.addRel(notesPath, REL.slide, `../slides/slide${index}.xml`);
    writer.pkg.add(notesPath, notesSlideXml(slide.notes ?? ''), `${PRESENTATION}.notesSlide+xml`);
  }
  return path;
}

function writeMaster(
  writer: Writer,
  master: Master,
  masterIndex: number,
  themeIndex: number,
  layouts: { id: number; rel: string }[],
): void {
  const path = `ppt/slideMasters/slideMaster${masterIndex}.xml`;
  const ctx = writer.context(path);
  const { clrMap, txStyles } = master;
  writer.pkg.add(
    path,
    XML_HEAD +
      `<p:sldMaster ${ROOT_NS}><p:cSld>${writer.backgroundXml(master.bg, ctx)}${shapeTreeXml(master.elements, ctx, false)}</p:cSld>` +
      `<p:clrMap bg1="${clrMap.bg1}" tx1="${clrMap.tx1}" bg2="${clrMap.bg2}" tx2="${clrMap.tx2}" ${CLR_MAP_REST}/>` +
      `<p:sldLayoutIdLst>${layouts.map((layout) => `<p:sldLayoutId id="${layout.id}" r:id="${layout.rel}"/>`).join('')}</p:sldLayoutIdLst>` +
      `<p:txStyles><p:titleStyle>${levelStylesXml(txStyles.title, ctx)}</p:titleStyle>` +
      `<p:bodyStyle>${levelStylesXml(txStyles.body, ctx)}</p:bodyStyle>` +
      `<p:otherStyle>${levelStylesXml(txStyles.other, ctx)}</p:otherStyle></p:txStyles></p:sldMaster>`,
    `${PRESENTATION}.slideMaster+xml`,
  );
  writer.pkg.add(
    `ppt/theme/theme${themeIndex}.xml`,
    themeXml(master.theme),
    'application/vnd.openxmlformats-officedocument.theme+xml',
  );
  writer.pkg.addRel(path, REL.theme, `../theme/theme${themeIndex}.xml`);
}

const MASTER_ID_BASE = 2147483648;

export function writePptx(deck: Deck, kind: SaveKind): Uint8Array {
  const writer = new Writer(deck);
  const { pkg } = writer;
  const main = 'ppt/presentation.xml';

  pkg.addRel('', REL.document, main);
  pkg.addRel('', REL.core, 'docProps/core.xml');
  pkg.addRel('', REL.app, 'docProps/app.xml');
  pkg.add(
    'docProps/core.xml',
    coreXml(deck.props),
    'application/vnd.openxmlformats-package.core-properties+xml',
  );
  pkg.add(
    'docProps/app.xml',
    appXml(deck),
    'application/vnd.openxmlformats-officedocument.extended-properties+xml',
  );

  // Masters first, then their layouts: ids must be unique across both.
  let nextId = MASTER_ID_BASE;
  let layoutIndex = 0;
  const layoutPaths = new Map<string, string>();
  const masterEntries: { id: number; rel: string }[] = [];
  deck.masters.forEach((master, at) => {
    const masterIndex = at + 1;
    const masterPath = `ppt/slideMasters/slideMaster${masterIndex}.xml`;
    const id = nextId++;
    const entries: { id: number; rel: string }[] = [];
    for (const layout of deck.layouts) {
      if (layout.masterId !== master.id) continue;
      layoutIndex += 1;
      const path = writeLayout(writer, layout, layoutIndex, masterPath);
      layoutPaths.set(layout.id, path);
      entries.push({
        id: nextId++,
        rel: pkg.addRel(masterPath, REL.layout, `../slideLayouts/slideLayout${layoutIndex}.xml`),
      });
    }
    writeMaster(writer, master, masterIndex, masterIndex, entries);
    masterEntries.push({
      id,
      rel: pkg.addRel(main, REL.master, `slideMasters/slideMaster${masterIndex}.xml`),
    });
  });

  const fallbackLayout = layoutPaths.values().next().value ?? '';
  const hasNotes = (slide: Slide) => !!slide.notes?.trim();
  const slideEntries = deck.slides.map((slide, at) => {
    const index = at + 1;
    writeSlide(
      writer,
      slide,
      index,
      layoutPaths.get(slide.layoutId) ?? fallbackLayout,
      hasNotes(slide),
    );
    return { id: 256 + at, rel: pkg.addRel(main, REL.slide, `slides/slide${index}.xml`) };
  });

  let notesMasterRel = '';
  if (deck.slides.some(hasNotes)) {
    const themeIndex = deck.masters.length + 1;
    notesMasterRel = pkg.addRel(main, REL.notesMaster, 'notesMasters/notesMaster1.xml');
    pkg.add(
      'ppt/notesMasters/notesMaster1.xml',
      notesMasterXml(),
      `${PRESENTATION}.notesMaster+xml`,
    );
    pkg.addRel('ppt/notesMasters/notesMaster1.xml', REL.theme, `../theme/theme${themeIndex}.xml`);
    const first = deck.masters[0];
    if (first)
      pkg.add(
        `ppt/theme/theme${themeIndex}.xml`,
        themeXml(first.theme),
        'application/vnd.openxmlformats-officedocument.theme+xml',
      );
  }

  pkg.addRel(main, REL.presProps, 'presProps.xml');
  pkg.addRel(main, REL.viewProps, 'viewProps.xml');
  pkg.addRel(main, REL.theme, 'theme/theme1.xml');
  pkg.addRel(main, REL.tableStyles, 'tableStyles.xml');
  pkg.add('ppt/presProps.xml', presPropsXml(), `${PRESENTATION}.presProps+xml`);
  pkg.add('ppt/viewProps.xml', viewPropsXml(), `${PRESENTATION}.viewProps+xml`);
  pkg.add('ppt/tableStyles.xml', tableStylesXml(), `${PRESENTATION}.tableStyles+xml`);

  const presentationCtx = writer.context(main);
  pkg.add(
    main,
    XML_HEAD +
      `<p:presentation ${ROOT_NS} saveSubsetFonts="1">` +
      `<p:sldMasterIdLst>${masterEntries.map((entry) => `<p:sldMasterId id="${entry.id}" r:id="${entry.rel}"/>`).join('')}</p:sldMasterIdLst>` +
      (notesMasterRel
        ? `<p:notesMasterIdLst><p:notesMasterId r:id="${notesMasterRel}"/></p:notesMasterIdLst>`
        : '') +
      (slideEntries.length
        ? `<p:sldIdLst>${slideEntries.map((entry) => `<p:sldId id="${entry.id}" r:id="${entry.rel}"/>`).join('')}</p:sldIdLst>`
        : '') +
      `<p:sldSz cx="${emu(deck.size.w)}" cy="${emu(deck.size.h)}"/><p:notesSz cx="6858000" cy="9144000"/>` +
      `<p:defaultTextStyle>${levelStylesXml(deck.defaultStyle, presentationCtx)}</p:defaultTextStyle></p:presentation>`,
    MAIN_TYPE[kind],
  );

  return pkg.finish();
}
