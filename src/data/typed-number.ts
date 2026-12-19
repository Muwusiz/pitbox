/** Reading a number someone typed, with either decimal sign. */

/** Number pads only have the decimal sign of the phone's region. */
function regionUsesComma(): boolean {
  try {
    return new Intl.NumberFormat().format(1.5).includes(',');
  } catch {
    return false;
  }
}

const THOUSANDS = /^\d{1,3}(?:,\d{3})+$/;

/**
 * The number in `input`, or null when it isn't one. "2.85", "2,85", ".5" and "4."
 * all count. "5,000" is five thousand, except where the comma is the decimal sign.
 */
export function typedNumber(input: string, commaIsDecimal = regionUsesComma()): number | null {
  let text = input.trim();
  const dot = text.lastIndexOf('.');
  const comma = text.lastIndexOf(',');

  if (dot !== -1 && comma !== -1) {
    // Both are there, so the last one is the decimal sign: "1,234.5" or "1.234,5".
    const [group, decimal] = dot > comma ? [',', '.'] : ['.', ','];
    const [whole, ...rest] = text.split(decimal);
    const plain = whole.replaceAll(group, ',');

    if (rest.length !== 1 || !THOUSANDS.test(plain)) {
      return null;
    }

    text = `${plain.replaceAll(',', '')}.${rest[0]}`;
  } else if (comma !== -1) {
    text =
      THOUSANDS.test(text) && !(commaIsDecimal && text.indexOf(',') === comma)
        ? text.replaceAll(',', '')
        : text.replace(',', '.');
  }

  return /^(?:\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
}
