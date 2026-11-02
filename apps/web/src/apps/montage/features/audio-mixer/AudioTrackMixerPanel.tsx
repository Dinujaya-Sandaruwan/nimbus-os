/**
 * The Audio Track Mixer: a strip for each audio track of the active
 * sequence, as in Premiere, with its pan knob, mute and solo, fader and
 * meter, then the master fader and meter at the right.
 */
import { dragMix, setMix } from '../../shared/commands/mixer';
import { getSequence, trackLabel } from '../../shared/model/lookup';
import type { Sequence, Track } from '../../shared/model/types';
import { playerFor } from '../../shared/playback/player';
import { useMontage, useMontageStore } from '../../shared/store/store';
import { Fader } from '../../shared/ui/Fader';
import { Knob } from '../../shared/ui/Knob';
import { LevelMeter } from '../../shared/ui/LevelMeter';
import styles from './Mixer.module.css';

function TrackStrip({ sequence, track }: { sequence: Sequence; track: Track }) {
  const store = useMontageStore();
  const label = trackLabel(sequence, track);
  const read = () =>
    playerFor(store).playing ? (playerFor(store).levels()?.tracks.get(track.id) ?? null) : null;
  return (
    <div className={styles.strip} role="group" aria-label={`${label} ${track.name}`}>
      <Knob
        label={`${label} pan`}
        value={track.pan}
        onGrab={() => {
          const set = dragMix(store, track.id);
          return (pan) => {
            set({ pan });
          };
        }}
        onSet={(pan) => {
          setMix(store, track.id, { pan });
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
      </div>
      <Fader
        label={`${label} volume`}
        db={track.volume}
        onGrab={() => {
          const set = dragMix(store, track.id);
          return (volume) => {
            set({ volume });
          };
        }}
        onSet={(volume) => {
          setMix(store, track.id, { volume });
        }}
      >
        <LevelMeter label={`${label} level`} read={read} />
      </Fader>
      <div className={styles.name} title={track.name}>
        <strong>{label}</strong> {track.name}
      </div>
    </div>
  );
}

export function AudioTrackMixerPanel() {
  const store = useMontageStore();
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  if (!sequence) return <div className={styles.empty}>(no sequence open)</div>;
  const read = () =>
    playerFor(store).playing ? (playerFor(store).levels()?.master ?? null) : null;
  return (
    <div className={styles.mixer}>
      <div className={styles.tracks}>
        {sequence.audioTracks.map((track) => (
          <TrackStrip key={track.id} sequence={sequence} track={track} />
        ))}
      </div>
      <div className={styles.strip} data-master role="group" aria-label="Master">
        <div className={styles.knobSpace} />
        <Fader
          label="Master volume"
          db={sequence.masterVolume}
          onGrab={() => {
            const set = dragMix(store, null);
            return (volume) => {
              set({ volume });
            };
          }}
          onSet={(volume) => {
            setMix(store, null, { volume });
          }}
        >
          <LevelMeter label="Master level" read={read} scale />
        </Fader>
        <div className={styles.name}>
          <strong>Mix</strong>
        </div>
      </div>
    </div>
  );
}
