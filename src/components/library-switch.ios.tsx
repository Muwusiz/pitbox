import { Picker, Section, Text } from '@expo/ui/swift-ui';
import { listRowBackground, listRowInsets, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';

export type LibraryKind = 'escs' | 'servos';

export interface LibraryProps {
  /** What's typed in the search field. */
  query: string;
  onSwitch: (kind: LibraryKind) => void;
}

/** The switch at the top of the Library tab, as the first row of either list. */
export function LibrarySwitch({
  kind,
  onSwitch,
}: {
  kind: LibraryKind;
  onSwitch: (kind: LibraryKind) => void;
}) {
  return (
    <Section>
      <Picker
        label="Show"
        selection={kind}
        onSelectionChange={(value) => onSwitch(value as LibraryKind)}
        modifiers={[
          pickerStyle('segmented'),
          listRowBackground('clear'),
          listRowInsets({ top: 0, leading: 0, bottom: 0, trailing: 0 }),
        ]}>
        <Text modifiers={[tag('escs')]}>ESCs</Text>
        <Text modifiers={[tag('servos')]}>Servos</Text>
      </Picker>
    </Section>
  );
}
