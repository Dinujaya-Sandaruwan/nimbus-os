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
import { BlockDropGame } from './model';

const GAME = 'blockdrop';
const BACKGROUND = '#080b18';

export default function BlockDropApp(_props: AppProps) {
  const [ghost, setGhost] = usePref(GAME, 'ghost', true);
  const sound = useMemo(() => gameSound(GAME), []);
  const game = useMemo(() => new BlockDropGame(sound), [sound]);

  const status = useSignal(game.status);
  const score = useSignal(game.score);
  const level = useSignal(game.level);
  const lines = useSignal(game.lines);
  const best = useBestScore(GAME);
  const active = useGameActive();
  const record = useGamesStore((s) => s.record);
  const [place, setPlace] = useState(-1);
  const [showScores, setShowScores] = useState(false);

  useEffect(() => {
    game.setGhost(ghost);
  }, [game, ghost]);

  // A finished game goes into the high scores.
  useEffect(
    () =>
      game.status.subscribe(() => {
        if (game.status.value !== 'over') return;
        const final = game.score.value;
        const detail = `Level ${game.level.value} · ${game.lines.value} lines`;
        setPlace(final > 0 ? record(GAME, final, { detail }) : -1);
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
    entries: [{ label: 'Show Ghost Piece', checked: ghost, onSelect: () => setGhost(!ghost) }],
  });

  return (
    <GameLayout
      background={BACKGROUND}
      titlebarInset
      hud={
        <>
          <HudItem label="Score" value={score.toLocaleString()} />
          <HudItem label="Level" value={level} />
          <HudItem label="Lines" value={lines} />
          <HudSpacer />
          <HudItem label="Best" value={(best ?? 0).toLocaleString()} align="end" />
        </>
      }
    >
      <GameCanvas
        game={game}
        running={status === 'playing' && active && !showScores}
        redraw={ghost}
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
          title="Block Drop"
          accent="#7dd3fc"
          subtitle="Fit the falling pieces together and fill whole rows to clear them. Clear four at once, spin the T into tight spots and chain clears for big points."
        >
          <Controls
            items={[
              [['←', '→'], 'Move'],
              [['↑', 'X'], 'Rotate right'],
              [['Z', 'Q'], 'Rotate left'],
              [['↓'], 'Soft drop'],
              [['Space'], 'Hard drop'],
              [['C', 'Shift'], 'Hold'],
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
              : `${score.toLocaleString()} points · ${lines} lines`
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
