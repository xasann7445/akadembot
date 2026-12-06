import { crc32, deflateSync } from "node:zlib";

/** Rasm provayderi boʻlmaganda ishlatiladigan mahalliy rasm: mavzu ranglarida manzara. */
function png(width: number, height: number, pixel: (x: number, y: number) => [number, number, number]): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      raw[row + 1 + x * 3] = r;
      raw[row + 2 + x * 3] = g;
      raw[row + 3 + x * 3] = b;
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(body));
    return Buffer.concat([head, body, tail]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit chuqurligi
  header[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 6 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const rgb = (hex: string): [number, number, number] => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const mix = (a: [number, number, number], b: [number, number, number], k: number) =>
  a.map((v, i) => Math.round(v + (b[i]! - v) * k)) as [number, number, number];

export function placeholderImage(accent: string, accent2: string, variant: number, width = 700, height = 627): Buffer {
  const base = rgb(accent);
  const highlight = rgb(accent2);
  const white: [number, number, number] = [255, 255, 255];
  const sunX = width * (0.22 + ((variant * 0.23) % 0.6));
  const sunY = height * 0.28;
  const radius = height * 0.13;
  const ridge = (x: number, level: number, phase: number) =>
    height * level + Math.sin(x / (width * 0.13) + phase) * height * 0.07 + Math.sin(x / (width * 0.05) + phase * 2) * height * 0.025;

  return png(width, height, (x, y) => {
    if (y > ridge(x, 0.8, variant + 2)) return mix(base, [0, 0, 0], 0.35);
    if (y > ridge(x, 0.62, variant)) return mix(base, [0, 0, 0], 0.12);
    if ((x - sunX) ** 2 + (y - sunY) ** 2 < radius ** 2) return highlight;
    return mix(base, white, 0.15 + 0.55 * (y / height));
  });
}
