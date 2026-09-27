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
import { RocksGame } from './model';

const GAME = 'asteroids';
const BACKGROUND = '#04050d';

export default function AsteroidsApp(_props: AppProps) {
  const game = useMemo(() => new RocksGame(gameSound(GAME)), []);

  const status = useSignal(game.status);
  const score = useSignal(game.score);
  const lives = useSignal(game.lives);
  const wave = useSignal(game.wave);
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
        setPlace(final > 0 ? record(GAME, final, { detail: `Wave ${game.wave.value}` }) : -1);
      }),
    [game, record],
  );

  // The engine and siren hum until stopped, so stop them when the window closes.
  useEffect(() => () => game.silence(), [game]);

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
          <HudItem label="Ships" value={<ShipsLeft count={lives} />} />
          <HudItem label="Wave" value={wave || '–'} />
          <HudSpacer />
          <HudItem label="Best" value={(best ?? 0).toLocaleString()} align="end" />
        </>
      }
    >
      {/* Between games the rocks keep drifting behind the overlays. */}
      <GameCanvas
        game={game}
        running={status !== 'paused' && active && !showScores}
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
          title="Space Rocks"
          accent="#8fd0ff"
          subtitle="Blast the rocks into smaller and smaller pieces and watch out for flying saucers. Your ship drifts, so ease off the thrust. A new ship every 10,000 points."
        >
          <Controls
            items={[
              [['←', '→'], 'Turn'],
              [['↑'], 'Thrust'],
              [['Space'], 'Fire'],
              [['Shift'], 'Hyperspace'],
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
              ? `${score.toLocaleString()} points on wave ${wave}: a new high score!`
              : `${score.toLocaleString()} points on wave ${wave}`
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

/** Ships in reserve as little ship outlines, with a count past five. */
function ShipsLeft({ count }: { count: number }) {
  if (count <= 0) return '–';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }} aria-label={`${count}`}>
      {Array.from({ length: Math.min(count, 5) }, (_, i) => (
        <svg key={i} width="11" height="14" viewBox="0 0 11 14" aria-hidden>
          <path
            d="M5.5 1 L10 13 L5.5 10.4 L1 13 Z"
            fill="none"
            stroke="#bff4ff"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      ))}
      {count > 5 && <span>+{count - 5}</span>}
    </span>
  );
}
