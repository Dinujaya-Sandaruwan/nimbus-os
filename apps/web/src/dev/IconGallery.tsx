import type { ComponentType } from 'react';

import type { IconProps } from '@/icons/AppIcon';

const modules = import.meta.glob<Record<string, ComponentType<IconProps>>>('../icons/apps/*.tsx', {
  eager: true,
});

/** Development page (#icons) showing every app icon at several sizes. */
export default function IconGallery() {
  const icons = Object.values(modules).flatMap((module) => Object.entries(module));
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        overflow: 'auto',
        padding: 32,
        background: 'linear-gradient(135deg, #3b4a8f, #9a5ab8)',
        color: '#fff',
      }}
    >
      {[128, 64, 32].map((size) => (
        <div key={size} style={{ display: 'flex', flexWrap: 'wrap', gap: 24, marginBottom: 32 }}>
          {icons.map(([name, Icon]) => (
            <figure key={name} style={{ margin: 0, textAlign: 'center', fontSize: 11 }}>
              <Icon size={size} />
              {size === 128 && <figcaption>{name.replace('Icon', '')}</figcaption>}
            </figure>
          ))}
        </div>
      ))}
    </div>
  );
}
