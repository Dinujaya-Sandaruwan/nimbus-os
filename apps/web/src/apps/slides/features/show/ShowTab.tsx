/** The Slide Show tab. */
import { EyeOff, MonitorPlay, MonitorSpeaker, Play } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { toggleHidden } from '../../shared/store/ops';
import { useSlides, useSlidesApi } from '../../shared/store/store';

export function ShowTab() {
  const store = useSlidesApi();
  const hidden = useSlides(
    (state) => state.deck.slides.find((slide) => slide.id === state.currentId)?.hidden === true,
  );
  const currentIndex = () => {
    const state = store.getState();
    return Math.max(
      0,
      state.deck.slides.findIndex((slide) => slide.id === state.currentId),
    );
  };
  const start = (from: number, presenter: boolean) =>
    store.getState().set({ show: { from, presenter } });
  return (
    <>
      <RibbonGroup label="Start Slide Show">
        <RibbonButton
          label="From Beginning"
          size="large"
          icon={<Play size={24} />}
          keys="F5"
          onClick={() => start(0, false)}
        />
        <RibbonButton
          label="From Current Slide"
          size="large"
          icon={<MonitorPlay size={24} />}
          keys="Shift-F5"
          onClick={() => start(currentIndex(), false)}
        />
        <RibbonButton
          label="Presenter View"
          size="large"
          icon={<MonitorSpeaker size={24} />}
          tip="Run the show with your notes, the next slide and a timer in front of you."
          onClick={() => start(currentIndex(), true)}
        />
      </RibbonGroup>
      <RibbonGroup label="Set Up">
        <RibbonButton
          label="Hide Slide"
          size="large"
          icon={<EyeOff size={24} />}
          pressed={hidden}
          tip="Leave this slide out of the show."
          onClick={() => toggleHidden(store)}
        />
      </RibbonGroup>
    </>
  );
}
