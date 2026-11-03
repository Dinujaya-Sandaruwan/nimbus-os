import { AppIcon, type IconProps } from '../AppIcon';

/** A bright globe with bold lines of longitude and latitude. */
export function WebIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Web"
      background={['#5fd6ff', '#2b86f5', '#2a4fd6']}
      defs={(id) => (
        <radialGradient id={`${id}-globe`} cx="0.35" cy="0.28" r="0.85">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d3e5ff" />
        </radialGradient>
      )}
    >
      {(id) => (
        <>
          <circle cx="50" cy="50" r="32" fill={`url(#${id}-globe)`} />
          <g fill="none" stroke="#2b7bf0" strokeWidth="3.6" strokeLinecap="round">
            <ellipse cx="50" cy="50" rx="14" ry="32" />
            <path d="M18 50h64M23.5 33h53M23.5 67h53" />
          </g>
        </>
      )}
    </AppIcon>
  );
}
