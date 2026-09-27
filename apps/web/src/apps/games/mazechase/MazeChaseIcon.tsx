import { AppIcon, type IconProps } from '@/icons/AppIcon';

/** A golden Muncher chasing a row of pellets round a neon maze corner. */
export function MazeChaseIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Maze Muncher" background={['#1b1f5e', '#0b0d33', '#03040f']}>
      <path
        d="M14 86V30a16 16 0 0 1 16-16h56M30 86V40a10 10 0 0 1 10-10h46"
        fill="none"
        stroke="#3b6bff"
        strokeWidth="7"
        strokeLinecap="round"
        opacity="0.35"
      />
      <path
        d="M14 86V30a16 16 0 0 1 16-16h56M30 86V40a10 10 0 0 1 10-10h46"
        fill="none"
        stroke="#7fa6ff"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="58" cy="52" r="2.8" fill="#ffe3cc" />
      <circle cx="70" cy="52" r="2.8" fill="#ffe3cc" />
      <circle cx="84" cy="52" r="5.5" fill="#ffd8b8" />
      <path d="M44 52L60.5 43A18 18 0 1 0 60.5 61Z" fill="#ffd52e" />
      <path
        d="M31 45A14 14 0 0 1 42 37"
        fill="none"
        stroke="#fff6b0"
        strokeWidth="3"
        strokeLinecap="round"
        opacity="0.6"
      />
      <circle cx="46" cy="42" r="2.4" fill="#2a1a00" />
      <path d="M60 88V76a10 10 0 0 1 20 0v12l-3.4-3-3.3 3-3.3-3-3.3 3-3.3-3z" fill="#ff4a5a" />
      <circle cx="66" cy="75" r="3.2" fill="#fff" />
      <circle cx="74" cy="75" r="3.2" fill="#fff" />
      <circle cx="64.6" cy="75.4" r="1.6" fill="#1a2aff" />
      <circle cx="72.6" cy="75.4" r="1.6" fill="#1a2aff" />
    </AppIcon>
  );
}
