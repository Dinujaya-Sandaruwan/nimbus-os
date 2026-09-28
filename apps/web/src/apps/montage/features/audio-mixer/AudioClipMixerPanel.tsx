/**
 * The Audio Clip Mixer: a strip for each audio track, as in Premiere,
 * that works the clip under the playhead there. Its fader is the clip's
 * Volume level and its knob the clip's pan, both at the playhead; the
 * keyframe button animates the level, after which moving the fader while
 * playing writes keyframes. Mute and solo act on the track.
 */
import {
  dragClipMix,
  mixedClip,
  setClipMix,
  toggleClipKeyframes,
} from '../../shared/commands/clip-mix';
import { clipTime } from '../../shared/commands/effects';
import { setMix } from '../../shared/commands/mixer';
import { getSequence, trackLabel } from '../../shared/model/lookup';
import type { Clip, Sequence, Track } from '../../shared/model/types';
import { playerFor } from '../../shared/playback/player';
import { effectOf, numberAt } from '../../shared/render/params';
import { sequenceView, useMontage, useMontageStore } from '../../shared/store/store';
import { Fader } from '../../shared/ui/Fader';
import { Knob } from '../../shared/ui/Knob';
import { LevelMeter } from '../../shared/ui/LevelMeter';
import styles from './Mixer.module.css';

interface StripProps {
  sequence: Sequence;
  track: Track;
  clip: Clip | null;
  playhead: number;
}

function ClipStrip({ sequence, track, clip, playhead }: StripProps) {
  const store = useMontageStore();
  const label = trackLabel(sequence, track);
  const time = clip ? clipTime(clip, sequence, playhead) : 0;
  const volume = clip ? effectOf(clip, 'volume') : undefined;
  const level = numberAt(volume, 'level', time, 0);
  const pan = numberAt(clip ? effectOf(clip, 'panner') : undefined, 'balance', time, 0) / 100;
  const animated = !!volume?.params.level?.keyframes;
  const read = () =>
    playerFor(store).playing ? (playerFor(store).levels()?.tracks.get(track.id) ?? null) : null;
  return (
    <div
      className={styles.strip}
      data-empty={!clip || undefined}
      role="group"
      aria-label={`${label} ${clip?.name ?? 'no clip'}`}
    >
      <Knob
        label={`${label} clip pan`}
        value={pan}
        onGrab={() => {
          if (!clip) return () => undefined;
          const set = dragClipMix(store, clip.id, 'balance');
          return (value) => {
            set(value * 100);
          };
        }}
        onSet={(value) => {
          if (clip) setClipMix(store, clip.id, 'balance', value * 100);
        }}
      />
      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.toggle}
          data-kind="mute"
          aria-pressed={!track.output}
          title="Mute Track"
          onClick={() => {
            setMix(store, track.id, { output: !track.output });
          }}
        >
          M
        </button>
        <button
          type="button"
          className={styles.toggle}
          data-kind="solo"
          aria-pressed={track.solo}
          title="Solo Track"
          onClick={() => {
            setMix(store, track.id, { solo: !track.solo });
          }}
        >
          S
        </button>
        <button
          type="button"
          className={styles.toggle}
          data-kind="keyframes"
          aria-pressed={animated}
          disabled={!clip}
          title="Write Volume Keyframes"
          onClick={() => {
            if (clip) toggleClipKeyframes(store, clip.id, 'level');
          }}
        >
          ◆
        </button>
      </div>
      <Fader
        label={`${label} clip volume`}
        db={level}
        onGrab={() => {
          if (!clip) return () => undefined;
          return dragClipMix(store, clip.id, 'level');
        }}
        onSet={(db) => {
          if (clip) setClipMix(store, clip.id, 'level', db);
        }}
      >
        <LevelMeter label={`${label} level`} read={read} />
      </Fader>
      <div className={styles.name} title={clip?.name ?? track.name}>
        <strong>{label}</strong> {clip?.name ?? ''}
      </div>
    </div>
  );
}

export function AudioClipMixerPanel() {
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const playhead = useMontage((s) => sequenceView(s, s.activeSequenceId).playhead);
  if (!sequence) return <div className={styles.empty}>(no sequence open)</div>;
  return (
    <div className={styles.mixer}>
      <div className={styles.tracks}>
        {sequence.audioTracks.map((track) => (
          <ClipStrip
            key={track.id}
            sequence={sequence}
            track={track}
            clip={mixedClip(sequence, track.id, playhead)}
            playhead={playhead}
          />
        ))}
      </div>
    </div>
  );
}
