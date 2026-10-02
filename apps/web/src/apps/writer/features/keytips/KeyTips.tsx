import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

import {
  isSplitArrow,
  KEY_TIP_ATTRIBUTE,
  RIBBON_CONTROLS,
} from '@/components/office/ribbonControls';

import { keyTipCodes, matchKeyTip } from './codes';
import styles from './KeyTips.module.css';

interface Tip {
  element: HTMLElement;
  code: string;
  x: number;
  y: number;
}

/** The tabs and the title bar's controls, then the controls on the tab showing. */
type Level = 'top' | 'tab';

const CHARACTER = /^[a-z0-9]$/i;

/** Whether a control can be seen and used where it is, not covered by the backstage or a dialog. */
function reachable(element: HTMLElement, bounds: DOMRect): boolean {
  if (element.matches(':disabled')) return false;
  const rect = element.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return false;
  const top = element.ownerDocument.elementFromPoint(x, y);
  return !!top && (element.contains(top) || top.contains(element));
}

/** The tips at a level, placed at the foot of their controls. */
function collect(root: HTMLElement, level: Level): Tip[] {
  const bounds = root.getBoundingClientRect();
  let elements: HTMLElement[];
  let codes: string[];
  if (level === 'top') {
    elements = [...root.querySelectorAll<HTMLElement>(`[${KEY_TIP_ATTRIBUTE}]`)].filter((element) =>
      reachable(element, bounds),
    );
    codes = elements.map((element) => element.getAttribute(KEY_TIP_ATTRIBUTE) ?? '');
  } else {
    const panel = root.querySelector('[role="tabpanel"]');
    elements = panel
      ? [...panel.querySelectorAll<HTMLElement>(RIBBON_CONTROLS)].filter(
          (element) => !isSplitArrow(element) && reachable(element, bounds),
        )
      : [];
    codes = keyTipCodes(elements.map((element) => element.getAttribute('aria-label') ?? ''));
  }
  return elements.map((element, index) => {
    const rect = element.getBoundingClientRect();
    return {
      element,
      code: codes[index] ?? '',
      x: rect.left + rect.width / 2 - bounds.left,
      y: rect.bottom - bounds.top,
    };
  });
}

/**
 * Word's key tips: pressing and letting go of Alt, or F10, labels the
 * ribbon's tabs and the title bar's controls with letters, and typing a
 * tab's letters labels the controls on it. Typing a control's letters
 * runs it as a click would. Escape goes back a level; a click, or the
 * window losing the focus, puts the letters away.
 */
export function KeyTips({ root }: { root: RefObject<HTMLElement | null> }) {
  const [level, setLevel] = useState<Level | null>(null);
  const [typed, setTyped] = useState('');
  const [tips, setTips] = useState<Tip[]>([]);
  // The listeners read these, so they needn't be added again as the tips change.
  const current = useRef({ level, typed, tips });
  useLayoutEffect(() => {
    current.current = { level, typed, tips };
  });

  // Placed a frame after the level changes, once a tab chosen has drawn its controls.
  useEffect(() => {
    const element = root.current;
    if (!level || !element) return;
    const frame = requestAnimationFrame(() => setTips(collect(element, level)));
    return () => cancelAnimationFrame(frame);
  }, [root, level]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    let armed = false;

    const show = (next: Level | null, text = '') => {
      setLevel(next);
      setTyped(text);
      if (!next) setTips([]);
    };

    const run = (tip: Tip) => {
      const control = tip.element;
      if (control.getAttribute('role') === 'tab') {
        control.click();
        setTips([]);
        show('tab');
        return;
      }
      show(null);
      if (control instanceof HTMLButtonElement) control.click();
      else control.focus();
    };

    const type = (key: string, among: Tip[]) => {
      const next = current.current.typed + key.toUpperCase();
      const match = matchKeyTip(
        among.map((tip) => tip.code),
        next,
      );
      if (match.kind === 'run') {
        const tip = among[match.index];
        if (tip) run(tip);
      } else if (match.kind === 'narrow') setTyped(next);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const { level } = current.current;
      if (event.key === 'Alt') {
        armed = !event.ctrlKey && !event.metaKey && !event.shiftKey;
        return;
      }
      armed = false;
      if (!level) {
        if (event.key === 'F10' && !event.altKey && !event.ctrlKey && !event.shiftKey) {
          event.preventDefault();
          show('top');
        } else if (
          event.altKey &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.shiftKey &&
          CHARACTER.test(event.key)
        ) {
          // Alt with a tab's letter goes straight to it, as Alt+H goes to Home.
          const top = collect(element, 'top');
          if (
            matchKeyTip(
              top.map((tip) => tip.code),
              event.key.toUpperCase(),
            ).kind === 'none'
          )
            return;
          event.preventDefault();
          event.stopPropagation();
          setTips(top);
          show('top');
          type(event.key, top);
        }
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (level === 'tab') show('top');
        else show(null);
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        event.stopPropagation();
        setTyped(current.current.typed.slice(0, -1));
      } else if (CHARACTER.test(event.key) && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        event.stopPropagation();
        type(event.key, current.current.tips);
      } else if (!['Shift', 'Control', 'Meta'].includes(event.key)) show(null);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== 'Alt' || !armed) return;
      armed = false;
      event.preventDefault();
      show(current.current.level ? null : 'top');
    };

    const hide = () => {
      if (current.current.level) show(null);
    };
    const onFocusOut = (event: FocusEvent) => {
      if (!element.contains(event.relatedTarget as Node | null)) hide();
    };

    element.addEventListener('keydown', onKeyDown, true);
    element.addEventListener('keyup', onKeyUp, true);
    element.addEventListener('pointerdown', hide, true);
    element.addEventListener('wheel', hide, { capture: true, passive: true });
    element.addEventListener('focusout', onFocusOut);
    window.addEventListener('blur', hide);
    window.addEventListener('resize', hide);
    return () => {
      element.removeEventListener('keydown', onKeyDown, true);
      element.removeEventListener('keyup', onKeyUp, true);
      element.removeEventListener('pointerdown', hide, true);
      element.removeEventListener('wheel', hide, true);
      element.removeEventListener('focusout', onFocusOut);
      window.removeEventListener('blur', hide);
      window.removeEventListener('resize', hide);
    };
  }, [root]);

  if (!level) return null;
  return (
    <div className={styles.layer} aria-hidden>
      {tips
        .filter((tip) => tip.code.startsWith(typed))
        .map((tip) => (
          <span key={tip.code} className={styles.tip} style={{ left: tip.x, top: tip.y }}>
            {tip.code}
          </span>
        ))}
    </div>
  );
}
