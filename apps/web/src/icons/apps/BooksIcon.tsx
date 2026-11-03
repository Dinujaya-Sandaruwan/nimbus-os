import { AppIcon, type IconProps } from '../AppIcon';

/** An open book on warm paper, with a ribbon marking the place. */
export function BooksIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Books"
      background={['#ff9f43', '#e8590c']}
      defs={(id) => (
        <>
          <linearGradient id={`${id}-left`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#eadfce" />
          </linearGradient>
          <linearGradient id={`${id}-right`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#efe5d6" />
            <stop offset="1" stopColor="#ffffff" />
          </linearGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <path d="M18 31c11-4 23-3 32 4v42c-9-6-21-7-32-3z" fill={`url(#${id}-left)`} />
          <path d="M82 31c-11-4-23-3-32 4v42c9-6 21-7 32-3z" fill={`url(#${id}-right)`} />
          <path d="M50 35v42" stroke="#b7a68f" strokeWidth="1.2" />
          <g stroke="#c6b7a3" strokeWidth="2" strokeLinecap="round">
            <path d="M25 41c7-1 14 0 19 3" />
            <path d="M25 49c7-1 14 0 19 3" />
            <path d="M25 57c7-1 14 0 19 3" />
            <path d="M56 44c5-3 12-4 19-3" />
            <path d="M56 52c5-3 12-4 19-3" />
          </g>
          <path d="M64 30.4v21l4.5-3.4 4.5 3.4V30.2c-3-.4-6-.4-9 .2z" fill="#d6336c" />
        </>
      )}
    </AppIcon>
  );
}
