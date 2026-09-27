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
  usePref,
  useSignal,
} from '../engine';
import { SnakeGame } from './model';

const GAME = 'snake';

export default function SnakeApp(_props: AppProps) {
  const [wrap, setWrap] = usePref(GAME, 'wrap', false);
  const table = wrap ? 'wrap' : 'walls';
  const sound = useMemo(() => gameSound(GAME), []);
  const game = useMemo(() => new SnakeGame({ wrap, sound }), [wrap, sound]);

  const status = useSignal(game.status);
  const score = useSignal(game.score);
  const length = useSignal(game.length);
  const best = useBestScore(GAME, table);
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
        setPlace(
          final > 0 ? record(GAME, final, { table, detail: `Length ${game.length.value}` }) : -1,
        );
      }),
    [game, record, table],
  );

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
    entries: [{ label: 'Wrap Around Edges', checked: wrap, onSelect: () => setWrap(!wrap) }],
  });

  return (
    <GameLayout
      background="#1f3a12"
      titlebarInset
      hud={
        <>
          <HudItem label="Score" value={score.toLocaleString()} />
          <HudItem label="Length" value={length} />
          <HudSpacer />
          <HudItem label="Best" value={(best ?? 0).toLocaleString()} align="end" />
        </>
      }
    >
      <GameCanvas
        game={game}
        running={status === 'playing' && active && !showScores}
        background="#1f3a12"
      />

      {showScores ? (
        <Overlay title="High Scores" subtitle={wrap ? 'Wrap around edges' : 'Solid walls'}>
          <ScoreTable game={GAME} table={table} highlight={place} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={() => setShowScores(false)}>
              Close
            </GameButton>
          </OverlayActions>
        </Overlay>
      ) : status === 'ready' ? (
        <Overlay
          title="Snake"
          accent="#9ed35a"
          subtitle="Eat the apples to grow. Golden apples are worth more, but don't wait too long. Don't run into the walls or your own tail."
        >
          <Controls
            items={[
              [['←', '↑', '→', '↓'], 'Steer'],
              [['P'], 'Pause'],
            ]}
          />
          <OverlayActions>
            <GameButton primary autoFocus onClick={start}>
              Play
            </GameButton>
          </OverlayActions>
        </Overlay>
      ) : status === 'paused' ? (
        <Overlay title="Paused">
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
          <ScoreTable game={GAME} table={table} highlight={place} />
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
