import type { IconProps } from '@/icons/AppIcon';
import { AppIcon } from '@/icons/AppIcon';
import { useLinuxStore } from '@/system/linux/store';

/** Plates for apps without an icon, picked by name so each keeps its colour. */
const PLATES = [
  ['#6a8dff', '#3b5bdb'],
  ['#5ed49a', '#1f9d63'],
  ['#ffb35c', '#e8590c'],
  ['#c28dff', '#7b3fe4'],
  ['#ff8fa3', '#d6336c'],
  ['#66d9e8', '#1098ad'],
];

function plateFor(name: string): string[] {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return PLATES[Math.abs(hash) % PLATES.length] ?? PLATES[0] ?? [];
}

interface LinuxIconProps extends IconProps {
  appId: string;
  entryId: string | null;
  name: string;
}

/**
 * An installed program's icon on a Nimbus plate, so Linux apps sit in the
 * Dock like the others; the first letter of its name when it has none.
 */
export function LinuxIcon({ appId, entryId, name, size = 64, className }: LinuxIconProps) {
  const url = useLinuxStore(
    (state) => (entryId ? state.icons[entryId] : undefined) ?? state.appIcons[appId],
  );
  if (url) {
    return (
      <AppIcon size={size} className={className} background={['#fdfdfd', '#e9ecf1']} label={name}>
        <image
          href={url}
          x="17"
          y="17"
          width="66"
          height="66"
          preserveAspectRatio="xMidYMid meet"
        />
      </AppIcon>
    );
  }
  return (
    <AppIcon size={size} className={className} background={plateFor(name)} label={name}>
      <text
        x="50"
        y="51"
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="46"
        fontWeight="600"
        fontFamily="var(--font-sans, system-ui)"
        fill="#fff"
      >
        {(name.trim()[0] ?? '?').toUpperCase()}
      </text>
    </AppIcon>
  );
}
