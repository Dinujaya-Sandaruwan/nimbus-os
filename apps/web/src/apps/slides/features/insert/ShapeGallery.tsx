/** The drop-down of shapes: choosing one lets the next drag on the slide draw it. */
import { Fragment } from 'react';

import { geometryPaths } from '../../shared/render/geometry';
import { useSlidesApi } from '../../shared/store/store';
import { Gallery, GallerySection, GalleryTile } from '../../shared/ui/Gallery';

import { SHAPE_SECTIONS, type ShapeChoice } from './shapes';

const SIZE = 20;

function ShapeIcon({ choice }: { choice: ShapeChoice }) {
  const paths = geometryPaths({ prst: choice.prst }, SIZE, SIZE);
  const line = choice.prst === 'line' || choice.prst.includes('Connector');
  return (
    <svg width={SIZE + 4} height={SIZE + 4} viewBox={`-2 -2 ${SIZE + 4} ${SIZE + 4}`} aria-hidden>
      {paths.map((path, index) => (
        <path
          key={index}
          d={path.d}
          fill={line || path.noFill ? 'none' : 'currentColor'}
          fillOpacity={0.18}
          stroke="currentColor"
          strokeWidth={1.2}
        />
      ))}
      {choice.tail && <circle cx={SIZE} cy={SIZE} r={2} fill="currentColor" />}
      {choice.head && <circle cx={0} cy={0} r={2} fill="currentColor" />}
    </svg>
  );
}

export function ShapeGallery({ onDone }: { onDone: () => void }) {
  const store = useSlidesApi();
  return (
    <div style={{ width: 300 }}>
      <Gallery columns={8} label="Shapes">
        {SHAPE_SECTIONS.map((section) => (
          <Fragment key={section.title}>
            <GallerySection title={section.title}>
              {section.shapes.map((choice) => (
                <GalleryTile
                  key={choice.name}
                  label={choice.name}
                  onClick={() => {
                    store.getState().set({
                      drawing: {
                        prst: choice.prst,
                        name: choice.name,
                        ...(choice.head ? { head: true } : {}),
                        ...(choice.tail ? { tail: true } : {}),
                      },
                    });
                    onDone();
                  }}
                >
                  <ShapeIcon choice={choice} />
                </GalleryTile>
              ))}
            </GallerySection>
          </Fragment>
        ))}
      </Gallery>
    </div>
  );
}
