import './controls.css';

import { isMuted, onMutedChange, setMuted } from '@/intro/shared/audio/audioBus';
import { find } from '@/intro/shared/dom';
import type { TimeOfDay } from '@/intro/shared/render/daylight';

const SPEAKER = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="on" d="M16 8.5a4.5 4.5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path class="off" d="M16.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const SUN = `<svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4 7 7M17 17l1.6 1.6M5.4 18.6 7 17M17 7l1.6-1.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const MOON = `<svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.5 14.6A7.8 7.8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z" fill="currentColor"/></svg>`;
const SUNSET = `<svg class="sunset" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.4 16a4.6 4.6 0 0 1 9.2 0z" fill="currentColor"/><path d="M12 5.4v2.4M4.6 9.2l1.7 1.7M19.4 9.2l-1.7 1.7M2.6 16h1.8M19.6 16h1.8M2.6 19.4h18.8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
const ARROW = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5.5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const LABEL: Record<TimeOfDay, string> = {
  day: 'Switch the room to day',
  evening: 'Switch the room to evening',
  night: 'Switch the room to night',
};

export interface ControlsOptions {
  developerUrl: string;
  onPower: () => void;
  onBack: () => void;
  /**
   * The time of day the button moves to next, and the move itself, which
   * resolves once the light has settled.
   */
  daylight: {
    upcoming: () => TimeOfDay;
    next: () => Promise<void>;
    /** Tells the button when the room changes by itself, following the clock. */
    onChange: (listener: () => void) => () => void;
  };
}

/**
 * The HTML layer over the canvas: time of day and sound toggles, a "back" button while the
 * notice is being read, and keyboard/screen-reader routes to the two things
 * the room is for (turning the PC on, or leaving for the portfolio).
 */
export function createControls(container: HTMLElement, options: ControlsOptions) {
  const root = document.createElement('div');
  root.className = 'controls';
  root.innerHTML = `
    <nav class="controls__skip" aria-label="Intro actions">
      <button type="button" class="controls__skip-item" data-action="power">Turn on the computer and start Nimbus OS</button>
      <a class="controls__skip-item" data-action="developer" target="_blank" rel="noopener">About the developer (lightweight page)</a>
    </nav>
    <p class="controls__tip" aria-hidden="true">Drag to look around</p>
    <button type="button" class="controls__back" hidden>
      <span class="controls__back-arrow">${ARROW}</span>
      <span>Back to the room</span>
      <kbd class="controls__back-key" aria-hidden="true">Esc</kbd>
    </button>
    <button type="button" class="controls__time">
      <span class="controls__time-icon">${SUN}${SUNSET}${MOON}</span>
      <span class="controls__time-text" aria-hidden="true">
        <span class="controls__time-caption">Switch to</span>
        <span class="controls__time-name" data-time="day">Day</span>
        <span class="controls__time-name" data-time="evening">Evening</span>
        <span class="controls__time-name" data-time="night">Night</span>
      </span>
    </button>
    <button type="button" class="controls__sound">${SPEAKER}</button>`;
  container.append(root);

  const power = find(root, '[data-action="power"]', HTMLButtonElement);
  const developer = find(root, '[data-action="developer"]', HTMLAnchorElement);
  const back = find(root, '.controls__back', HTMLButtonElement);
  const sound = find(root, '.controls__sound', HTMLButtonElement);
  const time = find(root, '.controls__time', HTMLButtonElement);
  const tip = find(root, '.controls__tip', HTMLParagraphElement);
  developer.href = options.developerUrl;

  const paintSound = (muted: boolean): void => {
    sound.classList.toggle('is-muted', muted);
    sound.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
    sound.setAttribute('aria-pressed', String(!muted));
  };
  paintSound(isMuted());
  const stopListening = onMutedChange(paintSound);

  // The icon shows where the button takes you next: day, evening, then night.
  const paintTime = (): void => {
    const upcoming = options.daylight.upcoming();
    time.dataset.upcoming = upcoming;
    time.setAttribute('aria-label', LABEL[upcoming]);
  };
  paintTime();
  const stopFollowingTime = options.daylight.onChange(paintTime);
  time.addEventListener('click', () => {
    if (time.classList.contains('is-pending')) return;
    time.classList.add('is-pending');
    time.setAttribute('aria-busy', 'true');
    const change = options.daylight.next();
    paintTime();
    void change.then(() => {
      time.classList.remove('is-pending');
      time.removeAttribute('aria-busy');
    });
  });

  power.addEventListener('click', options.onPower);
  back.addEventListener('click', options.onBack);
  sound.addEventListener('click', () => setMuted(!isMuted()));
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !back.hidden && !back.disabled) options.onBack();
  };
  window.addEventListener('keydown', onKey);

  const hideTip = (): void => tip.classList.add('is-hidden');
  let leaving = 0;

  return {
    /** The visitor has found out they can look around. */
    hideTip,
    setBackVisible(value: boolean): void {
      window.clearTimeout(leaving);
      back.classList.remove('is-leaving');
      back.disabled = false;
      if (value) {
        hideTip();
        back.hidden = false;
        back.focus({ preventScroll: true });
        return;
      }
      if (back.hidden) return;
      // Slide out rather than vanish, ignoring clicks on the way; the camera
      // is already flying back, so that motion is the click's feedback.
      back.classList.add('is-leaving');
      back.disabled = true;
      leaving = window.setTimeout(() => {
        back.hidden = true;
        back.disabled = false;
        back.classList.remove('is-leaving');
      }, 220);
    },
    /** Called once the machine is on: nothing here is useful any more. */
    retire(): void {
      root.classList.add('is-retired');
      power.disabled = true;
      window.clearTimeout(leaving);
      back.hidden = true;
    },
    dispose(): void {
      stopListening();
      stopFollowingTime();
      window.clearTimeout(leaving);
      window.removeEventListener('keydown', onKey);
      root.remove();
    },
  };
}

export type Controls = ReturnType<typeof createControls>;
