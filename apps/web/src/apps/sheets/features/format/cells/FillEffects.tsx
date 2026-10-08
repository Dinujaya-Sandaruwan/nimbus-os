import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { ColorField, Radio, Section } from '@/components/office/DialogFields';
import { OFFICE_THEME } from '@/components/office/theme';

import type { Color, Gradient } from '../../../shared/model/styles';
import { gradientCss } from '../../../shared/render/fillCss';
import { fromOfficeColor, toOfficeColor } from '../../../shared/render/officeColor';

import styles from './FormatCells.module.css';
import { gradientFor, SHADINGS, shadingOf, variantCount, type Shading } from './gradients';

const AUTO_WHITE = { label: 'No Color', value: 'none', swatch: '#ffffff' };

/**
 * Fill Effects: a gradient between two colours, shaded one of six ways,
 * picked from variants drawn in those colours.
 */
export function FillEffects({
  gradient,
  onOk,
  onCancel,
}: {
  gradient: Gradient | undefined;
  onOk: (gradient: Gradient) => void;
  onCancel: () => void;
}) {
  const [start] = useState(() => (gradient ? shadingOf(gradient) : (['horizontal', 0] as const)));
  const [one, setOne] = useState<Color>(gradient?.stops[0]?.color ?? '#FFFFFF');
  const [two, setTwo] = useState<Color>(
    gradient?.stops[gradient.stops.length - 1]?.color ?? { theme: 4 },
  );
  const [shading, setShading] = useState<Shading>(start[0]);
  const [variant, setVariant] = useState(start[1]);
  const made = gradientFor(one, two, shading, variant);

  return (
    <Dialog title="Fill Effects" width={460} onOk={() => onOk(made)} onCancel={onCancel}>
      <Section title="Colors">
        <div className={styles.row}>
          <ColorField
            label="Color 1:"
            value={toOfficeColor(one)}
            theme={OFFICE_THEME}
            none={AUTO_WHITE}
            onChange={(color) => setOne(fromOfficeColor(color) ?? '#FFFFFF')}
          />
          <ColorField
            label="Color 2:"
            value={toOfficeColor(two)}
            theme={OFFICE_THEME}
            none={AUTO_WHITE}
            onChange={(color) => setTwo(fromOfficeColor(color) ?? '#FFFFFF')}
          />
        </div>
      </Section>
      <div className={styles.columns}>
        <Section title="Shading styles">
          {SHADINGS.map(([id, label]) => (
            <Radio
              key={id}
              label={label}
              name="shading"
              checked={shading === id}
              onChange={() => {
                setShading(id);
                setVariant(0);
              }}
            />
          ))}
        </Section>
        <Section title="Variants">
          <div className={styles.variants} role="radiogroup" aria-label="Variants">
            {Array.from({ length: variantCount(shading) }, (_, index) => (
              <button
                key={index}
                type="button"
                role="radio"
                aria-label={`Variant ${index + 1}`}
                aria-checked={variant === index}
                className={styles.variant}
                style={{ background: gradientCss(gradientFor(one, two, shading, index)) }}
                onClick={() => setVariant(index)}
              />
            ))}
          </div>
        </Section>
        <Section title="Sample:">
          <div
            className={styles.fillSample}
            data-testid="gradient-sample"
            style={{ background: gradientCss(made), height: 64 }}
          />
        </Section>
      </div>
    </Dialog>
  );
}
