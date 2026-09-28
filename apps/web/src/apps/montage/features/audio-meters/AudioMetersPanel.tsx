/**
 * The Audio Meters panel: the master output's left and right peak levels
 * while a monitor plays, on a dB scale, as in Premiere.
 */
import { playerFor } from '../../shared/playback/player';
import { useMontageStore } from '../../shared/store/store';
import { LevelMeter } from '../../shared/ui/LevelMeter';

export function AudioMetersPanel() {
  const store = useMontageStore();
  return (
    <LevelMeter
      label="Master level"
      scale
      read={() => (playerFor(store).playing ? (playerFor(store).levels()?.master ?? null) : null)}
    />
  );
}
