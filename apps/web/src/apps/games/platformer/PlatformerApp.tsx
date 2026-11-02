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
  usePilot,
  usePref,
  useRecordScore,
  useSignal,
} from '../engine';
import { LEVELS } from './levels';
import { PlatformerGame, type Tally } from './model';

const GAME = 'platformer';
const BACKGROUND = '#141a2e';

/** The furthest level unlocked, as saved. */
function savedReach(): number {
  const saved = useGamesStore.getState().prefs[GAME]?.reached;
  return typeof saved === 'number' ? saved : 0;
}

function TallyTable({ tally, score }: { tally: Tally; score: number }) {
  const rows: [string, string][] = [
    ['Coins', String(tally.coins)],
    ['Gems', `${tally.gems} of ${tally.gemTotal}`],
    ['Flag', `+${tally.flagBonus.toLocaleString()}`],
    [`Time left ${tally.time}s`, `+${tally.timeBonus.toLocaleString()}`],
  ];
  if (tally.gemBonus > 0) rows.push(['All gems found', `+${tally.gemBonus.toLocaleString()}`]);
  rows.push(['Score', score.toLocaleString()]);
  return (
    <table
      style={{ borderSpacing: '18px 4px', margin: '0 auto', fontVariantNumeric: 'tabular-nums' }}
    >
      <tbody>
        {rows.map(([label, value], i) => (
          <tr key={label} style={i === rows.length - 1 ? { fontWeight: 700 } : undefined}>
            <td style={{ textAlign: 'left', opacity: 0.75 }}>{label}</td>
            <td style={{ textAlign: 'right' }}>{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function PlatformerApp(_props: AppProps) {
  const sound = useMemo(() => gameSound(GAME), []);
  const game = useMemo(() => new PlatformerGame(sound), [sound]);

  const status = useSignal(game.status);
  const score = useSignal(game.score);
  const coins = useSignal(game.coins);
  const lives = useSignal(game.lives);
  const level = useSignal(game.level);
  const tally = useSignal(game.tally);
  const best = useBestScore(GAME);
  const [reached] = usePref(GAME, 'reached', 0);
  const active = useGameActive();
  const piloted = usePilot() !== undefined;
  const record = useRecordScore();
  const [place, setPlace] = useState(-1);
  const [showScores, setShowScores] = useState(false);

  // Clearing a level unlocks the next, unless a computer is playing; a
  // finished game goes into the high scores.
  useEffect(
    () =>
      game.status.subscribe(() => {
        const now = game.status.value;
        if (now === 'clear' && !piloted) {
          const next = Math.min(game.level.value + 1, LEVELS.length - 1);
          useGamesStore.getState().setPref(GAME, 'reached', Math.max(savedReach(), next));
        }
        if (now !== 'over' && now !== 'won') return;
        const final = game.score.value;
        const detail = now === 'won' ? 'All worlds' : `World ${game.level.value + 1}`;
        setPlace(final > 0 ? record(GAME, final, { detail }) : -1);
      }),
    [game, record, piloted],
  );

  const start = (from = 0) => {
    setPlace(-1);
    setShowScores(false);
    game.start(from);
  };

  useAutoPause(status === 'playing', () => game.pause());
  useGameMenu({
    game: GAME,
    onNewGame: () => start(),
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

  const continueLabel = `Continue from Level ${reached + 1}`;
  const controls = (
    <Controls
      items={[
        [['←', '→', 'A', 'D'], 'Run'],
        [['Shift', 'X'], 'Sprint'],
        [['Space', '↑', 'Z', 'W'], 'Jump (hold to go higher)'],
        [['↓', 'Space'], 'Drop through a ledge'],
        [['P'], 'Pause'],
      ]}
    />
  );

  return (
    <GameLayout
      background={BACKGROUND}
      hud={
        <>
          <HudItem label="Score" value={score.toLocaleString()} />
          <HudItem label="Coins" value={coins} />
          <HudItem label="Lives" value={lives} />
          <HudItem label="World" value={`${level + 1} · ${LEVELS[level]?.name ?? ''}`} />
          <HudSpacer />
          <HudItem label="Best" value={(best ?? 0).toLocaleString()} align="end" />
        </>
      }
    >
      <GameCanvas
        game={game}
        running={status === 'playing' && active && !showScores}
        background={BACKGROUND}
        pixelated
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
          title="Cloud Hopper"
          accent="#8fd0ff"
          subtitle="Run and jump Puff through four worlds to the flag. Stomp critters (not the spiky ones), bump blocks for coins and hearts, and hunt for three hidden gems in each world."
        >
          {controls}
          <OverlayActions>
            {reached > 0 ? (
              <>
                <GameButton primary autoFocus onClick={() => start(reached)}>
                  {continueLabel}
                </GameButton>
                <GameButton onClick={() => start()}>New Game</GameButton>
              </>
            ) : (
              <GameButton primary autoFocus onClick={() => start()}>
                Play
              </GameButton>
            )}
          </OverlayActions>
        </Overlay>
      ) : status === 'paused' ? (
        <Overlay title="Paused">
          <OverlayActions>
            <GameButton primary autoFocus onClick={() => game.resume()}>
              Resume
            </GameButton>
            <GameButton onClick={() => start()}>New Game</GameButton>
          </OverlayActions>
        </Overlay>
      ) : status === 'clear' && tally ? (
        <Overlay title="Level Clear!" accent="#ffd23a" subtitle={tally.name}>
          <TallyTable tally={tally} score={score} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={() => game.nextLevel()}>
              Next: {LEVELS[level + 1]?.name ?? 'Next Level'}
            </GameButton>
          </OverlayActions>
        </Overlay>
      ) : status === 'won' ? (
        <Overlay
          title="You Made It!"
          accent="#ffd23a"
          subtitle={
            place >= 0
              ? `Every world cleared with ${score.toLocaleString()} points: a new high score!`
              : `Every world cleared with ${score.toLocaleString()} points.`
          }
        >
          {tally ? <TallyTable tally={tally} score={score} /> : null}
          <ScoreTable game={GAME} highlight={place} />
          <OverlayActions>
            <GameButton primary autoFocus onClick={() => start()}>
              Play Again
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
            {reached > 0 ? (
              <GameButton primary autoFocus onClick={() => start(reached)}>
                {continueLabel}
              </GameButton>
            ) : null}
            <GameButton primary={reached === 0} autoFocus={reached === 0} onClick={() => start()}>
              Play Again
            </GameButton>
          </OverlayActions>
        </Overlay>
      ) : null}
    </GameLayout>
  );
}
