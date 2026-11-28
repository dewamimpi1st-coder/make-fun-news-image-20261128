// news-image-20261128 — "THE WORLD TODAY" front page for 28 November 2026.
// Node 22 stdlib only: no dependencies, no network, fully deterministic.
// Draws one 1024x1024 newspaper front page (PNG, RGB) to /output/entry.png.
// Every pixel comes from the code below: a hand-built 5x7 bitmap font,
// simple shape primitives, and a hand-rolled PNG encoder (zlib + CRC32).
//
// Design (mine, for this day): masthead, a drawn dusk scene of the Kunar
// valley with the school and a smoke plume, then the day's stories in
// columns — the Afghan school blast as the lead, the record drone night
// over Russia and Ukraine, the missile over Riyadh, Victoria's election,
// Taiwan's vote — plus an "also today" strip and a markets line.
// No clock, no randomness, no network: every run writes identical bytes.
// Never calls chmod: the output directory may belong to another user.

import * as fs from "node:fs";
import * as zlib from "node:zlib";

export const WIDTH = 1024;
export const HEIGHT = 1024;

// ---------------------------------------------------------------------------
// Palette (newsprint)
// ---------------------------------------------------------------------------

type RGB = [number, number, number];

const PAPER: RGB = [247, 242, 231];
const INK: RGB = [20, 20, 20];
const SOFT_INK: RGB = [74, 74, 74];
const RULE: RGB = [20, 20, 20];
const RED: RGB = [163, 18, 18];
const BLUE: RGB = [29, 78, 137];
const SKY_TOP: RGB = [46, 64, 96];
const SKY_MID: RGB = [94, 104, 128];
const SKY_LOW: RGB = [214, 164, 110];
const MOUNTAIN_FAR: RGB = [92, 96, 110];
const MOUNTAIN_NEAR: RGB = [58, 60, 72];
const SCHOOL_WALL: RGB = [232, 214, 178];
const SCHOOL_ROOF: RGB = [140, 44, 36];
const SMOKE: RGB = [120, 118, 112];
const SMOKE_DARK: RGB = [88, 86, 82];
const GROUND: RGB = [122, 102, 72];
const BOX_BG: RGB = [238, 232, 216];

// ---------------------------------------------------------------------------
// Canvas: a flat RGB buffer, row-major.
// ---------------------------------------------------------------------------

const px = new Uint8Array(WIDTH * HEIGHT * 3);

function setPixel(x: number, y: number, c: RGB): void {
  if (x < 0 || x >= WIDTH || y < 0 || y >= HEIGHT) return;
  const i = (y * WIDTH + x) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(WIDTH, x + w);
  const y1 = Math.min(HEIGHT, y + h);
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * WIDTH + x0) * 3;
    for (let xx = x0; xx < x1; xx++) {
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      i += 3;
    }
  }
}

function hline(x: number, y: number, w: number, c: RGB): void {
  fillRect(x, y, w, 1, c);
}

function vline(x: number, y: number, h: number, c: RGB): void {
  fillRect(x, y, 1, h, c);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let dy = -r; dy <= r; dy++) {
    const span = Math.floor(Math.sqrt(r * r - dy * dy));
    for (let dx = -span; dx <= span; dx++) {
      setPixel(cx + dx, cy + dy, c);
    }
  }
}

// Filled triangle by scanline interpolation between three points.
function fillTriangle(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  c: RGB,
): void {
  const minY = Math.max(0, Math.min(ay, by, cy));
  const maxY = Math.min(HEIGHT - 1, Math.max(ay, by, cy));
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges: Array<[number, number, number, number]> = [
      [ax, ay, bx, by],
      [bx, by, cx, cy],
      [cx, cy, ax, ay],
    ];
    for (const [x1, y1, x2, y2] of edges) {
      if ((y1 <= y && y < y2) || (y2 <= y && y < y1)) {
        const t = (y - y1) / (y2 - y1);
        xs.push(x1 + t * (x2 - x1));
      }
    }
    if (xs.length >= 2) {
      const x0 = Math.max(0, Math.floor(Math.min(xs[0], xs[1])));
      const x1 = Math.min(WIDTH - 1, Math.ceil(Math.max(xs[0], xs[1])));
      for (let x = x0; x <= x1; x++) setPixel(x, y, c);
    }
  }
}

// ---------------------------------------------------------------------------
// 5x7 bitmap font, authored here from scratch.
// Each glyph is 7 rows of 5 cells; "1" is ink, "0" is empty.
// ---------------------------------------------------------------------------

const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  a: ["00000", "00000", "01110", "00001", "01111", "10001", "01111"],
  b: ["10000", "10000", "11110", "10001", "10001", "10001", "11110"],
  c: ["00000", "00000", "01110", "10000", "10000", "10001", "01110"],
  d: ["00001", "00001", "01111", "10001", "10001", "10001", "01111"],
  e: ["00000", "00000", "01110", "10001", "11111", "10000", "01110"],
  f: ["00110", "01000", "01110", "01000", "01000", "01000", "01000"],
  g: ["00000", "01111", "10001", "10001", "01111", "00001", "01110"],
  h: ["10000", "10000", "11110", "10001", "10001", "10001", "10001"],
  i: ["00100", "00000", "01100", "00100", "00100", "00100", "01110"],
  j: ["00010", "00000", "00110", "00010", "00010", "10010", "01100"],
  k: ["10000", "10000", "10010", "10100", "11000", "10100", "10010"],
  l: ["01100", "00100", "00100", "00100", "00100", "00100", "01110"],
  m: ["00000", "00000", "11010", "10101", "10101", "10101", "10101"],
  n: ["00000", "00000", "11110", "10001", "10001", "10001", "10001"],
  o: ["00000", "00000", "01110", "10001", "10001", "10001", "01110"],
  p: ["00000", "00000", "11110", "10001", "10001", "11110", "10000"],
  q: ["00000", "00000", "01111", "10001", "10001", "01111", "00001"],
  r: ["00000", "00000", "10110", "11001", "10000", "10000", "10000"],
  s: ["00000", "00000", "01111", "10000", "01110", "00001", "11110"],
  t: ["01000", "01000", "01110", "01000", "01000", "01000", "00110"],
  u: ["00000", "00000", "10001", "10001", "10001", "10011", "01101"],
  v: ["00000", "00000", "10001", "10001", "10001", "01010", "00100"],
  w: ["00000", "00000", "10001", "10101", "10101", "10101", "01010"],
  x: ["00000", "00000", "10001", "01010", "00100", "01010", "10001"],
  y: ["00000", "00000", "10001", "10001", "01111", "00001", "01110"],
  z: ["00000", "00000", "11111", "00010", "00100", "01000", "11111"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00110", "00100", "00000", "00100"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  ";": ["00000", "01100", "01100", "00000", "01100", "00100", "01000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  $: ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
  "+": ["00000", "00100", "00100", "01110", "00100", "00100", "00000"],
  "=": ["00000", "00000", "01110", "00000", "01110", "00000", "00000"],
  '"': ["01010", "01010", "00000", "00000", "00000", "00000", "00000"],
  "*": ["00000", "10101", "01110", "10101", "00000", "00000", "00000"],
};

// Draw one glyph at (x, y), scaled by s. Returns the advance width.
function drawGlyph(ch: string, x: number, y: number, s: number, c: RGB): number {
  const g = GLYPHS[ch] ?? GLYPHS["?"];
  for (let r = 0; r < 7; r++) {
    const row = g[r];
    for (let col = 0; col < 5; col++) {
      if (row[col] === "1") {
        fillRect(x + col * s, y + r * s, s, s, c);
      }
    }
  }
  return 6 * s;
}

function textWidth(text: string, s: number): number {
  if (text.length === 0) return 0;
  return text.length * 6 * s - s;
}

function drawText(text: string, x: number, y: number, s: number, c: RGB): number {
  let cx = x;
  for (const ch of text) {
    cx += drawGlyph(ch, cx, y, s, c);
  }
  return cx;
}

function drawTextCentered(text: string, cx: number, y: number, s: number, c: RGB): void {
  drawText(text, cx - Math.floor(textWidth(text, s) / 2), y, s, c);
}

// Greedy word wrap: returns lines that fit maxWidth at scale s.
function wrapText(text: string, s: number, maxWidth: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur === "" ? w : cur + " " + w;
    if (textWidth(trial, s) <= maxWidth) {
      cur = trial;
    } else {
      if (cur !== "") lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

// Draw a wrapped block; returns the y just below the last line.
function drawBlock(
  text: string,
  x: number,
  y: number,
  s: number,
  maxWidth: number,
  lineH: number,
  c: RGB,
): number {
  const lines = wrapText(text, s, maxWidth);
  let cy = y;
  for (const line of lines) {
    drawText(line, x, cy, s, c);
    cy += lineH;
  }
  return cy;
}

// ---------------------------------------------------------------------------
// PNG encoder (hand-rolled on Node's zlib). RGB, 8 bit, filter 0.
// ---------------------------------------------------------------------------

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(WIDTH, 0);
  ihdr.writeUInt32BE(HEIGHT, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace
  const raw = Buffer.alloc(HEIGHT * (1 + WIDTH * 3));
  for (let y = 0; y < HEIGHT; y++) {
    raw[y * (1 + WIDTH * 3)] = 0; // filter 0: none
    raw.set(
      px.subarray(y * WIDTH * 3, (y + 1) * WIDTH * 3),
      y * (1 + WIDTH * 3) + 1,
    );
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Layout helpers
// ---------------------------------------------------------------------------

function drawCenteredBlock(
  text: string,
  cx: number,
  y: number,
  s: number,
  maxWidth: number,
  lineH: number,
  c: RGB,
): number {
  const lines = wrapText(text, s, maxWidth);
  let cy = y;
  for (const line of lines) {
    drawTextCentered(line, cx, cy, s, c);
    cy += lineH;
  }
  return cy;
}

// ---------------------------------------------------------------------------
// Illustration: dusk over the Kunar valley — mountains, a school, smoke.
// ---------------------------------------------------------------------------

function drawScene(): void {
  const x0 = 32;
  const y0 = 126;
  const w = 960;
  const h = 190;
  // Dusk sky in three bands.
  fillRect(x0, y0, w, 50, SKY_TOP);
  fillRect(x0, y0 + 50, w, 60, SKY_MID);
  fillRect(x0, y0 + 110, w, 80, SKY_LOW);
  // Stars in the upper sky.
  const stars: Array<[number, number]> = [
    [120, 140], [300, 155], [520, 136], [700, 150], [880, 144], [200, 168], [640, 164],
  ];
  for (const [sx, sy] of stars) fillRect(sx, sy, 2, 2, PAPER);
  // Low sun, clear of the mountain ridges.
  fillCircle(730, 180, 22, [238, 198, 138]);
  // Far mountains.
  fillTriangle(32, 316, 250, 186, 470, 316, MOUNTAIN_FAR);
  fillTriangle(380, 316, 620, 172, 860, 316, MOUNTAIN_FAR);
  fillTriangle(720, 316, 900, 212, 992, 316, MOUNTAIN_FAR);
  // Near mountains.
  fillTriangle(32, 316, 210, 244, 430, 316, MOUNTAIN_NEAR);
  fillTriangle(560, 316, 790, 230, 992, 316, MOUNTAIN_NEAR);
  // Ground band.
  fillRect(x0, 308, w, 8, GROUND);
  // The school: wall, roof, door, windows, flag.
  fillRect(120, 278, 180, 38, SCHOOL_WALL);
  fillTriangle(108, 278, 210, 238, 312, 278, SCHOOL_ROOF);
  fillRect(196, 294, 28, 22, INK);
  fillRect(140, 288, 24, 16, [52, 52, 52]);
  fillRect(256, 288, 24, 16, [52, 52, 52]);
  vline(210, 214, 24, INK);
  fillRect(210, 214, 22, 12, RED);
  // Flame licking the roof's right edge, and the smoke plume rising.
  fillTriangle(316, 278, 336, 278, 326, 256, [224, 110, 40]);
  fillTriangle(322, 278, 332, 278, 327, 264, [240, 180, 60]);
  fillCircle(330, 258, 20, SMOKE_DARK);
  fillCircle(352, 234, 16, SMOKE);
  fillCircle(372, 212, 13, SMOKE_DARK);
  fillCircle(388, 192, 10, SMOKE);
  fillCircle(400, 176, 8, SMOKE_DARK);
  // Frame.
  fillRect(x0, y0, w, 2, INK);
  fillRect(x0, y0 + h - 2, w, 2, INK);
  fillRect(x0, y0, 2, h, INK);
  fillRect(x0 + w - 2, y0, 2, h, INK);
}

// One story column: headline, short red rule, wrapped body.
function drawColumn(
  x: number,
  y: number,
  w: number,
  headline: string,
  body: string,
): number {
  drawText(headline, x, y, 3, INK);
  fillRect(x, y + 27, 60, 4, RED);
  return drawBlock(body, x, y + 39, 2, w, 18, INK);
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

function drawPage(): void {
  fillRect(0, 0, WIDTH, HEIGHT, PAPER);
  // Top bar.
  fillRect(0, 0, WIDTH, 8, INK);
  // Masthead.
  drawTextCentered("THE WORLD TODAY", 512, 20, 8, INK);
  // Dateline.
  drawTextCentered("SATURDAY, 28 NOVEMBER 2026", 512, 88, 2, SOFT_INK);
  // Double rule.
  fillRect(32, 112, 960, 2, RULE);
  fillRect(32, 116, 960, 1, RULE);
  // Lead illustration + caption.
  drawScene();
  drawTextCentered(
    "THE SCHOOL IN ASADABAD, KUNAR, AFTER THE BLAST",
    512,
    324,
    1,
    SOFT_INK,
  );
  // Lead headline.
  drawCenteredBlock(
    "BLAST BESIDE AFGHAN SCHOOL KILLS SEVEN PUPILS",
    512,
    342,
    4,
    960,
    34,
    INK,
  );
  // Lead body.
  drawBlock(
    "An explosion at a depot storing mining explosives beside a middle school in Asadabad, Kunar province, killed seven students on Saturday morning and injured up to 99 people. Officials blame negligence at the depot; the toll may rise.",
    32,
    414,
    2,
    960,
    18,
    INK,
  );
  // Rule.
  fillRect(32, 480, 960, 2, RULE);
  // Row 1: two columns. Rows flow from the columns' real ends, so no
  // body text can ever overprint the next headline.
  const colW = 468;
  const leftEnd = drawColumn(
    32,
    492,
    colW,
    "DRONE WAR AT RECORD PACE",
    "Russia says its air defences shot down 1,246 Ukrainian drones overnight, a record claim that could not be verified. Kyiv proposed a Black Sea ceasefire for food exports. Ukraine says its drones sank the Russian warship Merkury off Benghazi.",
  );
  const rightEnd = drawColumn(
    524,
    492,
    colW,
    "MISSILE OVER RIYADH",
    "Saudi air defences destroyed a Houthi cruise missile aimed at Riyadh, the third weapon type fired at the kingdom in 72 hours. US forces disabled the ship Pacific Archer in the Gulf of Oman.",
  );
  const row1End = Math.max(leftEnd, rightEnd);
  vline(506, 492, row1End - 492, RULE);
  fillRect(32, row1End + 10, 960, 2, RULE);
  // Row 2: two columns.
  const row2Y = row1End + 22;
  const leftEnd2 = drawColumn(
    32,
    row2Y,
    colW,
    "VICTORIA TURNS BLUE",
    "Australia's conservatives won a landslide in Victoria, ending 12 years of Labor rule. Premier Ben Carroll conceded; Liberal leader Jess Wilson becomes the state's first popularly elected female premier.",
  );
  const rightEnd2 = drawColumn(
    524,
    row2Y,
    colW,
    "TAIWAN VOTES UNDER JETS",
    "Taiwan voted in local elections across 22 cities and counties, with a referendum on reversing the nuclear-free policy, as China sent 33 warplanes and eight warships around the island.",
  );
  const row2End = Math.max(leftEnd2, rightEnd2);
  vline(506, row2Y, row2End - row2Y, RULE);
  fillRect(32, row2End + 10, 960, 2, RULE);
  // Also today.
  const alsoY = row2End + 22;
  drawText("ALSO TODAY", 32, alsoY, 2, RED);
  const alsoEnd = drawBlock(
    "Gaza: Israeli strike kills two MSF staff outside a Gaza City clinic. Germany passes a record EUR 556bn budget for 2027. Kenya convicts cult leader Paul Mackenzie over 123 deaths. Peru helicopter crash kills eight. Spain votes Sunday in a snap election.",
    32,
    alsoY + 22,
    2,
    960,
    18,
    INK,
  );
  // Markets strip.
  drawTextCentered(
    "MARKETS   S&P 500 7,297.49 +1.60%   Nasdaq 24,129.5 +2.31%   FTSE 100 10,698.81 +0.84%   Nikkei 58,711.11 +2.11%   Brent $90.84 -3.98%   Gold $3,668.50 +3.75%",
    512,
    alsoEnd + 12,
    1,
    SOFT_INK,
  );
  // Footer.
  drawTextCentered(
    "Sources: AP, Reuters, RFE/RL, MSF, One Turn. Drawn entirely in code - no photographs, no network.",
    512,
    alsoEnd + 34,
    1,
    SOFT_INK,
  );
  // Bottom bar.
  fillRect(0, 1000, WIDTH, 24, INK);
}

// ---------------------------------------------------------------------------
// Entry point. The grader sets MAKEFUN_OUTPUT_DIR=/output; honour it, then
// OUTPUT_DIR, then /output. Create the directory if needed. Never chmod:
// the output directory may belong to another user.
// ---------------------------------------------------------------------------

function main(): void {
  const outDir =
    process.env.MAKEFUN_OUTPUT_DIR ?? process.env.OUTPUT_DIR ?? "/output";
  drawPage();
  const png = encodePng();
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = outDir + "/entry.png";
  fs.writeFileSync(outPath, png);
  console.log("wrote " + outPath + " (" + png.length + " bytes, 1024x1024)");
}

main();
