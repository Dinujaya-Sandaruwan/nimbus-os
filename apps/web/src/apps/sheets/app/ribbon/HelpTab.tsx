import { CircleHelp, GraduationCap, LifeBuoy, MessageCircle, Sparkles } from 'lucide-react';

import { RibbonGroup } from '@/components/office/RibbonGroup';

import { Stub } from './Stub';

/** Help, as Excel lays it out. */
export function HelpTab() {
  return (
    <RibbonGroup label="Help & Support">
      <Stub label="Help" icon={<CircleHelp size={22} />} size="large" />
      <Stub label="Contact Support" icon={<LifeBuoy size={22} />} size="large" />
      <Stub label="Feedback" icon={<MessageCircle size={22} />} size="large" />
      <Stub label="Show Training" icon={<GraduationCap size={22} />} size="large" />
      <Stub label="What's New" icon={<Sparkles size={22} />} size="large" />
    </RibbonGroup>
  );
}
