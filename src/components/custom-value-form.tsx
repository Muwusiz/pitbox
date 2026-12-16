import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { COMMON_UNITS, type CustomField } from '@/data/custom-fields';
import { sectionTitle, type LayoutSectionKey } from '@/data/layout';
import { systemColors } from '@/lib/system-colors';
import { useCustomValueForm } from '@/lib/use-custom-value-form';

/** The name and unit of a custom value in the web preview. */
export function CustomValueForm({
  field,
  section,
}: {
  field?: CustomField;
  section?: LayoutSectionKey;
}) {
  const router = useRouter();
  const form = useCustomValueForm(field, section);

  return (
    <View style={styles.screen}>
      <View style={styles.line}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}>
          <Text style={styles.text}>Cancel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !form.canSave }}
          disabled={!form.canSave}
          onPress={form.save}>
          <Text style={[styles.text, !form.canSave && styles.disabled]}>
            {field ? 'Save' : 'Add'}
          </Text>
        </Pressable>
      </View>
      <TextInput
        accessibilityLabel="Value name"
        placeholder="Name"
        placeholderTextColor={systemColors.secondaryLabel}
        value={form.name}
        onChangeText={form.setName}
        style={styles.input}
      />
      <TextInput
        accessibilityLabel="Unit"
        placeholder="Unit, if it has one"
        placeholderTextColor={systemColors.secondaryLabel}
        value={form.unit}
        onChangeText={form.setUnit}
        style={styles.input}
      />
      <View style={styles.units}>
        {COMMON_UNITS.map((option) => (
          <Pressable key={option} accessibilityRole="button" onPress={() => form.setUnit(option)}>
            <Text style={styles.text}>{option}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.units}>
        {form.sections.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityState={{ selected: form.section === item.key }}
            onPress={() => form.setSection(item.key)}>
            <Text style={[styles.text, form.section !== item.key && styles.disabled]}>
              {sectionTitle(item)}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.note}>{form.problem ?? form.note}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    padding: 16,
    gap: 16,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  units: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  text: {
    fontSize: 17,
    color: systemColors.label,
  },
  note: {
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  disabled: {
    opacity: 0.4,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 10,
    fontSize: 17,
    color: systemColors.label,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
});
