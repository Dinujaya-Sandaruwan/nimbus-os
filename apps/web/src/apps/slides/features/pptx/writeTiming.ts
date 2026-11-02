/** A slide's transition and its entrance animations, as PowerPoint writes them. */
import type {
  Animation,
  AnimationEffect,
  Direction,
  Slide,
  Transition,
} from '../../shared/model/types';

import { attrs, NS } from './xml';

function transitionInner(transition: Transition): string {
  const dir = transition.dir ?? 'l';
  switch (transition.type) {
    case 'fade':
      return '<p:fade/>';
    case 'push':
      return `<p:push dir="${dir}"/>`;
    case 'wipe':
      return `<p:wipe dir="${dir}"/>`;
    case 'split':
      return '<p:split orient="vert" dir="out"/>';
    case 'cover':
      return `<p:cover dir="${dir}"/>`;
    case 'uncover':
      return `<p:pull dir="${dir}"/>`;
    case 'zoom':
      return '<p:zoom dir="in"/>';
    case 'cut':
      return '<p:cut/>';
    case 'none':
      return '';
  }
}

const speedOf = (seconds: number): string =>
  seconds <= 0.5 ? 'fast' : seconds <= 1 ? 'med' : 'slow';

/** Wrapped so PowerPoint 2010 onwards keeps the exact duration and others still read it. */
export function transitionXml(transition: Transition | undefined): string {
  if (!transition) return '';
  const own = attrs({
    spd: speedOf(transition.duration),
    advClick: transition.advanceClick === false ? false : undefined,
    advTm:
      transition.advanceAfter === undefined
        ? undefined
        : Math.round(transition.advanceAfter * 1000),
  });
  const inner = transitionInner(transition);
  const plain = `<p:transition${own}>${inner}</p:transition>`;
  if (!inner) return plain;
  return (
    `<mc:AlternateContent xmlns:mc="${NS.mc}"><mc:Choice xmlns:p14="${NS.p14}" Requires="p14">` +
    `<p:transition${own} p14:dur="${Math.round(transition.duration * 1000)}">${inner}</p:transition>` +
    `</mc:Choice><mc:Fallback>${plain}</mc:Fallback></mc:AlternateContent>`
  );
}

const PRESET_ID: Record<AnimationEffect, number> = {
  appear: 1,
  flyIn: 2,
  fade: 10,
  split: 16,
  wipe: 22,
  zoom: 23,
  bounce: 26,
  floatIn: 42,
};

/** Fly and wipe subtypes: which side the thing comes from. */
const DIR_SUBTYPE: Record<Direction, number> = { u: 1, r: 2, d: 4, l: 8 };

export function subtypeOf(animation: Animation): number {
  if (animation.effect === 'zoom') return 16;
  if (animation.effect === 'split') return 21;
  if (animation.effect === 'flyIn' || animation.effect === 'wipe')
    return DIR_SUBTYPE[animation.dir ?? 'd'];
  return 0;
}

const WIPE_FILTER: Record<Direction, string> = {
  u: 'wipe(up)',
  r: 'wipe(right)',
  d: 'wipe(down)',
  l: 'wipe(left)',
};

/** Where a fly-in starts: off the slide on the side the animation comes from. */
const FLY_FROM: Record<Direction, { attr: 'ppt_x' | 'ppt_y'; from: string }> = {
  l: { attr: 'ppt_x', from: '0-#ppt_w/2' },
  r: { attr: 'ppt_x', from: '1+#ppt_w/2' },
  u: { attr: 'ppt_y', from: '0-#ppt_h/2' },
  d: { attr: 'ppt_y', from: '1+#ppt_h/2' },
};

class TimeNodes {
  private next = 1;
  id(): number {
    return this.next++;
  }
}

function target(spid: number): string {
  return `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>`;
}

function behaviors(animation: Animation, spid: number, ids: TimeNodes): string {
  const ms = Math.round(animation.duration * 1000);
  const set =
    `<p:set><p:cBhvr><p:cTn id="${ids.id()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>` +
    `${target(spid)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr>` +
    '<p:to><p:strVal val="visible"/></p:to></p:set>';
  const effect = (filter: string) =>
    `<p:animEffect transition="in" filter="${filter}"><p:cBhvr><p:cTn id="${ids.id()}" dur="${ms}"/>${target(spid)}</p:cBhvr></p:animEffect>`;
  const move = (attr: string, from: string, to: string) =>
    `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="${ids.id()}" dur="${ms}" fill="hold"/>` +
    `${target(spid)}<p:attrNameLst><p:attrName>${attr}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst>` +
    `<p:tav tm="0"><p:val><p:strVal val="${from}"/></p:val></p:tav>` +
    `<p:tav tm="100000"><p:val><p:strVal val="${to}"/></p:val></p:tav></p:tavLst></p:anim>`;
  switch (animation.effect) {
    case 'appear':
      return set;
    case 'fade':
      return set + effect('fade');
    case 'wipe':
      return set + effect(WIPE_FILTER[animation.dir ?? 'd']);
    case 'split':
      return set + effect('barn(inVertical)');
    case 'flyIn': {
      const { attr, from } = FLY_FROM[animation.dir ?? 'd'];
      const other = attr === 'ppt_x' ? 'ppt_y' : 'ppt_x';
      return set + move(attr, from, `#${attr}`) + move(other, `#${other}`, `#${other}`);
    }
    case 'floatIn':
      return set + effect('fade') + move('ppt_y', '#ppt_y+.1', '#ppt_y');
    case 'zoom':
      return set + move('ppt_w', '0', '#ppt_w') + move('ppt_h', '0', '#ppt_h');
    case 'bounce':
      return set + effect('fade') + move('ppt_y', '#ppt_y-.15', '#ppt_y');
  }
}

/** The animation tree: click steps, holding groups that follow on, holding effects. */
export function timingXml(slide: Slide, shapeId: (elementId: string) => number): string {
  const animations = (slide.animations ?? []).filter((each) => shapeId(each.target) > 0);
  if (!animations.length) return '';

  // A first animation that isn't on a click still waits for the slide, as PowerPoint's does.
  const clicks: Animation[][][] = [];
  for (const animation of animations) {
    const click = clicks[clicks.length - 1];
    if (!click || animation.trigger === 'click') clicks.push([[animation]]);
    else if (animation.trigger === 'after') click.push([animation]);
    else click[click.length - 1]?.push(animation);
  }

  const ids = new TimeNodes();
  const rootId = ids.id();
  const seqId = ids.id();
  const steps = clicks
    .map((click) => {
      const stepId = ids.id();
      let offset = 0;
      const followers = click
        .map((group) => {
          const groupId = ids.id();
          const start = offset;
          offset += Math.max(...group.map((each) => (each.delay + each.duration) * 1000));
          const effects = group
            .map((animation) => {
              const effectId = ids.id();
              const nodeType =
                animation.trigger === 'click'
                  ? 'clickEffect'
                  : animation.trigger === 'after'
                    ? 'afterEffect'
                    : 'withEffect';
              return (
                `<p:par><p:cTn id="${effectId}" presetID="${PRESET_ID[animation.effect]}" presetClass="entr" ` +
                `presetSubtype="${subtypeOf(animation)}" fill="hold" nodeType="${nodeType}">` +
                `<p:stCondLst><p:cond delay="${Math.round(animation.delay * 1000)}"/></p:stCondLst>` +
                `<p:childTnLst>${behaviors(animation, shapeId(animation.target), ids)}</p:childTnLst></p:cTn></p:par>`
              );
            })
            .join('');
          return (
            `<p:par><p:cTn id="${groupId}" fill="hold"><p:stCondLst><p:cond delay="${Math.round(start)}"/></p:stCondLst>` +
            `<p:childTnLst>${effects}</p:childTnLst></p:cTn></p:par>`
          );
        })
        .join('');
      return (
        `<p:par><p:cTn id="${stepId}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst>` +
        `<p:childTnLst>${followers}</p:childTnLst></p:cTn></p:par>`
      );
    })
    .join('');

  return (
    `<p:timing><p:tnLst><p:par><p:cTn id="${rootId}" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>` +
    `<p:seq concurrent="1" nextAc="seek"><p:cTn id="${seqId}" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${steps}</p:childTnLst></p:cTn>` +
    '<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>' +
    '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>' +
    '</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>'
  );
}
