import { useRouter } from 'expo-router';
import { useState } from 'react';

import {
  addCustomField,
  customFieldProblem,
  editCustomField,
  type CustomField,
} from '@/data/custom-fields';
import { sectionTitle, type LayoutSectionKey } from '@/data/layout';
import { activeSettings } from '@/data/settings';
import { useDb, useMutate } from '@/data/store';

/** What the phone's and the web preview's form share: checking and saving. */
export function useCustomValueForm(field?: CustomField, sectionKey?: LayoutSectionKey) {
  const router = useRouter();
  const db = useDb();
  const mutate = useMutate();
  const [name, setName] = useState(field?.name ?? '');
  const [unit, setUnit] = useState(field?.unit ?? '');
  const input = { name, unit };
  const problem = customFieldProblem(db, input, field?.id);
  const note = field
    ? "Changes it on every car. Changing the unit doesn't convert values you already entered."
    : 'Adds it to every car, ready to fill in.';
  const canSave = name.trim() !== '' && problem === null;

  const save = () => {
    if (!canSave) {
      return;
    }

    mutate((current) => {
      if (field) {
        editCustomField(current, field.id, input);
        return;
      }

      const layout = activeSettings.carLayout;
      const sections = layout.filter((item) => item.key !== 'maintenance');
      const section = sections.find((item) => item.key === sectionKey) ?? sections.at(-1);

      if (section) {
        addCustomField(current, input, layout, section.key, sectionTitle(section));
      }
    });
    router.back();
  };

  return { name, setName, unit, setUnit, problem, note, canSave, save };
}
