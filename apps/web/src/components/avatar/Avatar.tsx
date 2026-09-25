import styles from './Avatar.module.css';

interface AvatarProps {
  name: string;
  size?: number;
}

const GRADIENTS = [
  ['#60a5fa', '#a78bfa'],
  ['#f472b6', '#fb923c'],
  ['#34d399', '#22d3ee'],
  ['#fbbf24', '#f87171'],
  ['#818cf8', '#e879f9'],
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : [parts[0]];
  return letters
    .map((part) => part?.[0] ?? '')
    .join('')
    .toUpperCase();
}

function hash(text: string): number {
  let value = 0;
  for (const char of text) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value;
}

/** A round avatar with the user's initials on a colourful gradient. */
export function Avatar({ name, size = 96 }: AvatarProps) {
  const [from, to] = GRADIENTS[hash(name) % GRADIENTS.length] ?? ['#60a5fa', '#a78bfa'];
  return (
    <div
      className={styles.avatar}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        backgroundImage: `linear-gradient(145deg, ${from}, ${to})`,
      }}
      aria-hidden
    >
      {initials(name)}
    </div>
  );
}
