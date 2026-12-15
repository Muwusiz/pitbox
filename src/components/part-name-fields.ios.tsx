import { Button, Text, TextField, useNativeState, type TextFieldRef } from '@expo/ui/swift-ui';
import {
  accessibilityHint,
  accessibilityLabel,
  autocorrectionDisabled,
  buttonStyle,
  contentShape,
  disabled,
  foregroundStyle,
  frame,
  shapes,
} from '@expo/ui/swift-ui/modifiers';
import { useRef, useState } from 'react';

import { suggestBrands, type PartKind } from '@/data/brands';
import { accentHex } from '@/data/settings';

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

/** Brand and model of an ESC or servo. Matching brands show under the brand while typing. */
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
  const brandState = useNativeState(brand);
  const modelState = useNativeState(model);
  const modelField = useRef<TextFieldRef>(null);
  const [typingBrand, setTypingBrand] = useState(false);
  const suggestions = typingBrand ? suggestBrands(kind, brand, library) : [];

  const pick = (name: string) => {
    brandState.set(name);
    onBrandChange(name);
    void modelField.current?.focus();
  };

  return (
    <>
      <TextField
        text={brandState}
        autoFocus={autoFocus}
        placeholder="Brand"
        onTextChange={onBrandChange}
        onFocusChange={setTypingBrand}
        modifiers={[autocorrectionDisabled(), accessibilityLabel('Brand'), disabled(readOnly)]}
      />
      {suggestions.map((name) => (
        <Button key={name} onPress={() => pick(name)} modifiers={[buttonStyle('plain')]}>
          <Text
            modifiers={[
              foregroundStyle(accentHex()),
              frame({ maxWidth: Infinity, alignment: 'leading' }),
              contentShape(shapes.rectangle()),
              accessibilityHint('Fills in the brand'),
            ]}>
            {name}
          </Text>
        </Button>
      ))}
      <TextField
        ref={modelField}
        text={modelState}
        placeholder="Model"
        onTextChange={onModelChange}
        modifiers={[autocorrectionDisabled(), accessibilityLabel('Model'), disabled(readOnly)]}
      />
    </>
  );
}
