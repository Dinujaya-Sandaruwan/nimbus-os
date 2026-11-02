/** Height and width on the ribbon, in inches as PowerPoint shows them. */
import { MoveHorizontal, MoveVertical } from 'lucide-react';

import { RibbonSpin } from '@/components/office/RibbonFields';
import { Rows } from '@/components/office/RibbonGroup';

import { withBox } from '../../shared/model/tree';
import { useSelected } from '../../shared/store/hooks';
import { useSlidesApi } from '../../shared/store/store';

export const formatInches = (points: number): string => `${(points / 72).toFixed(2)}"`;

export function parseInches(text: string): number | null {
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? value * 72 : null;
}

export function SizeSpins() {
  const store = useSlidesApi();
  const selected = useSelected();
  const [first] = selected;
  if (!first) return null;
  const setSize = (patch: { w?: number; h?: number }) => {
    const ratio = first.kind === 'picture' ? first.w / (first.h || 1) : null;
    store.getState().updateElements(
      [first.id],
      (element) =>
        withBox(element, {
          x: element.x,
          y: element.y,
          w: patch.w ?? (ratio && patch.h ? patch.h * ratio : element.w),
          h: patch.h ?? (ratio && patch.w ? patch.w / ratio : element.h),
        }),
      'Size',
      'size',
    );
  };
  return (
    <Rows>
      <RibbonSpin
        label="Height"
        icon={<MoveVertical size={14} />}
        value={first.h}
        format={formatInches}
        parse={parseInches}
        step={7.2}
        min={1}
        max={3000}
        onChange={(h) => setSize({ h })}
      />
      <RibbonSpin
        label="Width"
        icon={<MoveHorizontal size={14} />}
        value={first.w}
        format={formatInches}
        parse={parseInches}
        step={7.2}
        min={1}
        max={3000}
        onChange={(w) => setSize({ w })}
      />
    </Rows>
  );
}
