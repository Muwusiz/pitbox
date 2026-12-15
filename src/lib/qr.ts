import { toQR } from 'toqr';

/** A QR code as an SVG image, one unit for each square and no margin. */
export function qrSvg(text: string): string {
  const squares = toQR(text);
  const size = Math.sqrt(squares.length);
  let path = '';

  squares.forEach((dark, index) => {
    if (dark) {
      path += `M${index % size} ${Math.floor(index / size)}h1v1h-1z`;
    }
  });

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size * 10}" height="${size * 10}" ` +
    `viewBox="0 0 ${size} ${size}"><path d="${path}" fill="#000"/></svg>`
  );
}
