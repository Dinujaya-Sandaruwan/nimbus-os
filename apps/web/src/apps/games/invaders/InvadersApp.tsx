import { Fragment, useEffect, useMemo, useState } from 'react';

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
import {
  BACKGROUND,
  ROW_COLORS,
  SAUCER,
  SAUCER_COLOR,
  SPECIES,
  SPECIES_POINTS,
  type Bitmap,
} from './art';
import styles from './Invaders.module.css';
import { InvadersGame } from './model';
import { PixelSprite } from './PixelArt';

const GAME = 'invaders';

/** The title screen's key to what each alien is worth. */
const POINTS: [Bitmap, string, string][] = [
  [SAUCER[0] ?? [], SAUCER_COLOR, '= ? Mystery'],
  [SPECIES[0]?.[0] ?? [], ROW_COLORS[0], `= ${SPECIES_POINTS[0]} Points`],
  [SPECIES[1]?.[0] ?? [], ROW_COLORS[2], `= ${SPECIES_POINTS[1]} Points`],
  [SPECIES[2]?.[0] ?? [], ROW_COLORS[4], `= ${SPECIES_POINTS[2]} Points`],
];

export default function InvadersApp(_props: AppProps) {
  const sound = useMemo(() => gameSound(GAME), []);
  const game = useMemo(() => new InvadersGame(sound), [sound]);

  const status = useSignal(game.status);
  const score = useSignal(game.score);
  const lives = useSignal(game.lives);
  const wave = useSignal(game.wave);
  const banner = useSignal(game.banner);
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

  // The saucer's hum stops with the window.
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
          <HudItem label="Hi" value={Math.max(best ?? 0, score).toLocaleString()} />
          <HudSpacer />
          <HudItem label="Wave" value={wave} align="end" />
          <HudItem label="Lives" value={lives} align="end" />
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
          title="Invaders"
          accent="#4cf06f"
          subtitle="Stop the invasion before it lands. Hide behind the shields, but they won't last forever. Extra cannon at 1,500 points."
        >
          <div className={styles.points}>
            {POINTS.map(([bitmap, color, label]) => (
              <Fragment key={label}>
                <span>
                  <PixelSprite bitmap={bitmap} color={color} scale={2} />
                </span>
                <span>{label}</span>
              </Fragment>
            ))}
          </div>
          <Controls
            items={[
              [['←', '→'], 'Move'],
              [['Space'], 'Fire'],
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
          accent="#ff4b5c"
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
      ) : banner ? (
        <Overlay clear title={banner} accent="#4cf06f" subtitle="Get ready for the next wave" />
      ) : null}
    </GameLayout>
  );
}
