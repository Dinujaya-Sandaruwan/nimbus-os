import { AnimatePresence } from 'framer-motion';
import { useEffect, useState } from 'react';

import { BootScreen } from './shell/boot/BootScreen';
import { BrightnessLayer } from './shell/desktop/BrightnessLayer';
import { Desktop } from './shell/desktop/Desktop';
import { LockScreen } from './shell/lock/LockScreen';
import { ShutdownScreen } from './shell/lock/ShutdownScreen';
import { useSessionStore } from './stores/session';
import { powerOn, restart, shutDown } from './system/power';
import { startSystem } from './system/startup';
import { useThemeController } from './system/theme';

interface AppProps {
  /** The 3D room is already showing the boot screen's mark and bar, for the first boot to carry on from. */
  continuesBoot?: boolean;
}

export function App({ continuesBoot = false }: AppProps) {
  // Only this boot: a restart from the desktop draws its boot screen from nothing.
  const [carried, setCarried] = useState(continuesBoot);
  const phase = useSessionStore((s) => s.phase);
  const setPhase = useSessionStore((s) => s.setPhase);
  useThemeController();

  useEffect(() => {
    startSystem();
  }, []);

  const showDesktop = phase === 'desktop' || phase === 'locked';
  const showLock = phase === 'login' || phase === 'locked';

  return (
    <>
      {showDesktop && <Desktop />}
      <AnimatePresence>
        {phase === 'boot' && (
          <BootScreen
            key="boot"
            carried={carried}
            onFinished={() => {
              setCarried(false);
              setPhase('login');
            }}
          />
        )}
        {showLock && (
          <LockScreen
            key="lock"
            onUnlock={() => setPhase('desktop')}
            onRestart={() => void restart()}
            onShutDown={() => void shutDown()}
          />
        )}
        {phase === 'shutdown' && <ShutdownScreen key="shutdown" onPowerOn={powerOn} />}
      </AnimatePresence>
      <BrightnessLayer />
    </>
  );
}
