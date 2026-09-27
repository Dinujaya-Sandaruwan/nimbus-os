import { AppIcon, type IconProps } from '@/icons/AppIcon';

/** A fan of three cards on green felt: a back, a red ace and a black ace. */
export function SolitaireIcon(props: IconProps) {
  return (
    <AppIcon {...props} label="Solitaire" background={['#3fa35f', '#23773f', '#134a26']}>
      <g transform="rotate(-18 50 78)">
        <rect
          x="27"
          y="22"
          width="34"
          height="48"
          rx="4"
          fill="#fff"
          stroke="#0d3a1c"
          strokeOpacity="0.35"
        />
        <rect x="30" y="25" width="28" height="42" rx="2.5" fill="#223f94" />
        <path
          d="M30 32l7-7M30 39l14-14M30 46l21-21M30 53l28-28M30 60l28-28M30 67l28-28M37 67l21-21M44 67l14-14M51 67l7-7"
          stroke="#8fa9f0"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        <ellipse cx="44" cy="46" rx="7" ry="9" fill="#1a3478" stroke="#deba60" strokeWidth="1.3" />
      </g>
      <g>
        <rect
          x="33"
          y="19"
          width="34"
          height="48"
          rx="4"
          fill="#fff"
          stroke="#0d3a1c"
          strokeOpacity="0.35"
        />
        <text
          x="38"
          y="30"
          fontSize="9"
          fontWeight="700"
          fontFamily="Georgia, serif"
          fill="#c21f2b"
        >
          A
        </text>
        <path
          d="M50 50c-2-2-8-5-8-10 0-3 2-5 4.5-5 1.6 0 2.8 1 3.5 2.3.7-1.3 1.9-2.3 3.5-2.3 2.5 0 4.5 2 4.5 5 0 5-6 8-8 10z"
          fill="#c21f2b"
        />
      </g>
      <g transform="rotate(18 50 78)">
        <rect
          x="39"
          y="22"
          width="34"
          height="48"
          rx="4"
          fill="#fff"
          stroke="#0d3a1c"
          strokeOpacity="0.35"
        />
        <text
          x="44"
          y="33"
          fontSize="9"
          fontWeight="700"
          fontFamily="Georgia, serif"
          fill="#18191d"
        >
          A
        </text>
        <path
          d="M56 36c-1.5 3-9 6-9 11 0 3 2.3 4.5 4.5 4.5 1.6 0 2.7-.7 3.4-1.8-.2 2-1.3 3.4-2.9 4.3h8c-1.6-.9-2.7-2.3-2.9-4.3.7 1.1 1.8 1.8 3.4 1.8 2.2 0 4.5-1.5 4.5-4.5 0-5-7.5-8-9-11z"
          fill="#18191d"
        />
      </g>
    </AppIcon>
  );
}
