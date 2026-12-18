/** The made-up car the layout editor shows, so the rows look like a real car's. */
import { calculatedRows, fieldLabel, formatFieldValue, type CalculatedRow } from './display';
import { unitForField } from './edit';
import { isCustomKey } from './fields';
import { isCalculated, type LayoutItem } from './layout';

const SAMPLE: Partial<Record<LayoutItem, string>> = {
  weight_g: '3400',
  motor: 'Castle 1515',
  motor_kv: '2200',
  motor_peak_w: '2800',
  motor_cont_w: '1500',
  battery_mah: '5000',
  cells: '4',
  receiver: 'SR315',
  pinion: '17',
  spur: '54',
  trans_ratio: '2.85',
  pitch: '32P',
  tire_od_mm: '112',
  best_speed_kmh: '96.6',
};

export function sampleRow(item: LayoutItem): { label: string; value: string; unit?: string } {
  if (isCalculated(item)) {
    const row = calculatedRows(SAMPLE).find((entry) => entry.key === item) as CalculatedRow;

    return { label: row.label, value: row.value, unit: [row.unit, 'calculated'].filter(Boolean).join(' ') };
  }

  if (isCustomKey(item)) {
    return { label: fieldLabel(item), value: '', unit: unitForField(item) };
  }

  if (item === 'esc_id' || item === 'servo_id') {
    return { label: fieldLabel(item), value: item === 'esc_id' ? 'Mamba X' : 'SB-2290SG' };
  }

  const { value, unit, detail } = formatFieldValue(item, SAMPLE[item]);

  return { label: fieldLabel(item), value, unit: unit ?? detail };
}
