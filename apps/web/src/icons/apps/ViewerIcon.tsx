import { AppIcon, type IconProps } from '../AppIcon';

/** A landscape photograph filling the plate: sky, sun and two ridges of hills. */
export function ViewerIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Viewer"
      background={['#2a6cf0', '#5cb8ff', '#ffd9b0']}
      defs={(id) => (
        <>
          <linearGradient id={`${id}-far`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4c63d8" />
            <stop offset="1" stopColor="#7f8ff0" />
          </linearGradient>
          <linearGradient id={`${id}-near`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#24c78a" />
            <stop offset="1" stopColor="#0b7f63" />
          </linearGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <circle cx="68" cy="33" r="11" fill="#ffe27a" />
          <path d="M0 68l26-27 19 18 14-10 41 34v17H0z" fill={`url(#${id}-far)`} />
          <path d="M0 80l32-20 28 15 18-8 22 12v21H0z" fill={`url(#${id}-near)`} />
        </>
      )}
    </AppIcon>
  );
}
