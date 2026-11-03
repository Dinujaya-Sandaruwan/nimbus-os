import '@fontsource-variable/jetbrains-mono';
import '@xterm/xterm/css/xterm.css';

import { FitAddon } from '@xterm/addon-fit';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Terminal } from '@xterm/xterm';
import { useEffect, useRef, useState } from 'react';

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
  /** A command typed into the shell once it has started. */
  command?: string;
}

/** Marks where a session stopped, in the shape of the shell's own messages. */
function exitMessage(code: number): string {
  return code
    ? `\r\n\x1b[1;31m✕\x1b[0m Session ended with code ${code}\r\n`
    : '\r\n\x1b[90mSession ended\x1b[0m\r\n';
}

/** An xterm.js terminal attached to a login shell in the Linux guest. */
export function TerminalView({
  user,
  cwd,
  fontSize = 13,
  onTitleChange,
  onExit,
  focused = true,
  command,
}: TerminalViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const callbacks = useLatest({ onTitleChange, onExit });
  const dark = useIsDark();
  /** Until the shell's first output: a session takes a moment to start in the machine. */
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const terminal = new Terminal({
      fontFamily: "'JetBrains Mono Variable', 'JetBrains Mono', ui-monospace, monospace",
      fontSize,
      lineHeight: 1.3,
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

    fit.fit();

    // The shell starts one task later: React's development double-mount
    // unmounts the first instance immediately, and this way it never
    // spawns a shell only to hang it up again.
    let session: PtySession | null = null;
    const cleanups: (() => void)[] = [];
    const startTimer = setTimeout(() => {
      setStarting(true);
      const pty = machine.agent.openPty({
        cols: terminal.cols,
        rows: terminal.rows,
        user,
        cwd: cwd ?? '',
      });
      session = pty;

      // Type the command once the shell has printed its greeting and prompt
      // (output went quiet), so it appears after the prompt like typed input.
      let pending = command ? `${command.replace(/[\r\n]+/g, ' ')}\n` : null;
      let quiet: ReturnType<typeof setTimeout> | undefined;
      const sendCommand = () => {
        if (pending === null) return;
        pty.write(pending);
        pending = null;
      };
      const fallback = pending === null ? undefined : setTimeout(sendCommand, 2000);
      cleanups.push(() => {
        clearTimeout(quiet);
        clearTimeout(fallback);
      });
      const disposables = [
        terminal.onData((data) => pty.write(data)),
        terminal.onBinary((data) => {
          pty.write(Uint8Array.from(data, (char) => char.charCodeAt(0)));
        }),
        terminal.onResize(({ cols, rows }) => pty.resize(cols, rows)),
        terminal.onTitleChange((title) => callbacks.current.onTitleChange?.(title)),
      ];
      cleanups.push(
        () => disposables.forEach((d) => d.dispose()),
        pty.onData((data) => {
          terminal.write(data);
          setStarting(false);
          if (pending !== null) {
            clearTimeout(quiet);
            quiet = setTimeout(sendCommand, 120);
          }
        }),
        pty.onExit((code) => {
          session = null;
          setStarting(false);
          terminal.write(exitMessage(code));
          callbacks.current.onExit?.(code);
        }),
      );
    }, 0);

    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (container.clientWidth > 0 && container.clientHeight > 0) fit.fit();
      });
    });
    observer.observe(container);

    return () => {
      clearTimeout(startTimer);
      observer.disconnect();
      cancelAnimationFrame(frame);
      cleanups.forEach((cleanup) => cleanup());
      session?.kill();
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
      {starting && (
        <div
          className={styles.starting}
          style={{ color: (dark ? DARK_THEME : LIGHT_THEME).foreground }}
          role="status"
          aria-label="Starting the shell"
        >
          <span />
          <span />
          <span />
        </div>
      )}
    </div>
  );
}
