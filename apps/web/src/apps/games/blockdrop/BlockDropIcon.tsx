import { AppIcon, type IconProps } from '@/icons/AppIcon';

/** A glossy block, part of a stack. */
function Block({
  x,
  y,
  face,
  light,
  dark,
}: {
  x: number;
  y: number;
  face: string;
  light: string;
  dark: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="15" height="15" rx="2.2" fill={face} />
      <path d="M0 0h15l-2.6 2.6H2.6V12.4L0 15z" fill={light} opacity="0.75" />
      <path d="M15 15H0l2.6-2.6h9.8V2.6L15 0z" fill={dark} opacity="0.7" />
      <rect x="3.5" y="3.5" width="8" height="3.2" rx="1.2" fill="#fff" opacity="0.35" />
    </g>
  );
}

const CYAN = { face: '#22c7e8', light: '#a8f1ff', dark: '#0a7896' };
const PURPLE = { face: '#a54ee0', light: '#e2b5ff', dark: '#5e1f8f' };
const ORANGE = { face: '#f58a1f', light: '#ffd2a1', dark: '#9c4a00' };
const GREEN = { face: '#46c93a', light: '#b6f5a8', dark: '#1d7a17' };
const YELLOW = { face: '#f5c518', light: '#fff1a3', dark: '#a87b00' };
const RED = { face: '#ec3f4a', light: '#ffb0b4', dark: '#8f1520' };

/** A stack in a dark well with a T piece dropping into the gap. */
export function BlockDropIcon(props: IconProps) {
  return (
    <AppIcon
      {...props}
      label="Block Drop"
      background={['#2c3a86', '#151c46', '#080b18']}
      defs={(id) => (
        <linearGradient id={`${id}-streak`} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e2b5ff" stopOpacity="0" />
          <stop offset="1" stopColor="#e2b5ff" stopOpacity="0.8" />
        </linearGradient>
      )}
    >
      {(id) => (
        <>
          <rect x="18" y="12" width="64" height="76" rx="4" fill="#0b1024" opacity="0.75" />
          <path d="M18 12v76h64V12" fill="none" stroke="#4a5480" strokeWidth="2.5" />
          {/* The falling T and its streak. */}
          <rect x="35" y="10" width="15" height="22" fill={`url(#${id}-streak)`} opacity="0.6" />
          <Block x={20} y={28} {...PURPLE} />
          <Block x={35} y={28} {...PURPLE} />
          <Block x={50} y={28} {...PURPLE} />
          <Block x={35} y={43} {...PURPLE} />
          {/* The stack, with a gap under the T. */}
          <Block x={20} y={58} {...ORANGE} />
          <Block x={50} y={58} {...GREEN} />
          <Block x={65} y={58} {...GREEN} />
          <Block x={20} y={73} {...ORANGE} />
          <Block x={35} y={73} {...YELLOW} />
          <Block x={50} y={73} {...RED} />
          <Block x={65} y={73} {...CYAN} />
        </>
      )}
    </AppIcon>
  );
}
