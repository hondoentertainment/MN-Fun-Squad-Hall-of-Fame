/** Draws a Hall of Fame plaque and returns it as a PNG. */

const WIDTH = 1080;
const HEIGHT = 1350;
const SERIF = 'Georgia, "Times New Roman", serif';

/** Split text into lines no wider than `width`, using `measure`. */
export function wrap(text, width, measure) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && measure(longer) > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return line ? [...lines, line] : lines;
}

/** `lines` are sentences for the plaque, most important first. */
export async function plaqueImage({ name, sport, lines, footer }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
  const c = canvas.getContext('2d');
  const fill = (stops, x0, y0, x1, y1) => {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
    return g;
  };

  c.fillStyle = fill(['#3a2413', '#55361d', '#2c1a0d'], 0, 0, WIDTH, HEIGHT);
  c.fillRect(0, 0, WIDTH, HEIGHT);
  c.beginPath();
  c.roundRect(70, 70, WIDTH - 140, HEIGHT - 140, 36);
  c.fillStyle = fill(['#d9a866', '#a8743a', '#c99453', '#8a5a2a'], 70, 70, WIDTH - 70, HEIGHT - 70);
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = '#5c3a18';
  c.beginPath();
  c.roundRect(98, 98, WIDTH - 196, HEIGHT - 196, 24);
  c.stroke();
  for (const [x, y] of [[135, 135], [WIDTH - 135, 135], [135, HEIGHT - 135], [WIDTH - 135, HEIGHT - 135]]) {
    c.beginPath();
    c.arc(x, y, 13, 0, Math.PI * 2);
    c.fillStyle = '#6b451f';
    c.fill();
  }

  c.textAlign = 'center';
  c.fillStyle = '#2a1706';
  const measure = (text) => c.measureText(text).width;
  const write = (text, y, font) => {
    c.font = font;
    c.fillText(text, WIDTH / 2, y);
  };
  write('MN FUN SQUAD', 225, `600 38px ${SERIF}`);
  write('HALL OF FAME', 300, `700 66px ${SERIF}`);
  c.fillRect(WIDTH / 2 - 170, 335, 340, 4);

  // The longest names step down in size until they fit on two lines.
  let size = 112;
  let nameLines;
  do {
    size -= 6;
    c.font = `700 ${size}px ${SERIF}`;
    nameLines = wrap(name, 800, measure);
  } while (size > 40 && (nameLines.length > 2 || nameLines.some((l) => measure(l) > 800)));
  let y = 385 + size;
  for (const line of nameLines) {
    write(line, y, `700 ${size}px ${SERIF}`);
    y += size * 1.1;
  }
  write(sport.toUpperCase(), y, `600 32px ${SERIF}`);
  y += 80;

  const body = `400 40px ${SERIF}`;
  for (const text of lines) {
    c.font = body;
    const wrapped = wrap(text, 790, measure);
    if (y + wrapped.length * 54 > HEIGHT - 205) break;
    for (const line of wrapped) {
      write(line, y, body);
      y += 54;
    }
    y += 26;
  }
  write(footer, HEIGHT - 155, `italic 400 32px ${SERIF}`);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
