import '@fontsource-variable/jetbrains-mono';
import '@xterm/xterm/css/xterm.css';

import { FitAddon } from '@xterm/addon-fit';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { WebglAddon } from '@xterm/addon-webgl';
import { Terminal } from '@xterm/xterm';
import { useEffect, useRef } from 'react';

import { useLatest } from '@/hooks/useLatest';
import { useIsDark } from '@/system/theme';
import type { PtySession } from '@/system/vm/agent';
import { machine } from '@/system/vm/machine';

import styles from './Terminal.module.css';
import { DARK_THEME, LIGHT_THEME } from './themes';

interface TerminalViewProps {
  user: string;
  cwd?: string;
  fontSize?: number;
  /** Called when the shell sets the window title (OSC 0/2). */
  onTitleChange?: (title: string) => void;
  /** Called when the shell exits. */
  onExit?: (code: number) => void;
  /** Whether the terminal should take keyboard focus. */
  focused?: boolean;
}

/** An xterm.js terminal attached to a login shell in the Linux guest. */
export function TerminalView({
  user,
  cwd,
  fontSize = 13,
  onTitleChange,
  onExit,
  focused = true,
}: TerminalViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const callbacks = useLatest({ onTitleChange, onExit });
  const dark = useIsDark();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const terminal = new Terminal({
      fontFamily: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace",
      fontSize,
      lineHeight: 1.15,
      cursorBlink: true,
      cursorStyle: 'bar',
      allowProposedApi: true,
      scrollback: 5000,
      macOptionIsMeta: true,
      theme: dark ? DARK_THEME : LIGHT_THEME,
    });
    terminalRef.current = terminal;

    const fit = new FitAddon();
    terminal.loadAddon(fit);
    terminal.loadAddon(new WebLinksAddon());
    const unicode = new Unicode11Addon();
    terminal.loadAddon(unicode);
    terminal.unicode.activeVersion = '11';
    terminal.open(container);

    try {
      const webgl = new WebglAddon();
      webgl.onContextLoss(() => webgl.dispose());
      terminal.loadAddon(webgl);
    } catch {
      // WebGL is unavailable; xterm keeps using its DOM renderer.
    }

    fit.fit();
    const session: PtySession = machine.agent.openPty({
      cols: terminal.cols,
      rows: terminal.rows,
      user,
      cwd: cwd ?? '',
    });

    const disposables = [
      terminal.onData((data) => session.write(data)),
      terminal.onBinary((data) => {
        session.write(Uint8Array.from(data, (char) => char.charCodeAt(0)));
      }),
      terminal.onResize(({ cols, rows }) => session.resize(cols, rows)),
      terminal.onTitleChange((title) => callbacks.current.onTitleChange?.(title)),
    ];
    const offData = session.onData((data) => terminal.write(data));
    const offExit = session.onExit((code) => {
      terminal.write(
        `\r\n\x1b[2m[Process completed${code ? ` with code ${code}` : ''}]\x1b[0m\r\n`,
      );
      callbacks.current.onExit?.(code);
    });

    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (container.clientWidth > 0 && container.clientHeight > 0) fit.fit();
      });
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      offData();
      offExit();
      disposables.forEach((d) => d.dispose());
      session.kill();
      terminal.dispose();
      terminalRef.current = null;
    };
    // The session lives as long as the view; appearance and font size are
    // applied to the running terminal by the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, cwd]);

  useEffect(() => {
    const terminal = terminalRef.current;
    if (terminal) terminal.options.theme = dark ? DARK_THEME : LIGHT_THEME;
  }, [dark]);

  useEffect(() => {
    const terminal = terminalRef.current;
    if (terminal) terminal.options.fontSize = fontSize;
  }, [fontSize]);

  // Focus after the frame in which the window appeared: an exiting overlay
  // (such as the lock screen) may still hold focus during this render.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (focused) terminalRef.current?.focus();
      else terminalRef.current?.blur();
    });
    return () => cancelAnimationFrame(frame);
  }, [focused]);

  return (
    <div
      className={styles.root}
      style={{ background: (dark ? DARK_THEME : LIGHT_THEME).background }}
    >
      <div ref={containerRef} className={styles.xterm} />
    </div>
  );
}
