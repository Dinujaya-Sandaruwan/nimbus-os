import type { OfficeTheme } from '@/components/office/theme';

import { iconCount, type CfRule } from '../../../shared/model/conditionalFormat';
import { resolveColor } from '../logic/colors';

import { CfIconGlyph } from './CfIconGlyph';
import { FormatPreview } from './FormatPreview';

const BOX = { height: 20, minWidth: 120, border: '1px solid #C8C8C8' } as const;

/** The Rules Manager's Format column: sample text, a scale, a bar or the set's icons. */
export function RulePreview({ rule, theme }: { rule: CfRule; theme: OfficeTheme }) {
  switch (rule.type) {
    case 'colorScale': {
      const colors = rule.colorScale.stops.map((stop) => resolveColor(stop.color, theme.colors));
      return (
        <div
          role="img"
          aria-label="Color scale"
          style={{ ...BOX, background: `linear-gradient(to right, ${colors.join(', ')})` }}
        />
      );
    }
    case 'dataBar': {
      const color = resolveColor(rule.dataBar.color, theme.colors);
      return (
        <div role="img" aria-label="Data bar" style={{ ...BOX, background: '#FFFFFF' }}>
          <div
            style={{
              width: '70%',
              height: '100%',
              background: rule.dataBar.gradient
                ? `linear-gradient(to right, ${color}, #FFFFFF)`
                : color,
            }}
          />
        </div>
      );
    }
    case 'iconSet': {
      const set = rule.iconSet;
      const count = set.icons?.length ?? iconCount(set.name);
      const icons = Array.from({ length: count }, (_, i) => {
        const slot = set.reverse ? i : count - 1 - i;
        return set.icons ? set.icons[slot] : { set: set.name, index: slot };
      });
      return (
        <div role="img" aria-label="Icon set" style={{ display: 'flex', gap: 2 }}>
          {icons.map((icon, i) =>
            icon ? <CfIconGlyph key={i} icon={icon} /> : <span key={i} style={{ width: 16 }} />,
          )}
        </div>
      );
    }
    default:
      return <FormatPreview format={rule.format} theme={theme} />;
  }
}
