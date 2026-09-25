import { createContext, useContext } from 'react';

/** What an app can do with the window it lives in. */
export interface WindowHandle {
  id: string;
  focused: boolean;
  setTitle: (title: string) => void;
  close: () => void;
  minimize: () => void;
  toggleMaximize: () => void;
  /** Starts moving the window, for apps that draw their own title bar. */
  startDrag: (event: React.PointerEvent<HTMLElement>) => void;
}

export const WindowContext = createContext<WindowHandle | null>(null);

export function useWindow(): WindowHandle {
  const handle = useContext(WindowContext);
  if (!handle) throw new Error('useWindow() must be used inside an app window');
  return handle;
}
