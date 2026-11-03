import type { IconProps } from '../AppIcon';
import { ObjectIcon } from '../ObjectIcon';

/**
 * A blue ribbon folded into angle brackets: two strands make the small left
 * bracket and tuck under the tall right one, which is creased at its point.
 */
export function CodeIcon(props: IconProps) {
  return (
    <ObjectIcon
      {...props}
      label="Code"
      defs={(id) => (
        <>
          <linearGradient id={`${id}-light`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6ad2ff" />
            <stop offset="1" stopColor="#1491f5" />
          </linearGradient>
          <linearGradient
            id={`${id}-shade`}
            gradientUnits="userSpaceOnUse"
            x1="84"
            y1="50"
            x2="52"
            y2="92"
          >
            <stop offset="0" stopColor="#0a4fb6" />
            <stop offset="1" stopColor="#1484ee" />
          </linearGradient>
          <linearGradient
            id={`${id}-strand-up`}
            gradientUnits="userSpaceOnUse"
            x1="10"
            y1="56"
            x2="50"
            y2="30"
          >
            <stop offset="0" stopColor="#35a8fa" />
            <stop offset="1" stopColor="#0b4fb0" />
          </linearGradient>
          <linearGradient
            id={`${id}-strand-down`}
            gradientUnits="userSpaceOnUse"
            x1="10"
            y1="44"
            x2="50"
            y2="70"
          >
            <stop offset="0" stopColor="#1f86ec" />
            <stop offset="1" stopColor="#083b90" />
          </linearGradient>
        </>
      )}
    >
      {(id) => (
        <>
          <path d="M6 50l12-10 38 29-13 11z" fill={`url(#${id}-strand-down)`} />
          <path d="M6 50l12 10 38-29-13-11z" fill={`url(#${id}-strand-up)`} />
          <path d="M40 8l26-2 28 44H71z" fill={`url(#${id}-light)`} />
          <path d="M94 50L66 94l-26-2 31-42z" fill={`url(#${id}-shade)`} />
        </>
      )}
    </ObjectIcon>
  );
}
