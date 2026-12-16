import { useRouter } from 'expo-router';
import { useState } from 'react';

import {
  addCustomField,
  customFieldProblem,
  editCustomField,
  type CustomField,
} from '@/data/custom-fields';
import { holdsValues, sectionTitle, type LayoutSectionKey } from '@/data/layout';
import { activeSettings } from '@/data/settings';
import { useDb, useMutate } from '@/data/store';

/** What the phone's and the web preview's form share: checking and saving. */
export function useCustomValueForm(field?: CustomField, sectionKey?: LayoutSectionKey) {
  const router = useRouter();
  const db = useDb();
  const mutate = useMutate();
  const [name, setName] = useState(field?.name ?? '');
  const [unit, setUnit] = useState(field?.unit ?? '');
  const sections = activeSettings.carLayout.filter(holdsValues);
  const [section, setSection] = useState(
    (sections.find((item) => item.key === sectionKey) ?? sections[0]).key
  );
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

      const chosen = sections.find((item) => item.key === section);

      if (chosen) {
        addCustomField(
          current,
          input,
          activeSettings.carLayout,
          chosen.key,
          sectionTitle(chosen)
        );
      }
    });
    router.back();
  };

  return {
    name,
    setName,
    unit,
    setUnit,
    /** The sections a new value can go in. */
    sections: field ? [] : sections,
    section,
    setSection,
    problem,
    note,
    canSave,
    save,
  };
}
