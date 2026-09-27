import { useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';

import {
  Controls,
  GameButton,
  GameCanvas,
  GameLayout,
  HudItem,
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
import { DIFFICULTIES, LEVELS, type Difficulty } from './board';
import { FaceButton, Led } from './Face';
import styles from './Minesweeper.module.css';
import { MinesweeperGame } from './model';
import { BACKGROUND } from './render';

const GAME = 'minesweeper';

/** Seconds as "42.3 s" or "2:05.1". */
function formatTime(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(1)} s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds - minutes * 60).toFixed(1).padStart(4, '0')}`;
}

export default function MinesweeperApp(_props: AppProps) {
  const [saved, setDifficulty] = usePref<Difficulty>(GAME, 'difficulty', 'beginner');
  const difficulty = DIFFICULTIES.includes(saved) ? saved : 'beginner';
  const level = LEVELS[difficulty];
  const [questions, setQuestions] = usePref(GAME, 'questions', false);
  const sound = useMemo(() => gameSound(GAME), []);
  const game = useMemo(() => new MinesweeperGame({ difficulty, sound }), [difficulty, sound]);

  const status = useSignal(game.status);
  const mood = useSignal(game.mood);
  const minesLeft = useSignal(game.minesLeft);
  const seconds = useSignal(game.seconds);
  const animating = useSignal(game.animating);
  const version = useSignal(game.version);
  const finished = useSignal(game.finished);
  const best = useBestScore(GAME, difficulty);
  const active = useGameActive();
  const record = useGamesStore((s) => s.record);
  const [place, setPlace] = useState(-1);
  const [showScores, setShowScores] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => game.setQuestions(questions), [game, questions]);

  // A cleared board goes into the best times.
  useEffect(
    () =>
      game.status.subscribe(() => {
        if (game.status.value !== 'won') return;
        setPlace(record(GAME, game.finalTime, { lowerIsBetter: true, table: difficulty }));
      }),
    [game, record, difficulty],
  );

  // The clock ticks while a game is under way.
  useEffect(() => {
    if (status !== 'playing') return;
    const timer = setInterval(game.tick, 250);
    return () => clearInterval(timer);
  }, [game, status]);

  const start = () => {
    setPlace(-1);
    setShowScores(false);
    setDismissed(false);
    game.start();
  };

  const choose = (next: Difficulty) => {
    setPlace(-1);
    setShowScores(false);
    setDismissed(false);
    setDifficulty(next);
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
    entries: [
      ...DIFFICULTIES.map((d) => ({
        label: `${LEVELS[d].name} (${LEVELS[d].cols}×${LEVELS[d].rows}, ${LEVELS[d].mines} mines)`,
        checked: d === difficulty,
        onSelect: () => choose(d),
      })),
      { type: 'separator' as const },
      { label: 'Question Marks', checked: questions, onSelect: () => setQuestions(!questions) },
    ],
  });

  return (
    <GameLayout
      background={BACKGROUND}
      titlebarInset
      hud={
        <div className={styles.hud}>
          <div className={styles.side}>
            <Led label="Mines" value={minesLeft} />
            <HudItem label="Level" value={level.name} />
          </div>
          <FaceButton mood={mood} onClick={start} />
          <div className={styles.side} data-end>
            <HudItem label="Best" value={best === null ? '—' : formatTime(best)} align="end" />
            <Led label="Time" value={seconds} />
          </div>
        </div>
      }
    >
      <GameCanvas
        game={game}
        input={game.input}
        running={animating && active && status !== 'paused'}
        redraw={version}
        background={BACKGROUND}
      />

      {showScores ? (
        <Overlay
          title="Best Times"
          subtitle={`${level.name}: ${level.cols}×${level.rows}, ${level.mines} mines`}
        >
          <ScoreTable game={GAME} table={difficulty} highlight={place} format={formatTime} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={() => setShowScores(false)}>
              Close
            </GameButton>
          </OverlayActions>
        </Overlay>
      ) : status === 'paused' ? (
        <Overlay title="Paused" subtitle="The board is hidden while the clock is stopped.">
          <Controls
            items={[
              [['Click'], 'Open a cell'],
              [['Right-click', 'F'], 'Flag a mine'],
              [['Hold'], 'Flag (touch)'],
              [['Click a number'], 'Open around it'],
              [['←', '↑', '→', '↓'], 'Move'],
              [['Space'], 'Open'],
            ]}
          />
          <OverlayActions>
            <GameButton primary autoFocus onClick={() => game.resume()}>
              Resume
            </GameButton>
            <GameButton onClick={start}>New Game</GameButton>
          </OverlayActions>
        </Overlay>
      ) : status === 'won' && finished && !dismissed ? (
        <Overlay
          title="Cleared!"
          accent="#ffd54f"
          subtitle={
            place === 0
              ? `${level.name} in ${formatTime(game.finalTime)}: a new best time!`
              : place > 0
                ? `${level.name} in ${formatTime(game.finalTime)}: onto the best times!`
                : `${level.name} in ${formatTime(game.finalTime)}`
          }
        >
          <ScoreTable game={GAME} table={difficulty} highlight={place} format={formatTime} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={start}>
              Play Again
            </GameButton>
            <GameButton onClick={() => setDismissed(true)}>View Board</GameButton>
          </OverlayActions>
        </Overlay>
      ) : null}
    </GameLayout>
  );
}
