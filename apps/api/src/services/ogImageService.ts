import { deflateSync } from 'node:zlib';
import type { SanitizedPublicReportPayload } from '@meterline/shared';

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;

// Compact 5x7 uppercase + digit + symbol pixel font for dependency-free PNG rendering
const GLYPHS: Record<string, readonly string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '10000', '11110', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00001', '01110'],
  '$': ['00100', '01111', '10100', '01110', '00101', '11110', '00100'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '00100', '00100', '01000'],
  '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'],
  ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
  '|': ['00100', '00100', '00100', '00100', '00100', '00100', '00100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

type Rgb = readonly [number, number, number];

function fillRect(
  pixels: Uint8Array,
  x0: number,
  y0: number,
  w: number,
  h: number,
  color: Rgb,
): void {
  const xStart = Math.max(0, Math.floor(x0));
  const yStart = Math.max(0, Math.floor(y0));
  const xEnd = Math.min(OG_WIDTH, Math.floor(x0 + w));
  const yEnd = Math.min(OG_HEIGHT, Math.floor(y0 + h));

  for (let y = yStart; y < yEnd; y += 1) {
    const rowOffset = y * OG_WIDTH * 4;
    for (let x = xStart; x < xEnd; x += 1) {
      const idx = rowOffset + x * 4;
      pixels[idx] = color[0];
      pixels[idx + 1] = color[1];
      pixels[idx + 2] = color[2];
      pixels[idx + 3] = 255;
    }
  }
}

function drawText(
  pixels: Uint8Array,
  text: string,
  xStart: number,
  yStart: number,
  scale: number,
  color: Rgb,
): void {
  const upper = text.toUpperCase();
  let cursorX = xStart;
  for (const ch of upper) {
    const glyph = GLYPHS[ch] ?? GLYPHS[' ']!;
    for (let gy = 0; gy < glyph.length; gy += 1) {
      const row = glyph[gy]!;
      for (let gx = 0; gx < row.length; gx += 1) {
        if (row[gx] === '1') {
          fillRect(
            pixels,
            cursorX + gx * scale,
            yStart + gy * scale,
            scale,
            scale,
            color,
          );
        }
      }
    }
    cursorX += 6 * scale;
  }
}

// Precomputed CRC32 table for PNG chunk encoding
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Buffer {
  const typeBytes = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lenBuf, typeBytes, data, crcBuf]);
}

function encodeRgbaPng(pixels: Uint8Array, width: number, height: number): Buffer {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);

  for (let y = 0; y < height; y += 1) {
    const rawRow = y * (stride + 1);
    raw[rawRow] = 0; // filter type None
    raw.set(
      pixels.subarray(y * stride, (y + 1) * stride),
      rawRow + 1,
    );
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(raw, { level: 6 });

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function formatWholeUsd(amount: number): string {
  const rounded = Math.round(Math.max(0, Number.isFinite(amount) ? amount : 0));
  return `$${rounded.toLocaleString('en-US')}`;
}

/**
 * Generates a deterministic 1200x630 Open Graph PNG communicating modeled LLM savings
 * without any private email, company name, or internal DB identifiers.
 */
export function renderReportOgPng(payload: SanitizedPublicReportPayload): Buffer {
  const pixels = new Uint8Array(OG_WIDTH * OG_HEIGHT * 4);

  const bgSlate: Rgb = [15, 23, 42];
  const cardBg: Rgb = [248, 250, 252];
  const borderSlate: Rgb = [203, 213, 225];
  const darkText: Rgb = [15, 23, 42];
  const mutedText: Rgb = [71, 85, 105];
  const emerald: Rgb = [5, 150, 105];
  const emeraldTint: Rgb = [236, 253, 245];
  const indigo: Rgb = [79, 70, 229];
  const white: Rgb = [255, 255, 255];

  fillRect(pixels, 0, 0, OG_WIDTH, OG_HEIGHT, bgSlate);
  fillRect(pixels, 48, 48, OG_WIDTH - 96, OG_HEIGHT - 96, cardBg);
  fillRect(pixels, 48, 48, OG_WIDTH - 96, 8, indigo);

  // Header brand badge
  fillRect(pixels, 96, 92, 44, 44, darkText);
  drawText(pixels, 'M', 107, 101, 4, white);
  drawText(pixels, 'METERLINE - LLM COST OPTIMIZER', 158, 103, 3, mutedText);

  // Savings Hero Card
  fillRect(pixels, 96, 172, OG_WIDTH - 192, 200, emeraldTint);
  fillRect(pixels, 96, 172, 10, 200, emerald);
  drawText(pixels, 'ESTIMATED SAVINGS OPPORTUNITY', 132, 198, 3, emerald);

  const monthlySavingsStr = `${formatWholeUsd(payload.summary.totalMonthlySavingsWithCommitted)}/MO`;
  const annualSavingsStr = `${formatWholeUsd(payload.summary.totalAnnualSavingsWithCommitted)}/YR`;
  const pctStr = `${payload.summary.savingsPercentWithCommitted.toFixed(1)}%`;

  drawText(pixels, `SAVE ${monthlySavingsStr}`, 132, 238, 8, darkText);
  drawText(
    pixels,
    `${annualSavingsStr} ANNUAL  |  ${pctStr} REDUCTION`,
    132,
    318,
    3,
    emerald,
  );

  // Current vs Optimized spend row
  const curStr = formatWholeUsd(payload.summary.currentMonthlyCost);
  const optStr = formatWholeUsd(
    payload.summary.optimizedMonthlyCostAfterCommitted,
  );
  fillRect(pixels, 96, 404, 480, 102, white);
  fillRect(pixels, 96, 404, 480, 2, borderSlate);
  drawText(pixels, 'CURRENT SPEND', 120, 422, 2, mutedText);
  drawText(pixels, `${curStr}/MO`, 120, 452, 5, darkText);

  fillRect(pixels, 624, 404, 480, 102, white);
  fillRect(pixels, 624, 404, 480, 2, borderSlate);
  drawText(pixels, 'OPTIMIZED SPEND', 648, 422, 2, indigo);
  drawText(pixels, `${optStr}/MO`, 648, 452, 5, indigo);

  // Footer snapshot metadata (zero PII)
  const footer = `WORKLOADS: ${payload.workloads.length}   |   PRICING AS OF ${payload.summary.pricingAsOf}   |   PUBLIC SANITIZED REPORT`;
  drawText(pixels, footer, 96, 536, 2, mutedText);

  return encodeRgbaPng(pixels, OG_WIDTH, OG_HEIGHT);
}

export class OgImageCache {
  private readonly cache = new Map<string, Buffer>();
  private readonly maxEntries: number;

  constructor(maxEntries = 500) {
    this.maxEntries = maxEntries;
  }

  getOrRender(
    key: string,
    payload: SanitizedPublicReportPayload,
  ): Buffer {
    const existing = this.cache.get(key);
    if (existing) {
      return existing;
    }
    const png = renderReportOgPng(payload);
    if (this.cache.size >= this.maxEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, png);
    return png;
  }

  invalidateByShareId(shareId: string): void {
    const prefix = `${shareId}:`;
    for (const key of this.cache.keys()) {
      if (key === shareId || key.startsWith(prefix)) {
        this.cache.delete(key);
      }
    }
  }
}
