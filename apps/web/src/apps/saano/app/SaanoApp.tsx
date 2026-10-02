import { useEffect } from 'react';

import { GAMES } from '@/apps/games/manifests';
import { PLAYABLE, play, summon } from '@/apps/saano/features/director/director';
import { Picker } from '@/apps/saano/features/picker/Picker';
import type { AppProps } from '@/apps/types';

const GAMES_TO_PICK = GAMES.filter((game) => PLAYABLE.includes(game.id));

/**
 * Saano's window: opening it brings him to the desktop to ask what to
 * play. Closing it before picking sends him home.
 */
export default function SaanoApp(_props: AppProps) {
  useEffect(summon, []);
  return <Picker games={GAMES_TO_PICK} onPick={play} />;
}
