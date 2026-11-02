/**
 * The Effect Controls panel: the selected clip's effects, Motion and
 * Opacity first, with every setting at the playhead, and a lane spanning
 * the clip where keyframes sit. Click or drag in the lane's ruler to move
 * the playhead; Delete removes the chosen effect. A transition selected in
 * the Timeline shows its own settings instead.
 */
import { useState } from 'react';

import { clipTime, shownClips } from '../../shared/commands/effects';
import { setPlayhead } from '../../shared/commands/sequence';
import { removeSelectedTransition } from '../../shared/commands/transitions';
import { effectContext } from '../../shared/edit/effects';
import { findTransition } from '../../shared/edit/transitions';
import { getSequence, getSource } from '../../shared/model/lookup';
import type { Clip, Id, Sequence } from '../../shared/model/types';
import { sequenceView, useMontage, useMontageStore } from '../../shared/store/store';
import { formatTimecode } from '../../shared/time';
import * as act from './actions';
import styles from './EffectControls.module.css';
import { EffectSection } from './EffectSection';
import { frameAtFraction, laneFraction } from './lane';
import { TransitionControls } from './TransitionControls';

function Ruler({ clip, sequence, playhead }: { clip: Clip; sequence: Sequence; playhead: number }) {
  const store = useMontageStore();
  const seek = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setPlayhead(store, frameAtFraction(clip, (event.clientX - box.left) / box.width));
  };
  const at = laneFraction(clip, playhead);
  return (
    <div
      className={styles.ruler}
      aria-label="Clip time ruler"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        seek(event);
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) seek(event);
      }}
    >
      <span>{formatTimecode(clip.start, sequence.rate)}</span>
      <span>{formatTimecode(clip.start + clip.duration, sequence.rate)}</span>
      {at >= 0 && at <= 1 && (
        <div className={styles.rulerHead} style={{ left: `${String(at * 100)}%` }} />
      )}
    </div>
  );
}

interface ClipEffectsProps {
  heading: string;
  clip: Clip;
  sequence: Sequence;
  playhead: number;
  closed: ReadonlySet<Id>;
  onToggle: (id: Id) => void;
  selected: Id | null;
  onSelect: (id: Id) => void;
}

function ClipEffects({ heading, clip, sequence, playhead, ...rest }: ClipEffectsProps) {
  const project = useMontage((s) => s.project);
  const context = effectContext(project, sequence, clip);
  const time = clipTime(clip, sequence, playhead);
  const applied = clip.effects.filter((e) => !e.intrinsic);
  return (
    <>
      <div className={styles.kindHeading}>{heading}</div>
      {clip.effects.map((effect) => (
        <EffectSection
          key={effect.id}
          effect={effect}
          clip={clip}
          sequence={sequence}
          context={context}
          time={time}
          index={applied.indexOf(effect)}
          count={applied.length}
          open={!rest.closed.has(effect.id)}
          onToggleOpen={() => {
            rest.onToggle(effect.id);
          }}
          selected={rest.selected === effect.id}
          onSelect={() => {
            rest.onSelect(effect.id);
          }}
        />
      ))}
    </>
  );
}

export function EffectControlsPanel() {
  const store = useMontageStore();
  const project = useMontage((s) => s.project);
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const shown = useMontage((s) => s.selectedClips);
  const playhead = useMontage((s) => sequenceView(s, s.activeSequenceId).playhead);
  const [closed, setClosed] = useState<ReadonlySet<Id>>(new Set());
  const [selected, setSelected] = useState<Id | null>(null);
  const transitionId = useMontage((s) => s.selectedTransition);
  const clips = shownClips({ selectedClips: shown }, sequence);
  const transition = sequence && transitionId ? findTransition(sequence, transitionId) : null;

  if (sequence && transition) {
    return (
      <div
        className={styles.panel}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key !== 'Delete' && event.key !== 'Backspace') return;
          event.preventDefault();
          removeSelectedTransition(store);
        }}
      >
        <div className={styles.body}>
          <div className={styles.content}>
            <TransitionControls selected={transition} sequence={sequence} />
          </div>
        </div>
        <div className={styles.footer}>{formatTimecode(playhead, sequence.rate)}</div>
      </div>
    );
  }
  if (!sequence || !clips) {
    return <div className={styles.empty}>(no clips selected)</div>;
  }
  const primary = clips.video ?? clips.audio;
  if (!primary) return null;
  const source = getSource(project, primary.sourceId);
  const at = laneFraction(primary, playhead);
  const toggle = (id: Id) => {
    setClosed((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };
  const common = { sequence, playhead, closed, onToggle: toggle, selected, onSelect: setSelected };

  return (
    <div
      className={styles.panel}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== 'Delete' && event.key !== 'Backspace') return;
        const owner = [clips.video, clips.audio].find((c) =>
          c?.effects.some((e) => e.id === selected && !e.intrinsic),
        );
        if (!owner || !selected) return;
        event.preventDefault();
        act.removeEffect(store, owner.id, selected);
        setSelected(null);
      }}
    >
      <div className={styles.header}>
        <div className={styles.titles}>
          <span className={styles.clipTitle} title={source?.name}>
            Source · {source?.name ?? 'Missing'}
          </span>
          <span className={styles.clipTitle} title={primary.name}>
            {sequence.name} · {primary.name}
          </span>
        </div>
        <Ruler clip={primary} sequence={sequence} playhead={playhead} />
      </div>
      <div className={styles.body}>
        <div className={styles.content}>
          {clips.video && <ClipEffects heading="Video" clip={clips.video} {...common} />}
          {clips.audio && <ClipEffects heading="Audio" clip={clips.audio} {...common} />}
          {at >= 0 && at <= 1 && (
            <div
              className={styles.playhead}
              style={{ left: `calc(var(--split) + (100% - var(--split)) * ${String(at)})` }}
            />
          )}
        </div>
      </div>
      <div className={styles.footer}>{formatTimecode(playhead, sequence.rate)}</div>
    </div>
  );
}
