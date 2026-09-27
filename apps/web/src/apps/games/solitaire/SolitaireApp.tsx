import { useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';

import {
  GameButton,
  GameCanvas,
  GameLayout,
  HudItem,
  HudSpacer,
  Overlay,
  OverlayActions,
  ScoreTable,
  gameSound,
  useBestScore,
  useGameActive,
  useGameMenu,
  useGamesStore,
  usePref,
  useSignal,
} from '../engine';
import { SolitaireGame } from './model';
import type { DrawMode } from './rules';

const GAME = 'solitaire';

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export default function SolitaireApp(_props: AppProps) {
  const [draw, setDraw] = usePref<DrawMode>(GAME, 'draw', 1);
  const table = draw === 3 ? 'draw3' : 'draw1';
  const sound = useMemo(() => gameSound(GAME), []);
  const game = useMemo(() => new SolitaireGame(draw, sound), [draw, sound]);

  const status = useSignal(game.status);
  const score = useSignal(game.score);
  const moves = useSignal(game.moves);
  const time = useSignal(game.time);
  const busy = useSignal(game.busy);
  const frame = useSignal(game.frame);
  const canUndo = useSignal(game.canUndo);
  const celebrating = useSignal(game.celebrating);
  const best = useBestScore(GAME, table);
  const active = useGameActive();
  const record = useGamesStore((s) => s.record);
  const [place, setPlace] = useState(-1);
  const [showScores, setShowScores] = useState(false);

  // A won game goes into the high scores.
  useEffect(
    () =>
      game.status.subscribe(() => {
        if (game.status.value !== 'won') return;
        setPlace(
          record(GAME, game.score.value, {
            table,
            detail: `${clock(game.time.value)} · ${game.moves.value} moves`,
          }),
        );
      }),
    [game, record, table],
  );

  // The clock runs while the game is being played and looked at.
  useEffect(() => {
    if (status !== 'playing' || !active) return;
    const timer = setInterval(() => game.tick(), 1000);
    return () => clearInterval(timer);
  }, [game, status, active]);

  const start = () => {
    setPlace(-1);
    setShowScores(false);
    game.newGame();
  };

  useGameMenu({
    game: GAME,
    onNewGame: start,
    onShowScores: () => setShowScores(true),
    entries: [
      { label: 'Undo', shortcut: 'U', disabled: !canUndo, onSelect: () => game.undo() },
      { label: 'Hint', shortcut: 'H', onSelect: () => game.showHint() },
      { label: 'Play Out to Foundations', shortcut: 'A', onSelect: () => game.playOutNow() },
      { type: 'separator' },
      { label: 'Draw One', checked: draw === 1, onSelect: () => setDraw(1) },
      { label: 'Draw Three', checked: draw === 3, onSelect: () => setDraw(3) },
    ],
  });

  return (
    <GameLayout
      background="#154a29"
      titlebarInset
      hud={
        <>
          <HudItem label="Score" value={score.toLocaleString()} />
          <HudItem label="Moves" value={moves} />
          <HudItem label="Time" value={clock(time)} />
          <HudSpacer />
          <HudItem label="Best" value={(best ?? 0).toLocaleString()} align="end" />
        </>
      }
    >
      <GameCanvas
        game={game}
        input={game.input}
        running={busy && active}
        redraw={frame}
        background="#154a29"
      />

      {showScores ? (
        <Overlay title="High Scores" subtitle={draw === 3 ? 'Draw three' : 'Draw one'}>
          <ScoreTable game={GAME} table={table} highlight={place} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={() => setShowScores(false)}>
              Close
            </GameButton>
          </OverlayActions>
        </Overlay>
      ) : status === 'won' && !celebrating ? (
        <Overlay
          title="You Win!"
          accent="#ffd65a"
          subtitle={`${score.toLocaleString()} points in ${clock(time)} and ${moves} moves${
            place >= 0 ? ': a new high score!' : '.'
          }`}
        >
          <ScoreTable game={GAME} table={table} highlight={place} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={start}>
              Deal Again
            </GameButton>
          </OverlayActions>
        </Overlay>
      ) : null}
    </GameLayout>
  );
}
