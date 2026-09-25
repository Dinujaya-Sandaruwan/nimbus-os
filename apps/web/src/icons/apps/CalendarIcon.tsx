import { AppIcon, type IconProps } from '../AppIcon';

/** A spiral-bound desk calendar showing today's month and date. */
export function CalendarIcon({ date = new Date(), ...props }: IconProps & { date?: Date }) {
  const month = date.toLocaleDateString(undefined, { month: 'short' }).toUpperCase();
  return (
    <AppIcon {...props} label="Calendar" background={['#7c8cff', '#5461e8']}>
      <rect x="18" y="24" width="64" height="58" rx="8" fill="#fff" />
      <path d="M18 32a8 8 0 0 1 8-8h48a8 8 0 0 1 8 8v8H18z" fill="#2c3aa8" />
      {[32, 44, 56, 68].map((x) => (
        <rect
          key={x}
          x={x - 1.6}
          y="18"
          width="3.2"
          height="12"
          rx="1.6"
          fill="#e6e9ff"
          stroke="#2c3aa8"
          strokeWidth="0.8"
        />
      ))}
      <text
        x="50"
        y="38"
        textAnchor="middle"
        fontFamily="Inter Variable, Inter, sans-serif"
        fontWeight="700"
        fontSize="9"
        letterSpacing="1.5"
        fill="#fff"
      >
        {month}
      </text>
      <text
        x="50"
        y="74"
        textAnchor="middle"
        fontFamily="Inter Variable, Inter, sans-serif"
        fontWeight="600"
        fontSize="32"
        letterSpacing="-1.5"
        fill="#262a3b"
      >
        {date.getDate()}
      </text>
    </AppIcon>
  );
}
