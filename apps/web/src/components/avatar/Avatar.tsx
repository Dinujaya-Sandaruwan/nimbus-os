import styles from './Avatar.module.css';

interface AvatarProps {
  size?: number;
}

/** The round account picture. */
export function Avatar({ size = 96 }: AvatarProps) {
  return <div className={styles.avatar} style={{ width: size, height: size }} aria-hidden />;
}
