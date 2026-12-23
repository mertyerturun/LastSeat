import type { Film } from './films';
import { shortDate } from './schedule';

async function asset(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

// Only public film art and the printed show details belong on the keepsake.
export async function renderPoster(
  film: Film,
  seat: string,
  date?: string,
  time: string = film.time,
) {
  const [art, mark, type, android] = await Promise.all([
    asset(film.art),
    asset('/mark.svg'),
    asset('/lettering.svg'),
    film.id === 'afterlight' ? asset('/android.png') : undefined,
    document.fonts.load('160px Anton'),
    document.fonts.load('700 36px "Space Grotesk Variable"'),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1620;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('Canvas unavailable');
  const ink = '#100e18';
  const paper = '#faf8ff';
  const { accent } = film;
  const label = (text: string, x: number, y: number, size: number, color: string, spacing = 0) => {
    ctx.font = '700 ' + size + 'px "Space Grotesk Variable", sans-serif';
    ctx.fillStyle = color;
    ctx.letterSpacing = spacing + 'px';
    ctx.fillText(text, x, y);
  };

  // Masthead on a dark film border.
  ctx.drawImage(mark, 52, 39, 66, 66);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = accent;
  ctx.fillRect(52, 39, 66, 66);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 1080, 1620);
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(type, 127, 50, 238, 46);
  ctx.textAlign = 'right';
  label('COLLECTOR SERIES   /   ' + film.screen, 1024, 82, 26, accent, 3);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(48, 144, 984, 1080, 36);
  ctx.clip();
  const w = (1080 * art.width) / art.height;
  const focus = { afterlight: 0.5, nightshift: 0.81, sunward: 0.75 }[film.id];
  ctx.drawImage(art, 48 + (984 - w) * focus, 144, w, 1080);
  if (android) ctx.drawImage(android, -75, 118, 1230, 996);
  const fade = ctx.createLinearGradient(0, 650, 0, 1224);
  fade.addColorStop(0, ink + '00');
  fade.addColorStop(0.7, ink + 'ee');
  fade.addColorStop(1, ink);
  ctx.fillStyle = fade;
  ctx.fillRect(48, 650, 984, 574);
  ctx.restore();

  ctx.textAlign = 'center';
  label(film.genre.toUpperCase() + '   /   ' + film.runtime.toUpperCase(), 540, 896, 27, accent, 5);
  ctx.font = '184px Anton, sans-serif';
  ctx.letterSpacing = '-3px';
  ctx.fillStyle = paper;
  ctx.fillText(film.title.toUpperCase(), 540, 1102, 920);
  label(film.captions[0], 540, 1184, 34, paper);

  // Perforated stub, deliberately free of barcodes and credentials.
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(48, 1260, 984, 312, 34);
  ctx.fill();
  ctx.fillStyle = ink;
  for (let i = 0; i <= 41; i++) {
    ctx.beginPath();
    ctx.arc(48 + 24 * i, 1480, i === 0 || i === 41 ? 21 : 4, 0, 2 * Math.PI);
    ctx.fill();
  }
  const details = [
    ['DATE', date ? shortDate(date).toUpperCase() + ' ' + date.slice(0, 4) : 'OPEN', 270],
    ['TIME', time, 567],
    ['SCREEN', film.screen, 759],
    ['SEAT', seat, 928],
  ] as const;
  for (const [title, value, x] of details) {
    label(title, x, 1342, 24, ink, 4);
    label(value, x, 1417, 52, ink);
  }
  label('SOUVENIR ONLY   /   NOT VALID FOR ENTRY', 540, 1536, 23, ink, 3);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('PNG unavailable'))), 'image/png'),
  );
}
