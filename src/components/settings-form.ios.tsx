import {
  Button,
  Form,
  HStack,
  Host,
  Image,
  LabeledContent,
  Picker,
  Section,
  Spacer,
  Stepper,
  Text,
} from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  font,
  foregroundStyle,
  frame,
  labelsHidden,
  monospacedDigit,
  multilineTextAlignment,
  pickerStyle,
  shapes,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import Constants from 'expo-constants';
import { useIsFocused, useRouter } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';

import {
  applyBackup,
  buildExport,
  formatBackupDate,
  parseBackup,
  type Backup,
  type ImportMode,
} from '@/data/backup';
import { seedBuiltinEscs } from '@/data/escs';
import { formatHistoryDate } from '@/data/history';
import { countPurgeablePhotos, purgeDeletedPhotos } from '@/data/photos';
import { setPref, type PrefKey } from '@/data/prefs';
import { listDeletedCars } from '@/data/repo';
import { restoreSavedGarage, savedGarageDate } from '@/data/shared-garage';
import {
  ACCENT_COLORS,
  GARAGE_STAT_SUMMARY_LABELS,
  accentHex,
  readSettings,
  writeSetting,
} from '@/data/settings';
import { useDb, useMutate, usePref } from '@/data/store';
import {
  exportBackup,
  pickBackup,
  readPhotoBase64,
  writePhotoBase64,
} from '@/lib/backup-files';
import { deletePhotoFile } from '@/lib/photo-files';
import { formatVersion } from '@/lib/version';
import { readRecoveryCode } from '@/sync/key-store';
import { useSync } from '@/sync/sync-provider';
import { garageFooter, statusText } from '@/sync/text';

const primary = { type: 'hierarchical', style: 'primary' } as const;
const secondary = { type: 'hierarchical', style: 'secondary' } as const;
const tertiary = { type: 'hierarchical', style: 'tertiary' } as const;
const footerStyle = [font({ textStyle: 'footnote' }), foregroundStyle(secondary)];

const SPEED_OPTIONS = [
  { value: 'mph', label: 'mph' },
  { value: 'km/h', label: 'km/h' },
] as const;
const WEIGHT_OPTIONS = [
  { value: 'lb', label: 'lb' },
  { value: 'oz', label: 'oz' },
  { value: 'g', label: 'g' },
  { value: 'kg', label: 'kg' },
] as const;
const TORQUE_OPTIONS = [
  { value: 'oz-in', label: 'oz-in' },
  { value: 'kg-cm', label: 'kg-cm' },
] as const;
const LENGTH_OPTIONS = [
  { value: 'mm', label: 'mm' },
  { value: 'in', label: 'in' },
] as const;
const COVER_PHOTO_OPTIONS = [
  { value: 'first', label: 'First photo' },
  { value: 'daily', label: 'A different one each day' },
] as const;
const PHOTO_QUALITY_OPTIONS = [
  { value: 'smaller', label: 'Smaller' },
  { value: 'standard', label: 'Standard' },
  { value: 'best', label: 'Best' },
] as const;

function CountRow({
  label,
  count,
  onPress,
}: {
  label: string;
  count: number;
  onPress: () => void;
}) {
  return (
    <Button onPress={onPress} modifiers={[buttonStyle('plain')]}>
      <HStack
        spacing={8}
        alignment="center"
        modifiers={[
          frame({ maxWidth: Infinity, alignment: 'leading' }),
          contentShape(shapes.rectangle()),
        ]}>
        <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(primary)]}>{label}</Text>
        <Spacer />
        <Text
          modifiers={[
            font({ textStyle: 'body' }),
            foregroundStyle(secondary),
            monospacedDigit(),
          ]}>
          {String(count)}
        </Text>
        <Image systemName="chevron.right" size={13} modifiers={[foregroundStyle(tertiary)]} />
      </HStack>
    </Button>
  );
}

function LinkRow({
  label,
  value,
  onPress,
}: {
  label: string;
  value?: string;
  onPress: () => void;
}) {
  return (
    <Button onPress={onPress} modifiers={[buttonStyle('plain')]}>
      <HStack
        spacing={8}
        alignment="center"
        modifiers={[
          frame({ maxWidth: Infinity, alignment: 'leading' }),
          contentShape(shapes.rectangle()),
        ]}>
        <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(primary)]}>{label}</Text>
        <Spacer />
        {value ? (
          <Text
            modifiers={[
              font({ textStyle: 'body' }),
              foregroundStyle(secondary),
              multilineTextAlignment('trailing'),
            ]}>
            {value}
          </Text>
        ) : null}
        <Image systemName="chevron.right" size={13} modifiers={[foregroundStyle(tertiary)]} />
      </HStack>
    </Button>
  );
}

function ActionRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Button onPress={onPress} modifiers={[buttonStyle('plain')]}>
      <HStack
        spacing={8}
        alignment="center"
        modifiers={[
          frame({ maxWidth: Infinity, alignment: 'leading' }),
          contentShape(shapes.rectangle()),
        ]}>
        <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(primary)]}>{label}</Text>
      </HStack>
    </Button>
  );
}

function PickerRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <Picker
      label={label}
      selection={value}
      onSelectionChange={(selection) => {
        if (typeof selection === 'string') {
          onChange(selection as T);
        }
      }}
      modifiers={[pickerStyle('menu')]}>
      {options.map((option) => (
        <Text key={option.value} modifiers={[tag(option.value)]}>
          {option.label}
        </Text>
      ))}
    </Picker>
  );
}

function importedMessage(cars: number): string {
  return cars === 1 ? 'Imported 1 car' : `Imported ${cars} cars`;
}

export function SettingsForm() {
  const router = useRouter();
  const mutate = useMutate();
  const db = useDb();
  const { garage, status, leave, lostKey } = useSync();
  // Read the recovery code again after its screen closes.
  useIsFocused();
  const isOwner = garage?.role === 'owner';
  // Without the key, the owner can only leave.
  const endsSharing = isOwner && !lostKey;
  const savedAt = savedGarageDate(db);
  const settings = readSettings(db);
  const deletedCount = listDeletedCars(db).length;
  const lastExportAt = usePref('last_export_at');
  const version = Constants.expoConfig?.version ?? '0.1.0';
  const build = Constants.expoConfig?.ios?.buildNumber ?? '';
  const footerText = lastExportAt
    ? `Last exported ${formatBackupDate(lastExportAt)}`
    : 'Not exported yet. Deleting the app deletes its data, so export now and then.';
  const garageStatsSummary =
    settings.garageStats
      .map((stat) => GARAGE_STAT_SUMMARY_LABELS[stat])
      .filter((label) => label !== undefined)
      .join(', ') || 'None';
  const stepperValue = Math.min(435, Math.max(300, Math.round(settings.voltsPerCell * 100)));

  const saveSetting = (key: PrefKey, value: string | number | string[] | null) => {
    mutate((current) => writeSetting(current, key, value));
  };

  const freeUpSpace = () => {
    const count = countPurgeablePhotos(db, 30);

    if (count === 0) {
      Alert.alert('Nothing to remove');
      return;
    }

    Alert.alert(
      count === 1 ? 'Remove 1 deleted photo?' : `Remove ${count} deleted photos?`,
      "This can't be undone.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            const removed = mutate((current) => purgeDeletedPhotos(current, 30, deletePhotoFile));

            Alert.alert(removed === 1 ? 'Removed 1 photo' : `Removed ${removed} photos`);
          },
        },
      ]
    );
  };

  const applyImport = (backup: Backup, mode: ImportMode) => {
    const summary = mutate((current) => {
      const result = applyBackup(current, backup, mode, writePhotoBase64);

      seedBuiltinEscs(current);

      return result;
    });

    Alert.alert(importedMessage(summary.cars));
  };

  const confirmReplace = (backup: Backup) => {
    Alert.alert(
      'Replace everything on this phone?',
      `Cars, photos${backup.settings ? ', settings' : ''} and history on this phone are deleted and replaced by the backup.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace',
          style: 'destructive',
          onPress: () => applyImport(backup, 'replace'),
        },
      ]
    );
  };

  const importData = async () => {
    let text: string | null;

    try {
      text = await pickBackup();
    } catch {
      Alert.alert('Could not import backup', 'Try again.');
      return;
    }

    if (text === null) {
      return;
    }

    let backup: Backup;

    try {
      backup = parseBackup(text);
    } catch (error) {
      Alert.alert(
        'Could not import backup',
        error instanceof Error ? error.message : "This isn't a Pitbox backup."
      );
      return;
    }

    const date = formatBackupDate(backup.exportedAt);
    const count = backup.tables.cars.length;

    Alert.alert('Import backup?', `From ${date}: ${count} cars.`, [
      { text: 'Merge', onPress: () => applyImport(backup, 'merge') },
      { text: 'Replace…', onPress: () => confirmReplace(backup) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const exportData = async () => {
    try {
      const backup = mutate((current) => buildExport(current, readPhotoBase64));

      await exportBackup(JSON.stringify(backup));
      mutate((current) => {
        setPref(current, 'last_export_at', new Date().toISOString());
      });
    } catch {
      Alert.alert('Could not export data', 'Try again.');
    }
  };

  const leaveNow = () => {
    leave().catch((error: Error) => Alert.alert('Could not leave', error.message));
  };

  const askAgainToStop = () => {
    Alert.alert('Are you sure?', 'Sharing stops for everyone in the garage.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Stop sharing', style: 'destructive', onPress: leaveNow },
    ]);
  };

  const askLeave = () => {
    Alert.alert(
      endsSharing ? 'Stop sharing this garage?' : 'Leave this garage?',
      endsSharing
        ? 'Everyone keeps the cars on their phone, but changes stop syncing. The copy on the server is deleted.'
        : 'Its cars stay on this phone as your own garage and stop syncing.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: endsSharing ? 'Stop sharing' : 'Leave',
          style: 'destructive',
          onPress: endsSharing ? askAgainToStop : leaveNow,
        },
      ]
    );
  };

  const askRestoreGarage = () => {
    Alert.alert(
      'Restore your earlier garage?',
      `It was saved on ${formatHistoryDate(savedAt ?? '')}, before you joined a shared garage. The cars here now are saved in its place.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restore', onPress: () => mutate((current) => restoreSavedGarage(current)) },
      ]
    );
  };

  return (
    <Host style={styles.host} useViewportSizeMeasurement seedColor={accentHex()}>
      <Form>
        <Section title="Appearance">
          <PickerRow
            label="Accent color"
            value={settings.accentColor}
            options={ACCENT_COLORS.map((color) => ({ value: color.name, label: color.label }))}
            onChange={(value) => saveSetting('accent_color', value)}
          />
          <LinkRow
            label="Stats on each car"
            value={garageStatsSummary}
            onPress={() => router.push('/garage-stats')}
          />
          <LinkRow label="Car screen layout" onPress={() => router.push('/car-layout')} />
        </Section>
        <Section title="Units">
          <PickerRow
            label="Speed"
            value={settings.units.speed}
            options={SPEED_OPTIONS}
            onChange={(value) => saveSetting('unit_speed', value)}
          />
          <PickerRow
            label="Weight"
            value={settings.units.weight}
            options={WEIGHT_OPTIONS}
            onChange={(value) => saveSetting('unit_weight', value)}
          />
          <PickerRow
            label="Torque"
            value={settings.units.torque}
            options={TORQUE_OPTIONS}
            onChange={(value) => saveSetting('unit_torque', value)}
          />
          <PickerRow
            label="Length"
            value={settings.units.length}
            options={LENGTH_OPTIONS}
            onChange={(value) => saveSetting('unit_length', value)}
          />
        </Section>
        <Section
          title="Battery"
          footer={
            <Text modifiers={footerStyle}>
              Used for pack voltage, motor RPM and calculated top speed. 3.7 V is nominal; 4.2 V is a full
              charge.
            </Text>
          }>
          <HStack spacing={8} alignment="center">
            <Button onPress={() => router.push('/volts')} modifiers={[buttonStyle('plain')]}>
              <HStack spacing={8} modifiers={[contentShape(shapes.rectangle())]}>
                <Text modifiers={[font({ textStyle: 'body' }), foregroundStyle(primary)]}>
                  Volts per cell
                </Text>
                <Spacer />
                <Text
                  modifiers={[
                    font({ textStyle: 'body' }),
                    foregroundStyle(secondary),
                    monospacedDigit(),
                  ]}>
                  {`${String(settings.voltsPerCell)} V`}
                </Text>
              </HStack>
            </Button>
            <Stepper
              label=""
              value={stepperValue}
              min={300}
              max={435}
              step={5}
              onValueChange={(next) => saveSetting('volts_per_cell', Math.round(next) / 100)}
              modifiers={[labelsHidden(), accessibilityLabel('Volts per cell')]}
            />
          </HStack>
        </Section>
        <Section
          title="Photos"
          footer={
            <Text modifiers={footerStyle}>
              Applies to new photos. Originals stay in your Photos library.
            </Text>
          }>
          <PickerRow
            label="Cover photo"
            value={settings.coverPhoto}
            options={COVER_PHOTO_OPTIONS}
            onChange={(value) => saveSetting('cover_photo', value)}
          />
          <PickerRow
            label="Photo quality"
            value={settings.photoQuality}
            options={PHOTO_QUALITY_OPTIONS}
            onChange={(value) => saveSetting('photo_quality', value)}
          />
          {garage && !isOwner ? null : (
            <ActionRow label="Free up space" onPress={freeUpSpace} />
          )}
        </Section>
        <Section title="Data" footer={<Text modifiers={footerStyle}>{footerText}</Text>}>
          <ActionRow
            label="Export data"
            onPress={() => {
              void exportData();
            }}
          />
          {garage ? null : (
            <ActionRow
              label="Import data"
              onPress={() => {
                void importData();
              }}
            />
          )}
          <CountRow
            label="Recently Deleted"
            count={deletedCount}
            onPress={() => router.push('/deleted')}
          />
        </Section>
        {garage ? (
          <Section
            title="Shared garage"
            footer={<Text modifiers={footerStyle}>{garageFooter(status, isOwner)}</Text>}>
            <LabeledContent label="Status">
              <Text>{statusText(status)}</Text>
            </LabeledContent>
            <CountRow
              label="People"
              count={status.people.length}
              onPress={() => router.push('/people')}
            />
            {lostKey ? null : (
              <LinkRow label="Invite someone" onPress={() => router.push('/invite')} />
            )}
            {endsSharing ? (
              <LinkRow
                label="Recovery code"
                value={readRecoveryCode(garage.garage_id) ? undefined : 'Not on this phone'}
                onPress={() => router.push('/recovery-code')}
              />
            ) : (
              <LinkRow label="Use a recovery code" onPress={() => router.push('/recover')} />
            )}
            <ActionRow label={endsSharing ? 'Stop sharing' : 'Leave garage'} onPress={askLeave} />
          </Section>
        ) : (
          <Section
            title="Shared garage"
            footer={
              <Text modifiers={footerStyle}>
                Keep one garage together. Changes show up on everyone&apos;s phone.
              </Text>
            }>
            <LinkRow label="Share this garage" onPress={() => router.push('/share')} />
            <LinkRow label="Join a garage" onPress={() => router.push('/join')} />
            <LinkRow label="Recover my garage" onPress={() => router.push('/recover')} />
            {savedAt ? (
              <ActionRow label="Restore earlier garage" onPress={askRestoreGarage} />
            ) : null}
          </Section>
        )}
        <Section title="About">
          <LabeledContent label="Version">
            <Text>{formatVersion(version, build)}</Text>
          </LabeledContent>
        </Section>
      </Form>
    </Host>
  );
}

const styles = StyleSheet.create({
  host: {
    flex: 1,
  },
});
