import {
  Button,
  Form,
  HStack,
  Host,
  Image,
  Menu,
  Picker,
  Section,
  Text,
  TextField,
  useNativeState,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  autocorrectionDisabled,
  contentShape,
  font,
  foregroundStyle,
  frame,
  pickerStyle,
  shapes,
  tag,
  textInputAutocapitalization,
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { COMMON_UNITS, type CustomField } from '@/data/custom-fields';
import { sectionTitle, type LayoutSectionKey } from '@/data/layout';
import { accentHex } from '@/data/settings';
import { useCustomValueForm } from '@/lib/use-custom-value-form';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

/** The name and unit of a value people add. It's on every car once saved. */
export function CustomValueForm({
  field,
  section,
}: {
  field?: CustomField;
  section?: LayoutSectionKey;
}) {
  const router = useRouter();
  const form = useCustomValueForm(field, section);
  const name = useNativeState(form.name);
  const unit = useNativeState(form.unit);

  const pickUnit = (next: string) => {
    unit.set(next);
    form.setUnit(next);
  };

  return (
    <>
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button disabled={!form.canSave} onPress={form.save}>
          {field ? 'Save' : 'Add'}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      <Host style={styles.host} useViewportSizeMeasurement>
        <Form>
          <Section
            footer={
              <Text
                modifiers={[
                  font({ textStyle: 'footnote' }),
                  foregroundStyle(form.problem ? '#FF453A' : secondary),
                ]}>
                {form.problem ?? form.note}
              </Text>
            }>
            <TextField
              text={name}
              autoFocus
              placeholder="Name"
              onTextChange={form.setName}
              modifiers={[accessibilityLabel('Name')]}
            />
            <HStack spacing={8} alignment="center">
              <TextField
                text={unit}
                placeholder="Unit, if it has one"
                onTextChange={form.setUnit}
                modifiers={[
                  accessibilityLabel('Unit'),
                  autocorrectionDisabled(),
                  textInputAutocapitalization('never'),
                  frame({ maxWidth: Infinity, alignment: 'leading' }),
                ]}
              />
              <Menu
                label={
                  <Image
                    systemName="chevron.up.chevron.down"
                    size={13}
                    modifiers={[
                      foregroundStyle(accentHex()),
                      frame({ width: 44, height: 28, alignment: 'trailing' }),
                      contentShape(shapes.rectangle()),
                    ]}
                  />
                }
                modifiers={[accessibilityLabel('Common units')]}>
                {COMMON_UNITS.map((option) => (
                  <Button key={option} label={option} onPress={() => pickUnit(option)} />
                ))}
              </Menu>
            </HStack>
            {form.sections.length > 0 ? (
              <Picker
                label="Section"
                selection={form.section}
                onSelectionChange={(key) => form.setSection(key as LayoutSectionKey)}
                modifiers={[pickerStyle('menu')]}>
                {form.sections.map((item) => (
                  <Text key={item.key} modifiers={[tag(item.key)]}>
                    {sectionTitle(item)}
                  </Text>
                ))}
              </Picker>
            ) : null}
          </Section>
        </Form>
      </Host>
    </>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});
