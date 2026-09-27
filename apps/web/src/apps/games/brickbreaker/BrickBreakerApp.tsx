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
import { BrickBreakerGame } from './model';

const GAME = 'brickbreaker';
const BACKGROUND = '#07091a';

export default function BrickBreakerApp(_props: AppProps) {
  const sound = useMemo(() => gameSound(GAME), []);
  const game = useMemo(() => new BrickBreakerGame({ sound }), [sound]);

  const status = useSignal(game.status);
  const score = useSignal(game.score);
  const lives = useSignal(game.lives);
  const level = useSignal(game.level);
  const bonus = useSignal(game.bonus);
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
        setPlace(final > 0 ? record(GAME, final, { detail: `Level ${game.level.value}` }) : -1);
      }),
    [game, record],
  );

  const start = () => {
    setPlace(-1);
    setShowScores(false);
    game.start();
  };

  const playing = status === 'playing';
  useAutoPause(playing, () => game.pause());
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
          <HudItem label="Level" value={level} />
          <HudItem label="Lives" value={lives} />
          <HudSpacer />
          <HudItem label="Best" value={(best ?? 0).toLocaleString()} align="end" />
        </>
      }
    >
      <GameCanvas
        game={game}
        running={playing && active && !showScores}
        background={BACKGROUND}
        cursor={playing && !showScores ? 'none' : undefined}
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
          title="Brick Breaker"
          accent="#7cc8ff"
          subtitle="Knock out every brick without letting the ball past your paddle. Catch the falling capsules for power-ups."
        >
          <Controls
            items={[
              [['Mouse', '←', '→'], 'Move'],
              [['Click', 'Space'], 'Launch · Fire'],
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
      ) : status === 'cleared' ? (
        <Overlay
          title={`Level ${level} Clear`}
          accent="#ffe27a"
          subtitle={`Bonus ${bonus.toLocaleString()} · Score ${score.toLocaleString()}`}
        >
          <OverlayActions>
            <GameButton primary autoFocus onClick={() => game.nextLevel()}>
              Next Level
            </GameButton>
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
