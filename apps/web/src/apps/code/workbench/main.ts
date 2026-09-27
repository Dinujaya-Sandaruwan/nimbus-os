/** Entry point of code.html, the page each Code window shows. */
import { start } from './start';

void start();

// While developing, edits reload just this page. Without this, Vite finds
// nothing that accepts them and reloads the desktop too, restarting it.
if (import.meta.hot) import.meta.hot.accept('./start', () => location.reload());
