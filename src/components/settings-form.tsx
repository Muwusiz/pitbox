import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  applyBackup,
  buildBackup,
  formatBackupDate,
  parseBackup,
  type Backup,
  type ImportMode,
} from '@/data/backup';
import { seedBuiltinEscs } from '@/data/escs';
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
import { useDb, useEscs, useMutate, usePref, useServos } from '@/data/store';
import {
  exportBackup,
  pickBackup,
  readPhotoBase64,
  writePhotoBase64,
} from '@/lib/backup-files';
import { deletePhotoFile } from '@/lib/photo-files';
import { systemColors } from '@/lib/system-colors';
import { formatVersion } from '@/lib/version';
import { useSync } from '@/sync/sync-provider';
import { garageFooter, statusText } from '@/sync/text';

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

function ChoiceRow<T extends string>({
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
  const accent = accentHex();

  return (
    <View style={styles.choiceRow}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.options}>
        {options.map((option) => {
          const selected = option.value === value;

          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              style={({ pressed }) => [
                styles.option,
                selected && { backgroundColor: accent },
                pressed && styles.pressed,
              ]}>
              <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function importedMessage(cars: number): string {
  return cars === 1 ? 'Imported 1 car' : `Imported ${cars} cars`;
}

export function SettingsForm() {
  const router = useRouter();
  const mutate = useMutate();
  const db = useDb();
  const servos = useServos();
  const escs = useEscs();
  const { garage, status, leave } = useSync();
  const isOwner = garage?.role === 'owner';
  const savedAt = savedGarageDate(db);
  const garageRows: { label: string; onPress: () => void }[] = garage
    ? [
        { label: `People (${status.people.length})`, onPress: () => router.push('/people') },
        ...(isOwner ? [{ label: 'Invite someone', onPress: () => router.push('/invite') }] : []),
        {
          label: isOwner ? 'Stop sharing' : 'Leave garage',
          onPress: () => {
            if (window.confirm(isOwner ? 'Stop sharing this garage?' : 'Leave this garage?')) {
              leave().catch((error: Error) => window.alert(error.message));
            }
          },
        },
      ]
    : [
        { label: 'Share this garage', onPress: () => router.push('/share') },
        { label: 'Join a garage', onPress: () => router.push('/join') },
        ...(savedAt
          ? [
              {
                label: 'Restore earlier garage',
                onPress: () => {
                  if (window.confirm('Restore your earlier garage?')) {
                    mutate((current) => restoreSavedGarage(current));
                  }
                },
              },
            ]
          : []),
      ];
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
  const clampVolts = Math.min(4.35, Math.max(3, settings.voltsPerCell));

  const saveSetting = (key: PrefKey, value: string | number | string[] | null) => {
    mutate((current) => writeSetting(current, key, value));
  };

  const stepVolts = (delta: number) => {
    const next = Math.min(4.35, Math.max(3, Math.round((clampVolts + delta) * 100) / 100));

    if (next === settings.voltsPerCell) {
      return;
    }

    saveSetting('volts_per_cell', next);
  };

  const freeUpSpace = () => {
    const count = countPurgeablePhotos(db, 30);

    if (count === 0) {
      window.alert('Nothing to remove');
      return;
    }

    const message =
      count === 1
        ? "Remove 1 deleted photo? This can't be undone."
        : `Remove ${count} deleted photos? This can't be undone.`;

    if (!window.confirm(message)) {
      return;
    }

    const removed = mutate((current) => purgeDeletedPhotos(current, 30, deletePhotoFile));

    window.alert(removed === 1 ? 'Removed 1 photo' : `Removed ${removed} photos`);
  };

  const applyImport = (backup: Backup, mode: ImportMode) => {
    const summary = mutate((current) => {
      const result = applyBackup(current, backup, mode, writePhotoBase64);

      seedBuiltinEscs(current);

      return result;
    });

    window.alert(importedMessage(summary.cars));
  };

  const importData = async () => {
    let text: string | null;

    try {
      text = await pickBackup();
    } catch {
      window.alert('Could not import backup. Try again.');
      return;
    }

    if (text === null) {
      return;
    }

    let backup: Backup;

    try {
      backup = parseBackup(text);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "This isn't a Pitbox backup.");
      return;
    }

    const date = formatBackupDate(backup.exportedAt);
    const count = backup.tables.cars.length;
    const merge = window.confirm(
      `Import backup?\n\nFrom ${date}: ${count} cars.\n\nPress OK to merge with this phone, or Cancel to choose replace.`
    );

    if (merge) {
      applyImport(backup, 'merge');
      return;
    }

    const replace = window.confirm(
      'Replace everything on this phone? Cars, photos and history on this phone are deleted and replaced by the backup.\n\nPress OK to replace, or Cancel to stop.'
    );

    if (replace) {
      applyImport(backup, 'replace');
    }
  };

  const exportData = async () => {
    try {
      const backup = mutate((current) => buildBackup(current, readPhotoBase64));

      await exportBackup(JSON.stringify(backup));
      mutate((current) => {
        setPref(current, 'last_export_at', new Date().toISOString());
      });
    } catch {
      window.alert('Could not export data. Try again.');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Shared garage</Text>
        <View style={styles.group}>
          {garage ? (
            <View style={styles.row}>
              <Text style={styles.label}>Status</Text>
              <Text style={styles.value}>{statusText(status)}</Text>
            </View>
          ) : null}
          {garageRows.map((row) => (
            <Pressable
              key={row.label}
              accessibilityRole="button"
              onPress={row.onPress}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              <Text style={styles.label}>{row.label}</Text>
            </Pressable>
          ))}
        </View>
        {garage ? <Text style={styles.footer}>{garageFooter(status)}</Text> : null}
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Units</Text>
        <View style={styles.group}>
          <ChoiceRow
            label="Speed"
            value={settings.units.speed}
            options={SPEED_OPTIONS}
            onChange={(value) => saveSetting('unit_speed', value)}
          />
          <View style={styles.separator} />
          <ChoiceRow
            label="Weight"
            value={settings.units.weight}
            options={WEIGHT_OPTIONS}
            onChange={(value) => saveSetting('unit_weight', value)}
          />
          <View style={styles.separator} />
          <ChoiceRow
            label="Torque"
            value={settings.units.torque}
            options={TORQUE_OPTIONS}
            onChange={(value) => saveSetting('unit_torque', value)}
          />
          <View style={styles.separator} />
          <ChoiceRow
            label="Length"
            value={settings.units.length}
            options={LENGTH_OPTIONS}
            onChange={(value) => saveSetting('unit_length', value)}
          />
        </View>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Battery</Text>
        <View style={styles.group}>
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/volts')}
              hitSlop={8}>
              <Text style={styles.label}>Volts per cell</Text>
            </Pressable>
            <View style={styles.trailing}>
              <Text style={styles.value}>{`${String(settings.voltsPerCell)} V`}</Text>
              <View style={styles.stepper}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Decrease volts per cell"
                  accessibilityState={{ disabled: clampVolts <= 3 }}
                  disabled={clampVolts <= 3}
                  onPress={() => stepVolts(-0.05)}
                  style={({ pressed }) => [
                    styles.stepButton,
                    clampVolts <= 3 && styles.disabled,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.stepLabel}>−</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Increase volts per cell"
                  accessibilityState={{ disabled: clampVolts >= 4.35 }}
                  disabled={clampVolts >= 4.35}
                  onPress={() => stepVolts(0.05)}
                  style={({ pressed }) => [
                    styles.stepButton,
                    clampVolts >= 4.35 && styles.disabled,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={styles.stepLabel}>+</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </View>
        <Text style={styles.footer}>
          Used for pack voltage and calculated top speed. 3.7 V is nominal; 4.2 V is a full charge.
        </Text>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Garage</Text>
        <View style={styles.group}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/garage-stats')}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.label}>Stats on each car</Text>
            <View style={styles.trailing}>
              <Text style={styles.value}>{garageStatsSummary}</Text>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>
        </View>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Car screen</Text>
        <View style={styles.group}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/section-order')}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.label}>Section order</Text>
            <View style={styles.trailing}>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>
        </View>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Appearance</Text>
        <View style={styles.group}>
          <ChoiceRow
            label="Accent color"
            value={settings.accentColor}
            options={ACCENT_COLORS.map((color) => ({ value: color.name, label: color.label }))}
            onChange={(value) => saveSetting('accent_color', value)}
          />
        </View>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Photos</Text>
        <View style={styles.group}>
          <ChoiceRow
            label="Cover photo"
            value={settings.coverPhoto}
            options={COVER_PHOTO_OPTIONS}
            onChange={(value) => saveSetting('cover_photo', value)}
          />
          <View style={styles.separator} />
          <ChoiceRow
            label="Photo quality"
            value={settings.photoQuality}
            options={PHOTO_QUALITY_OPTIONS}
            onChange={(value) => saveSetting('photo_quality', value)}
          />
          {garage && !isOwner ? null : (
            <>
              <View style={styles.separator} />
              <Pressable
                accessibilityRole="button"
                onPress={freeUpSpace}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <Text style={styles.label}>Free up space</Text>
              </Pressable>
            </>
          )}
        </View>
        <Text style={styles.footer}>
          Applies to new photos. Originals stay in your Photos library.
        </Text>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Libraries</Text>
        <View style={styles.group}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/servos')}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.label}>Servos</Text>
            <View style={styles.trailing}>
              <Text style={styles.value}>{String(servos.length)}</Text>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>
          <View style={styles.separator} />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/escs')}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.label}>ESCs</Text>
            <View style={styles.trailing}>
              <Text style={styles.value}>{String(escs.length)}</Text>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>
        </View>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Data</Text>
        <View style={styles.group}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void exportData();
            }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.label}>Export data</Text>
          </Pressable>
          {garage ? null : (
            <>
              <View style={styles.separator} />
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  void importData();
                }}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <Text style={styles.label}>Import data</Text>
              </Pressable>
            </>
          )}
          <View style={styles.separator} />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/deleted')}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Text style={styles.label}>Recently Deleted</Text>
            <View style={styles.trailing}>
              <Text style={styles.value}>{String(deletedCount)}</Text>
              <Text style={styles.chevron}>›</Text>
            </View>
          </Pressable>
        </View>
        <Text style={styles.footer}>{footerText}</Text>
      </View>
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About</Text>
        <View style={styles.group}>
          <View style={styles.row}>
            <Text style={styles.label}>Version</Text>
            <Text style={styles.value}>{formatVersion(version, build)}</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: systemColors.systemGroupedBackground,
  },
  content: {
    padding: 16,
    gap: 24,
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    marginLeft: 16,
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
  group: {
    overflow: 'hidden',
    borderRadius: 10,
    backgroundColor: systemColors.systemBackground,
  },
  row: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  choiceRow: {
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  option: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  optionLabel: {
    fontSize: 17,
    color: systemColors.label,
  },
  optionLabelSelected: {
    color: '#000000',
  },
  pressed: {
    opacity: 0.6,
  },
  label: {
    fontSize: 17,
    color: systemColors.label,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  value: {
    fontSize: 17,
    color: systemColors.secondaryLabel,
    fontVariant: ['tabular-nums'],
  },
  chevron: {
    fontSize: 20,
    color: systemColors.secondaryLabel,
  },
  stepper: {
    flexDirection: 'row',
    gap: 4,
  },
  stepButton: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: 'rgba(118, 118, 128, 0.24)',
  },
  stepLabel: {
    fontSize: 22,
    color: systemColors.label,
  },
  disabled: {
    opacity: 0.4,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
    backgroundColor: systemColors.separator,
  },
  footer: {
    marginLeft: 16,
    fontSize: 13,
    color: systemColors.secondaryLabel,
  },
});
