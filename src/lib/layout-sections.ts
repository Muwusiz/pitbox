/** What the car screen editor says before a section is removed. */
import { sectionTakingOver, sectionTitle, type LayoutSection } from '@/data/layout';

/** Null when nothing is in it, so there's nothing to ask. */
export function removeSectionMessage(
  layout: readonly LayoutSection[],
  section: LayoutSection
): string | null {
  const heir = sectionTakingOver(layout, section.key);

  return section.items.length === 0 || !heir ? null : `Its values move to ${sectionTitle(heir)}.`;
}
