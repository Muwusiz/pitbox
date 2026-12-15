import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { suggestBrands, type PartKind } from '@/data/brands';
import { accentHex } from '@/data/settings';
import { systemColors } from '@/lib/system-colors';

export interface PartNameFieldsProps {
  kind: PartKind;
  brand: string;
  model: string;
  onBrandChange: (brand: string) => void;
  onModelChange: (model: string) => void;
  /** Brands already in the library. */
  library: readonly (string | null)[];
  autoFocus?: boolean;
  readOnly?: boolean;
}

/** Brand and model in the web preview. iOS gets native form rows instead. */
export function PartNameFields({
  kind,
  brand,
  model,
  onBrandChange,
  onModelChange,
  library,
  autoFocus = false,
  readOnly = false,
}: PartNameFieldsProps) {
  const modelField = useRef<ComponentRef<typeof TextInput>>(null);
  const suggestions = readOnly ? [] : suggestBrands(kind, brand, library);

  return (
    <View style={styles.group}>
      <TextInput
        accessibilityLabel="Brand"
        autoFocus={autoFocus}
        autoCorrect={false}
        editable={!readOnly}
        placeholder="Brand"
        placeholderTextColor={systemColors.secondaryLabel}
        value={brand}
        onChangeText={onBrandChange}
        style={[styles.input, readOnly && styles.readOnly]}
      />
      {suggestions.map((name) => (
        <Pressable
          key={name}
          accessibilityRole="button"
          onPress={() => {
            onBrandChange(name);
            modelField.current?.focus();
          }}
          style={styles.suggestion}>
          <Text style={[styles.suggestionLabel, { color: accentHex() }]}>{name}</Text>
        </Pressable>
      ))}
      <View style={styles.separator} />
      <TextInput
        ref={modelField}
        accessibilityLabel="Model"
        autoCorrect={false}
        editable={!readOnly}
        placeholder="Model"
        placeholderTextColor={systemColors.secondaryLabel}
        value={model}
        onChangeText={onModelChange}
        style={[styles.input, readOnly && styles.readOnly]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  input: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    fontSize: 17,
    color: systemColors.label,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  readOnly: {
    opacity: 0.6,
  },
  suggestion: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  suggestionLabel: {
    fontSize: 17,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 12,
    backgroundColor: systemColors.separator,
  },
});
