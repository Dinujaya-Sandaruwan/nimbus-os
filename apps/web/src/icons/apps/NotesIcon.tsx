import { AppIcon, type IconProps } from '../AppIcon';

/** A page with a folded corner and a pencil on an amber gradient. */
export function NotesIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Notes" background={['#ffd26f', '#ffab2e', '#f07f1d']}>
      <path
        d="M26 20h36l14 14v44a4 4 0 0 1-4 4H26a4 4 0 0 1-4-4V24a4 4 0 0 1 4-4z"
        fill="#fffaf0"
      />
      <path d="M62 20v10a4 4 0 0 0 4 4h10z" fill="#f5deb0" />
      <path
        d="M31 44h28M31 53h36M31 62h22"
        stroke="#e0a347"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <g transform="rotate(40 70 64)">
        <rect x="66" y="42" width="9" height="34" rx="2" fill="#5a67f2" />
        <rect x="66" y="42" width="9" height="6" rx="2" fill="#ff8fa3" />
        <path d="M66 76h9l-4.5 8z" fill="#f3d8a8" />
        <path d="M69.3 81.6h2.4l-1.2 2.4z" fill="#333" />
      </g>
    </AppIcon>
  );
}
