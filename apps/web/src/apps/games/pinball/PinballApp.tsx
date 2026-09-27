import { useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';

import {
  Controls,
  GameButton,
  GameCanvas,
  GameLayout,
  HudItem,
  HudSpacer,
  Overlay,
  OverlayActions,
  ScoreTable,
  gameSound,
  useAutoPause,
  useBestScore,
  useGameActive,
  useGameMenu,
  useGamesStore,
  useSignal,
} from '../engine';
import { BALLS_PER_GAME, PinballGame } from './model';

const GAME = 'pinball';
const BACKGROUND = '#07070b';

const CONTROLS: [string[], string][] = [
  [['Z', '⇧', '←'], 'Left flipper'],
  [['/', '⇧', '→'], 'Right flipper'],
  [['Space', '↓'], 'Hold to pull the plunger, let go to launch'],
  [['X'], 'Nudge (careful, or it tilts)'],
  [['P'], 'Pause'],
];

export default function PinballApp(_props: AppProps) {
  const sound = useMemo(() => gameSound(GAME), []);
  const game = useMemo(() => new PinballGame({ sound }), [sound]);

  const status = useSignal(game.status);
  const score = useSignal(game.score);
  const ball = useSignal(game.ballNumber);
  const rank = useSignal(game.rankName);
  const best = useBestScore(GAME);
  const active = useGameActive();
  const record = useGamesStore((s) => s.record);
  const [place, setPlace] = useState(-1);
  const [showScores, setShowScores] = useState(false);

  // A finished game goes into the high scores.
  useEffect(
    () =>
      game.status.subscribe(() => {
        if (game.status.value !== 'over') return;
        const final = game.score.value;
        setPlace(final > 0 ? record(GAME, final, { detail: game.rankName.value }) : -1);
      }),
    [game, record],
  );

  // The ball's rumble is a held sound; stop it when the window closes.
  useEffect(() => () => game.dispose(), [game]);

  const start = () => {
    setPlace(-1);
    setShowScores(false);
    game.start();
  };

  useAutoPause(status === 'playing', () => game.pause());
  useGameMenu({
    game: GAME,
    onNewGame: start,
    paused: status === 'paused',
    onTogglePause: () => {
      if (showScores) setShowScores(false);
      else if (status === 'paused') game.resume();
      else game.pause();
    },
    onShowScores: () => {
      game.pause();
      setShowScores(true);
    },
  });

  return (
    <GameLayout
      background={BACKGROUND}
      titlebarInset
      hud={
        <>
          <HudItem label="Score" value={score.toLocaleString()} />
          <HudItem label="Ball" value={`${Math.min(ball, BALLS_PER_GAME)}/${BALLS_PER_GAME}`} />
          <HudSpacer />
          <HudItem label="Best" value={(best ?? 0).toLocaleString()} align="end" />
        </>
      }
    >
      <GameCanvas
        game={game}
        running={status === 'playing' && active && !showScores}
        background={BACKGROUND}
      />

      {showScores ? (
        <Overlay title="High Scores">
          <ScoreTable game={GAME} highlight={place} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={() => setShowScores(false)}>
              Close
            </GameButton>
          </OverlayActions>
        </Overlay>
      ) : status === 'ready' ? (
        <Overlay
          title="Space Pinball"
          accent="#7cf3ff"
          subtitle="Three balls to rise from Cadet to Admiral. Light the top lanes for bonus multipliers, drop the target bank, shoot the orbit and dock in the saucer to finish missions."
        >
          <Controls items={CONTROLS} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={start}>
              Play
            </GameButton>
          </OverlayActions>
        </Overlay>
      ) : status === 'paused' ? (
        <Overlay title="Paused" subtitle={`Rank: ${rank.toLowerCase()}`}>
          <Controls items={CONTROLS} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={() => game.resume()}>
              Resume
            </GameButton>
            <GameButton onClick={start}>New Game</GameButton>
          </OverlayActions>
        </Overlay>
      ) : status === 'over' ? (
        <Overlay
          title="Game Over"
          subtitle={
            place >= 0
              ? `${score.toLocaleString()} points: a new high score!`
              : `${score.toLocaleString()} points`
          }
        >
          <ScoreTable game={GAME} highlight={place} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={start}>
              Play Again
            </GameButton>
          </OverlayActions>
        </Overlay>
      ) : null}
    </GameLayout>
  );
}
