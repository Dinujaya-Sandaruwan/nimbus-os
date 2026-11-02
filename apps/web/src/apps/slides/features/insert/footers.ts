/** The date, footer and slide number on slides: placeholders the layouts place but slides must ask for. */
import { para } from '../../shared/model/defaults';
import { newId } from '../../shared/model/ids';
import { isFooterPlaceholder } from '../../shared/model/resolve';
import type { Deck, Run, ShapeElement, Slide, SlideElement } from '../../shared/model/types';

export interface Footers {
  /** The fixed text of the date, or null for none. */
  date: string | null;
  footer: string | null;
  number: boolean;
  skipTitle: boolean;
}

const textIn = (element: SlideElement | undefined): string | null =>
  element?.kind === 'shape'
    ? (element.text?.paras.flatMap((each) => each.runs.map((run) => run.text)).join('') ?? '')
    : null;

export function footersOf(slide: Slide | undefined): Footers {
  const find = (type: string) => slide?.elements.find((each) => each.ph?.type === type);
  return {
    date: textIn(find('dt')),
    footer: textIn(find('ftr')),
    number: !!find('sldNum'),
    skipTitle: false,
  };
}

function footerFrom(layoutElement: SlideElement, runs: Run[]): ShapeElement {
  const { x, y, w, h, name, ph } = layoutElement;
  return {
    id: newId(),
    kind: 'shape',
    name,
    x,
    y,
    w,
    h,
    geom: { prst: 'rect' },
    ...(ph ? { ph } : {}),
    text: { body: {}, paras: [{ ...para(''), runs }] },
  };
}

export function applyFooters(deck: Deck, ids: ReadonlySet<string>, footers: Footers): Deck {
  const slides = deck.slides.map((slide) => {
    if (!ids.has(slide.id)) return slide;
    const layout = deck.layouts.find((each) => each.id === slide.layoutId);
    const kept = slide.elements.filter((each) => !isFooterPlaceholder(each.ph));
    if (!layout || (footers.skipTitle && layout.type === 'title'))
      return { ...slide, elements: kept };
    const added = layout.elements.flatMap((element): ShapeElement[] => {
      switch (element.ph?.type) {
        case 'dt':
          return footers.date ? [footerFrom(element, [{ text: footers.date }])] : [];
        case 'ftr':
          return footers.footer ? [footerFrom(element, [{ text: footers.footer }])] : [];
        case 'sldNum':
          return footers.number ? [footerFrom(element, [{ text: '‹#›', field: 'slidenum' }])] : [];
        default:
          return [];
      }
    });
    return { ...slide, elements: [...kept, ...added] };
  });
  return { ...deck, slides };
}
