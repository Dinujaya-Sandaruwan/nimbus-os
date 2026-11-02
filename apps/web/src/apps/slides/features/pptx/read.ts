/** Reads a .pptx, .potx or .ppsx into a deck. */
import { OFFICE_THEME, type ThemeColors } from '@/components/office/theme';

import { defaultStyle, defaultTxStyles } from '../../shared/model/defaults';
import { newId } from '../../shared/model/ids';
import { reflowDeck } from '../../shared/model/resolve';
import type {
  ClrMap,
  Deck,
  DeckProps,
  Layout,
  Master,
  Slide,
  Theme,
} from '../../shared/model/types';

import { readBackground, readShapeTree } from './readElements';
import { Source, themeFormats, type PartReader, type ThemeFormats } from './readContext';
import { readAnimations, readTransition } from './readTiming';
import { plainText, readLevels } from './readText';
import { attr, boolAttr, deep, kid, kids, numAttr, points, relAttr } from './xml';

export interface ReadResult {
  deck: Deck;
  warnings: string[];
}

const nonEmpty = (text: string | null | undefined) =>
  text === '' ? undefined : (text ?? undefined);

const relType = (name: string) => (type: string) => type.endsWith(`/${name}`);

function readClrMap(el: Element | null): ClrMap {
  const slot = (name: string, fallback: ClrMap['bg1']): ClrMap['bg1'] => {
    const value = attr(el, name);
    return value === 'lt1' || value === 'dk1' || value === 'lt2' || value === 'dk2'
      ? value
      : fallback;
  };
  return {
    bg1: slot('bg1', 'lt1'),
    tx1: slot('tx1', 'dk1'),
    bg2: slot('bg2', 'lt2'),
    tx2: slot('tx2', 'dk2'),
  };
}

function readTheme(root: Element | null): Theme {
  if (!root) return { ...OFFICE_THEME };
  const scheme = deep(root, 'clrScheme')[0];
  const colors: ThemeColors = { ...OFFICE_THEME.colors };
  for (const key of Object.keys(colors) as (keyof ThemeColors)[]) {
    const color = kids(kid(scheme, key))[0];
    const value = attr(color, 'lastClr') ?? attr(color, 'val');
    if (value && /^[0-9a-f]{6}$/i.test(value)) colors[key] = `#${value.toLowerCase()}`;
  }
  const fonts = deep(root, 'fontScheme')[0];
  const typeface = (name: string, fallback: string) =>
    nonEmpty(attr(kid(kid(fonts, name), 'latin'), 'typeface')) ?? fallback;
  const format = deep(root, 'fmtScheme')[0];
  const theme: Theme = {
    name: attr(root, 'name') ?? 'Theme',
    fonts: {
      major: typeface('majorFont', OFFICE_THEME.fonts.major),
      minor: typeface('minorFont', OFFICE_THEME.fonts.minor),
    },
    colors,
  };
  if (format) theme.formatXml = new XMLSerializer().serializeToString(format);
  return theme;
}

function readProps(source: Source): DeckProps {
  const root = source.xml('docProps/core.xml');
  const text = (name: string): string | undefined => nonEmpty(deep(root, name)[0]?.textContent);
  const props: DeckProps = {};
  const title = text('title');
  if (title) props.title = title;
  const creator = text('creator');
  if (creator) props.creator = creator;
  const created = text('created');
  if (created) props.created = created;
  const modified = text('modified');
  if (modified) props.modified = modified;
  const lastModifiedBy = text('lastModifiedBy');
  if (lastModifiedBy) props.lastModifiedBy = lastModifiedBy;
  return props;
}

interface MasterRead {
  master: Master;
  clrMap: ClrMap;
  formats: ThemeFormats;
}

function partOf(
  source: Source,
  path: string,
  read: MasterRead | Omit<MasterRead, 'master'>,
): PartReader {
  return {
    source,
    rels: source.rels(path),
    clrMap: read.clrMap,
    formats: read.formats,
    shapeIds: new Map(),
  };
}

export function readPptx(bytes: Uint8Array): ReadResult {
  const source = new Source(bytes);
  const rootRels = [...source.rels('').values()];
  const mainPath =
    rootRels.find((rel) => relType('officeDocument')(rel.type))?.target ??
    (source.bytes('ppt/presentation.xml') ? 'ppt/presentation.xml' : null);
  if (!mainPath) throw new Error('This isn’t a PowerPoint file.');
  const main = source.xml(mainPath);
  if (main?.localName !== 'presentation') throw new Error('This isn’t a PowerPoint file.');
  const mainRels = source.rels(mainPath);

  const masters: Master[] = [];
  const layouts: Layout[] = [];
  const layoutByPath = new Map<string, { layout: Layout; read: MasterRead }>();

  for (const entry of kids(kid(main, 'sldMasterIdLst'), 'sldMasterId')) {
    const masterRel = mainRels.get(relAttr(entry, 'id') ?? '');
    if (!masterRel) continue;
    const masterRoot = source.xml(masterRel.target);
    if (!masterRoot) continue;
    const rels = source.rels(masterRel.target);
    const themePath = [...rels.values()].find((rel) => relType('theme')(rel.type))?.target;
    const themeRoot = themePath ? source.xml(themePath) : null;
    const clrMap = readClrMap(kid(masterRoot, 'clrMap'));
    const formats = themeFormats(themeRoot);
    const part = partOf(source, masterRel.target, { clrMap, formats });
    const cSld = kid(masterRoot, 'cSld');
    const styles = kid(masterRoot, 'txStyles');
    const defaults = defaultTxStyles();
    const master: Master = {
      id: newId('m'),
      name: attr(themeRoot, 'name') ?? 'Master',
      theme: readTheme(themeRoot),
      clrMap,
      bg: readBackground(cSld, part) ?? { type: 'solid', color: 'background1' },
      elements: readShapeTree(cSld, part),
      txStyles: {
        title: readLevels(kid(styles, 'titleStyle'), part) ?? defaults.title,
        body: readLevels(kid(styles, 'bodyStyle'), part) ?? defaults.body,
        other: readLevels(kid(styles, 'otherStyle'), part) ?? defaults.other,
      },
    };
    masters.push(master);
    const read: MasterRead = { master, clrMap, formats };

    const listed = kids(kid(masterRoot, 'sldLayoutIdLst'), 'sldLayoutId')
      .map((item) => rels.get(relAttr(item, 'id') ?? '')?.target)
      .filter((path) => path !== undefined);
    for (const path of listed) {
      const root = source.xml(path);
      if (!root) continue;
      const layoutPart = partOf(source, path, read);
      const layoutSld = kid(root, 'cSld');
      const bg = readBackground(layoutSld, layoutPart);
      const type = attr(root, 'type');
      const shown = boolAttr(root, 'showMasterSp');
      const layout: Layout = {
        id: newId('l'),
        masterId: master.id,
        name: attr(layoutSld, 'name') ?? 'Layout',
        elements: readShapeTree(layoutSld, layoutPart),
        ...(type ? { type } : {}),
        ...(bg ? { bg } : {}),
        ...(shown === false ? { showMasterShapes: false } : {}),
      };
      layouts.push(layout);
      layoutByPath.set(path, { layout, read });
    }
  }
  if (!masters.length || !layouts.length)
    throw new Error('The presentation has no slide master or layouts.');
  const firstRead = layoutByPath.values().next().value;

  const slides: Slide[] = [];
  for (const entry of kids(kid(main, 'sldIdLst'), 'sldId')) {
    const rel = mainRels.get(relAttr(entry, 'id') ?? '');
    if (!rel) continue;
    const root = source.xml(rel.target);
    if (!root || !firstRead) continue;
    const rels = source.rels(rel.target);
    const relList = [...rels.values()];
    const layoutPath = relList.find((each) => relType('slideLayout')(each.type))?.target;
    const owner = (layoutPath ? layoutByPath.get(layoutPath) : undefined) ?? firstRead;
    const part = partOf(source, rel.target, owner.read);
    const cSld = kid(root, 'cSld');
    const elements = readShapeTree(cSld, part);
    const bg = readBackground(cSld, part);
    const transition = readTransition(root, source);
    const animations = readAnimations(root, part.shapeIds, source);
    const notesPath = relList.find((each) => relType('notesSlide')(each.type))?.target;
    const notesRoot = notesPath ? source.xml(notesPath) : null;
    const notesBody = deep(notesRoot, 'sp').find((sp) => {
      const type = attr(deep(sp, 'ph')[0], 'type');
      return type === 'body' || (deep(sp, 'ph').length > 0 && type === undefined);
    });
    const notes = plainText(kid(notesBody, 'txBody'));
    const shown = boolAttr(root, 'showMasterSp');
    slides.push({
      id: newId('s'),
      layoutId: owner.layout.id,
      elements,
      ...(bg ? { bg } : {}),
      ...(boolAttr(root, 'show') === false ? { hidden: true } : {}),
      ...(notes.trim() ? { notes } : {}),
      ...(transition ? { transition } : {}),
      ...(animations ? { animations } : {}),
      ...(shown === false ? { showMasterShapes: false } : {}),
    });
  }

  const size = kid(main, 'sldSz');
  const fallbackPart = firstRead && partOf(source, mainPath, firstRead.read);
  const deck: Deck = {
    size: {
      w: points(numAttr(size, 'cx') ?? 12192000),
      h: points(numAttr(size, 'cy') ?? 6858000),
    },
    masters,
    layouts,
    slides,
    media: source.media,
    defaultStyle:
      (fallbackPart && readLevels(kid(main, 'defaultTextStyle'), fallbackPart)) ?? defaultStyle(),
    props: readProps(source),
  };
  return { deck: reflowDeck(deck), warnings: [...source.warnings] };
}
