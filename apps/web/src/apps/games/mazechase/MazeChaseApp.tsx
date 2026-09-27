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
import { CHASERS } from './levels';
import styles from './MazeChase.module.css';
import { MazeChaseGame } from './model';

const GAME = 'mazechase';
const BACKGROUND = '#03040d';

export default function MazeChaseApp(_props: AppProps) {
  const sound = useMemo(() => gameSound(GAME), []);
  const game = useMemo(() => new MazeChaseGame({ sound }), [sound]);

  const status = useSignal(game.status);
  const score = useSignal(game.score);
  const level = useSignal(game.level);
  const lives = useSignal(game.lives);
  const best = useBestScore(GAME);
  const active = useGameActive();
  const record = useGamesStore((s) => s.record);
  const [place, setPlace] = useState(-1);
  const [showScores, setShowScores] = useState(false);

  useEffect(() => () => game.dispose(), [game]);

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
          <HudItem label="Level" value={level} />
          <HudItem label="Lives" value={Math.max(0, lives)} />
          <HudSpacer />
          <HudItem label="Best" value={(best ?? 0).toLocaleString()} align="end" />
        </>
      }
    >
      <GameCanvas
        game={game}
        running={status === 'playing' && active && !showScores}
        background={BACKGROUND}
        redraw={status}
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
          title="Maze Muncher"
          accent="#ffe14a"
          subtitle="Eat every pellet in the maze without getting caught. A power pellet turns the chasers blue: catch them before they recover for big points."
        >
          <ul className={styles.cast}>
            {CHASERS.map((kind) => (
              <li key={kind.name} style={{ color: kind.color }}>
                <span className={styles.dot} style={{ background: kind.color }} />
                {kind.name}
                <span className={styles.role}>the {kind.personality}</span>
              </li>
            ))}
          </ul>
          <Controls
            items={[
              [['←', '↑', '→', '↓'], 'Steer'],
              [['W', 'A', 'S', 'D'], 'Steer'],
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
              ? `${score.toLocaleString()} points on level ${level}: a new high score!`
              : `${score.toLocaleString()} points on level ${level}`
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
