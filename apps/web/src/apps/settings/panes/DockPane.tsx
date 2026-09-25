import { PanelBottom, PanelLeft, PanelRight } from 'lucide-react';

import { Slider } from '@/components/controls/Slider';
import { useSettingsStore, type DockPosition } from '@/stores/settings';

import { Group, Row, Segmented, Switch } from '../controls';

export function DockPane() {
  const settings = useSettingsStore();
  return (
    <>
      <Group title="Dock">
        <Row label="Size">
          <Slider
            label="Dock size"
            min={32}
            max={80}
            step={1}
            value={settings.dockSize}
            onChange={(dockSize) =>
              settings.update({
                dockSize,
                dockMagnifiedSize: Math.max(settings.dockMagnifiedSize, dockSize),
              })
            }
          />
        </Row>
        <Row label="Magnification" description="Icons grow under the pointer.">
          <Switch
            label="Magnification"
            checked={settings.dockMagnification}
            onChange={(dockMagnification) => settings.update({ dockMagnification })}
          />
        </Row>
        <Row label="Magnified size">
          <Slider
            label="Magnified size"
            min={settings.dockSize}
            max={128}
            step={1}
            disabled={!settings.dockMagnification}
            value={settings.dockMagnifiedSize}
            onChange={(dockMagnifiedSize) => settings.update({ dockMagnifiedSize })}
          />
        </Row>
        <Row label="Position on screen">
          <Segmented<DockPosition>
            label="Dock position"
            value={settings.dockPosition}
            onChange={(dockPosition) => settings.update({ dockPosition })}
            options={[
              { value: 'left', label: 'Left', icon: <PanelLeft size={13} /> },
              { value: 'bottom', label: 'Bottom', icon: <PanelBottom size={13} /> },
              { value: 'right', label: 'Right', icon: <PanelRight size={13} /> },
            ]}
          />
        </Row>
        <Row label="Automatically hide and show the Dock">
          <Switch
            label="Automatically hide the Dock"
            checked={settings.dockAutohide}
            onChange={(dockAutohide) => settings.update({ dockAutohide })}
          />
        </Row>
      </Group>
      <Group title="Menu Bar Clock">
        <Row label="Use a 24-hour clock">
          <Switch
            label="Use a 24-hour clock"
            checked={settings.use24HourClock}
            onChange={(use24HourClock) => settings.update({ use24HourClock })}
          />
        </Row>
        <Row label="Show seconds">
          <Switch
            label="Show seconds"
            checked={settings.showSeconds}
            onChange={(showSeconds) => settings.update({ showSeconds })}
          />
        </Row>
      </Group>
    </>
  );
}
