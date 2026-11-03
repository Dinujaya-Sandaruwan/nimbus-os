/** Music's sound: one engine for local files and streams, shared with everything that plays. */
import { createCompositeEngine } from '../shared/audio/composite-engine';
import { createLocalEngine } from '../shared/audio/local-engine';
import { provideEngine } from '../shared/playback';
import { streamEngine } from '../features/driving/stream';

provideEngine(createCompositeEngine(createLocalEngine(), streamEngine));
