import type { AppProps } from '@/apps/types';
import { useWindow } from '@/shell/window/WindowContext';
import { useSessionStore } from '@/stores/session';

import { TerminalView } from './TerminalView';

export default function TerminalApp({ args }: AppProps) {
  const window = useWindow();
  const user = useSessionStore((s) => s.user);
  const home = user === 'root' ? '/root' : `/home/${user}`;

  return (
    <TerminalView
      user={user}
      cwd={args?.path ?? home}
      focused={window.focused}
      onTitleChange={(title) => window.setTitle(title || 'Terminal')}
      onExit={() => setTimeout(window.close, 400)}
    />
  );
}
