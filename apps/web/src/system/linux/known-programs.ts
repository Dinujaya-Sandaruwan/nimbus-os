/**
 * Classic X programs whose packages install no desktop entry (xeyes, xclock
 * and friends), so they would never reach the Launcher. The catalog lists
 * them while they are installed, unless an entry of their own turns up.
 */
import type { DesktopEntry } from './desktop-entry';

/** Where packages put the programs. */
export const PROGRAM_FOLDERS = ['/usr/local/bin', '/usr/bin'];

function program(id: string, name: string, genericName: string, comment: string): DesktopEntry {
  return {
    id,
    name,
    genericName,
    comment,
    exec: id,
    icon: id,
    terminal: false,
    keywords: [id, 'x11'],
    categories: [],
  };
}

export const KNOWN_PROGRAMS: DesktopEntry[] = [
  program('xeyes', 'XEyes', 'Eyes', 'A pair of eyes that follow the pointer'),
  program('xclock', 'XClock', 'Clock', 'An analog clock'),
  program('oclock', 'OClock', 'Clock', 'A round clock'),
  program('xcalc', 'XCalc', 'Calculator', 'A scientific calculator'),
  program('xlogo', 'XLogo', 'X Logo', 'The X Window System logo'),
  program('xedit', 'XEdit', 'Text Editor', 'A simple text editor'),
  program('xman', 'XMan', 'Manual Pages', 'Browse the manual pages'),
  program('xmag', 'XMag', 'Magnifier', 'Magnify part of the screen'),
  program('xload', 'XLoad', 'System Load', 'A graph of the system load'),
  program('xfontsel', 'XFontSel', 'Font Selector', 'Browse the X fonts'),
  program('xgc', 'XGC', 'Graphics Demo', 'Try out X drawing operations'),
  program('ico', 'Ico', 'Polyhedron', 'A bouncing polyhedron'),
  program('glxgears', 'GLX Gears', 'Gears', 'Spinning gears drawn with OpenGL'),
];
