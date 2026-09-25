import { AnimatePresence } from 'framer-motion';
import { useEffect } from 'react';

import { BootScreen } from './shell/boot/BootScreen';
import { useSessionStore } from './stores/session';
import { startSystem } from './system/startup';
import { useThemeController } from './system/theme';

export function App() {
  const phase = useSessionStore((s) => s.phase);
  const setPhase = useSessionStore((s) => s.setPhase);
  useThemeController();

  useEffect(() => {
    startSystem();
  }, []);

  return (
    <AnimatePresence>
      {phase === 'boot' && <BootScreen key="boot" onFinished={() => setPhase('login')} />}
      {phase !== 'boot' && (
        <main key="desktop" style={{ padding: 40, color: '#fff' }}>
          Nimbus OS
        </main>
      )}
    </AnimatePresence>
  );
}
