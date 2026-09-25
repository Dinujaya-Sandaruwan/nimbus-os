import { motion } from 'framer-motion';
import { Power } from 'lucide-react';

import styles from './ShutdownScreen.module.css';

export function ShutdownScreen({ onPowerOn }: { onPowerOn: () => void }) {
  return (
    <motion.div
      className={styles.screen}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: 0.8 } }}
      exit={{ opacity: 0, transition: { duration: 0.4 } }}
    >
      <motion.button
        type="button"
        className={styles.button}
        onClick={onPowerOn}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1, transition: { delay: 0.8, duration: 0.6 } }}
        whileTap={{ scale: 0.94 }}
        aria-label="Start Nimbus"
      >
        <Power size={26} />
      </motion.button>
    </motion.div>
  );
}
