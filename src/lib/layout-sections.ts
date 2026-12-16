/** What the car screen editor says before a section is removed. */
import { sectionTitle } from '@/data/display';
import { sectionTakingOver, type LayoutSection } from '@/data/layout';

/** Null when nothing is in it, so there's nothing to ask. */
export function removeSectionMessage(
  layout: readonly LayoutSection[],
  section: LayoutSection
): string | null {
  if (section.key === 'maintenance') {
    return "Your to-dos are kept, but the car screen doesn't show them until you add Maintenance back.";
  }

  const heir = sectionTakingOver(layout, section.key);

  return section.items.length === 0 || !heir ? null : `Its values move to ${sectionTitle(heir)}.`;
}
