/**
 * What the games share: a fixed-step canvas loop with input, synthesised
 * sound, particles and other effects, saved high scores and preferences,
 * the Game menu, and the overlays and heads-up bar around the play area.
 */
export {
  FloatingText,
  Layer,
  Particles,
  Shake,
  clamp,
  lerp,
  pick,
  rand,
  randInt,
  type BurstOptions,
} from './fx';
export {
  Keys,
  Stamina,
  botPilot,
  defineBot,
  type Bot,
  type BotContext,
  type BotFactory,
} from './bot';
export { GameCanvas, type CanvasGame } from './GameCanvas';
export {
  Signal,
  useAutoPause,
  useGameActive,
  useGameMenu,
  useSignal,
  type GameMenuOptions,
} from './hooks';
export { Input } from './input';
export { startLoop } from './loop';
export { pilotWindow, usePilot, type Pilot } from './pilot';
export { gameSound, note, type GameSound, type SustainedSound, type Tone } from './sound';
export {
  tableKey,
  useBestScore,
  useGamesStore,
  usePref,
  useRecordScore,
  useScores,
  type ScoreEntry,
  type ScoreOptions,
} from './store';
export {
  Controls,
  GameButton,
  GameLayout,
  HudItem,
  HudSpacer,
  Overlay,
  OverlayActions,
  ScoreTable,
} from './ui';
