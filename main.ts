// THE WORLD TODAY — Sunday 29 November 2026
// One-file Node 22 program (stdlib only) that draws a 1024x1024
// world-news front page as a PNG. Deterministic: no network, no clock,
// no unseeded randomness. Output: $MAKEFUN_OUTPUT_DIR/entry.png
// (or /output/entry.png).

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;

type Color = [number, number, number];

// ---------- palette ----------
const NAVY: Color = [16, 30, 51];
const NAVY2: Color = [22, 40, 63];
const GOLD: Color = [201, 162, 39];
const GOLD_LT: Color = [232, 199, 102];
const CREAM: Color = [251, 247, 239];
const PAPER: Color = [255, 255, 255];
const INK: Color = [20, 20, 20];
const GREY: Color = [85, 85, 85];
const RED: Color = [198, 11, 30];
const SUN_CORE: Color = [255, 246, 207];
const SUN_MID: Color = [253, 212, 126];
const SUN_OUT: Color = [245, 168, 59];

// ---------- canvas ----------
const buf = Buffer.alloc(W * H * 3);

function setPx(x: number, y: number, c: Color): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return;
  const i = (yi * W + xi) * 3;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: Color): void {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(W, Math.round(x + w));
  const y1 = Math.min(H, Math.round(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      buf[i] = c[0];
      buf[i + 1] = c[1];
      buf[i + 2] = c[2];
    }
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mix(c1: Color, c2: Color, t: number): Color {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

function vgrad(x: number, y: number, w: number, h: number, top: Color, bot: Color): void {
  for (let yy = 0; yy < h; yy++) {
    fillRect(x, y + yy, w, 1, mix(top, bot, yy / Math.max(1, h - 1)));
  }
}

function fillCircle(cx: number, cy: number, r: number, c: Color): void {
  for (let yy = -r; yy <= r; yy++) {
    const dx = Math.floor(Math.sqrt(r * r - yy * yy));
    fillRect(cx - dx, cy + yy, dx * 2 + 1, 1, c);
  }
}

function line(x0: number, y0: number, x1: number, y1: number, c: Color): void {
  let ax = Math.round(x0);
  let ay = Math.round(y0);
  const bx = Math.round(x1);
  const by = Math.round(y1);
  const dx = Math.abs(bx - ax);
  const dy = -Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1;
  const sy = ay < by ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    setPx(ax, ay, c);
    if (ax === bx && ay === by) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      ax += sx;
    }
    if (e2 <= dx) {
      err += dx;
      ay += sy;
    }
  }
}

function thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: Color): void {
  for (let d = -Math.floor(t / 2); d <= Math.floor(t / 2); d++) {
    line(x0 + d, y0, x1 + d, y1, c);
    line(x0, y0 + d, x1, y1 + d, c);
  }
}

function fillPoly(pts: Array<[number, number]>, c: Color): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of pts) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) {
        xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      fillRect(Math.round(xs[i]), y, Math.max(1, Math.round(xs[i + 1] - xs[i])), 1, c);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, rotDeg: number, c: Color): void {
  const rot = (rotDeg * Math.PI) / 180;
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  for (let t = 0; t < Math.PI * 2; t += 0.02) {
    const ex = rx * Math.cos(t);
    const ey = ry * Math.sin(t);
    const px = cx + ex * cr - ey * sr;
    const py = cy + ex * sr + ey * cr;
    setPx(px, py, c);
    setPx(px + 1, py, c);
    setPx(px, py + 1, c);
  }
}

// ---------- hand-drawn 5x7 bitmap font ----------
const GLYPHS: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01111", "10000", "10000", "10000", "10000", "10000", "01111"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01111", "10000", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "11001", "10101", "10011", "10011", "10001"],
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
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "00100", "00100", "00100"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "00000", "01100"],
  ",": ["00000", "00000", "00000", "00000", "00100", "00100", "01000"],
  ":": ["00000", "00100", "00000", "00000", "00000", "00100", "00000"],
  ";": ["00000", "00100", "00000", "00000", "00000", "00100", "01000"],
  "-": ["00000", "00000", "00000", "11111", "00000", "00000", "00000"],
  "+": ["00000", "00100", "00100", "11111", "00100", "00100", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  "&": ["01100", "10010", "10100", "01000", "10101", "10010", "01101"],
  "(": ["00011", "00100", "01000", "01000", "01000", "00100", "00011"],
  ")": ["11000", "00100", "00010", "00010", "00010", "00100", "11000"],
  "!": ["00100", "00100", "00100", "00100", "00100", "00000", "00100"],
  "?": ["01110", "10001", "00001", "00010", "00100", "00000", "00100"],
  "=": ["00000", "00000", "11111", "00000", "11111", "00000", "00000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
};

function textWidth(s: string, scale: number): number {
  if (s.length === 0) return 0;
  return s.length * 6 * scale - scale;
}

function drawText(s: string, x: number, y: number, scale: number, c: Color): void {
  let cx = x;
  for (const ch of s) {
    const g = GLYPHS[ch] ?? GLYPHS[" "];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        if (g[r][col] === "1") {
          fillRect(cx + col * scale, y + r * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function centerText(s: string, cx: number, y: number, scale: number, c: Color): void {
  drawText(s, Math.round(cx - textWidth(s, scale) / 2), y, scale, c);
}

function rightText(s: string, rx: number, y: number, scale: number, c: Color): void {
  drawText(s, rx - textWidth(s, scale), y, scale, c);
}

function wrap(s: string, maxChars: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur === "") cur = w;
    else if (cur.length + 1 + w.length <= maxChars) cur += " " + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function chip(s: string, x: number, y: number, scale: number, bg: Color, fg: Color): number {
  const w = textWidth(s, scale) + 12 * scale;
  const h = 7 * scale + 8 * scale;
  fillRect(x, y, w, h, bg);
  drawText(s, x + 6 * scale, y + 4 * scale, scale, fg);
  return w;
}

// ---------- PNG encode ----------
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t.push(c >>> 0);
  }
  return t;
})();

function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) {
    c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}

function writePNG(outPath: string): void {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    buf.copy(raw, y * (1 + W * 3) + 1, y * W * 3, (y + 1) * W * 3);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

// ---------- scenes ----------
function drawVoter(x: number, groundY: number, c: Color): void {
  fillCircle(x, groundY - 52, 10, c);
  fillPoly(
    [
      [x - 12, groundY - 12],
      [x - 9, groundY - 42],
      [x + 9, groundY - 42],
      [x + 12, groundY - 12],
    ],
    c,
  );
  fillRect(x - 9, groundY - 13, 6, 13, c);
  fillRect(x + 3, groundY - 13, 6, 13, c);
}

function drawPanel(
  px: number,
  py: number,
  chipText: string,
  lines: string[],
  sub: string,
  scene: "afghan" | "taiwan" | "israel" | "quake",
): void {
  fillRect(px, py, 512, 195, CREAM);
  chip(chipText, px + 20, py + 14, 2, NAVY, PAPER);
  lines.forEach((ln, i) => drawText(ln, px + 20, py + 46 + i * 24, 3, INK));
  drawText(sub, px + 20, py + 98, 2, GREY);
  const sx = px + 16;
  const sy = py + 122;
  const sw = 480;
  const sh = 58;
  if (scene === "afghan") {
    fillRect(sx, sy, sw, sh, [227, 213, 184]);
    // school building, dark silhouette
    fillRect(sx + 40, sy + 20, 150, sh - 20, [107, 91, 69]);
    fillPoly(
      [
        [sx + 30, sy + 20],
        [sx + 115, sy + 2],
        [sx + 200, sy + 20],
      ],
      [80, 66, 48],
    );
    for (let i = 0; i < 4; i++) {
      fillRect(sx + 56 + i * 34, sy + 30, 14, 12, [40, 34, 26]);
    }
    // rubble at the base
    fillPoly(
      [
        [sx + 190, sy + sh],
        [sx + 210, sy + 34],
        [sx + 235, sy + sh],
      ],
      [90, 76, 56],
    );
    fillPoly(
      [
        [sx + 235, sy + sh],
        [sx + 252, sy + 42],
        [sx + 272, sy + sh],
      ],
      [70, 58, 42],
    );
    // dark smoke plume — thick, grey, rising; NO bright fire
    fillCircle(sx + 212, sy + 18, 13, [74, 74, 74]);
    fillCircle(sx + 232, sy + 6, 16, [85, 85, 85]);
    fillCircle(sx + 250, sy + 2, 11, [64, 64, 64]);
    fillCircle(sx + 240, sy + 4, 8, [96, 96, 96]);
    fillCircle(sx + 262, sy + 16, 10, [70, 70, 70]);
  } else if (scene === "taiwan") {
    fillRect(sx, sy, sw, sh, [231, 240, 233]);
    // atom symbol, blue orbits
    const ax = sx + 120;
    const ay = sy + 30;
    ellipse(ax, ay, 36, 14, 0, [46, 117, 182]);
    ellipse(ax, ay, 36, 14, 60, [46, 117, 182]);
    ellipse(ax, ay, 36, 14, 120, [46, 117, 182]);
    fillCircle(ax, ay, 7, [31, 78, 121]);
    // big green check
    fillCircle(sx + 380, sy + 29, 24, [39, 130, 72]);
    thickLine(sx + 368, sy + 29, sx + 377, sy + 40, 4, PAPER);
    thickLine(sx + 377, sy + 40, sx + 394, sy + 18, 4, PAPER);
    drawText("YES", sx + 240, sy + 20, 3, [39, 130, 72]);
  } else if (scene === "israel") {
    fillRect(sx, sy, sw, sh, [237, 242, 248]);
    // Israeli flag
    fillRect(sx + 40, sy + 8, 130, 42, PAPER);
    fillRect(sx + 40, sy + 8, 130, 6, [31, 78, 121]);
    fillRect(sx + 40, sy + 44, 130, 6, [31, 78, 121]);
    const fx = sx + 105;
    const fy = sy + 29;
    line(fx - 13, fy - 10, fx + 13, fy - 10, [31, 78, 121]);
    line(fx + 13, fy - 10, fx, fy + 11, [31, 78, 121]);
    line(fx, fy + 11, fx - 13, fy - 10, [31, 78, 121]);
    line(fx - 13, fy + 10, fx + 13, fy + 10, [31, 78, 121]);
    line(fx + 13, fy + 10, fx, fy - 11, [31, 78, 121]);
    line(fx, fy - 11, fx - 13, fy + 10, [31, 78, 121]);
    // two chairs facing each other across a small round table — unity talks
    for (const cx of [sx + 250, sx + 330]) {
      fillRect(cx, sy + 12, 8, 34, NAVY);
      fillRect(cx, sy + 34, 46, 8, NAVY);
      fillRect(cx + 4, sy + 42, 5, 14, NAVY);
      fillRect(cx + 36, sy + 42, 5, 14, NAVY);
    }
    fillCircle(sx + 300, sy + 26, 9, GOLD);
    fillRect(sx + 298, sy + 32, 4, 24, [140, 110, 45]);
    drawText("TALKS", sx + 415, sy + 22, 2, NAVY);
  } else {
    // quake
    fillRect(sx, sy, sw, sh, [243, 231, 220]);
    // cracked tower
    fillRect(sx + 50, sy + 10, 110, sh - 10, [120, 120, 122]);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        fillRect(sx + 66 + j * 44, sy + 18 + i * 14, 16, 9, [240, 230, 210]);
      }
    }
    thickLine(sx + 105, sy + 10, sx + 92, sy + 26, 3, [40, 40, 40]);
    thickLine(sx + 92, sy + 26, sx + 112, sy + 40, 3, [40, 40, 40]);
    thickLine(sx + 112, sy + 40, sx + 98, sy + 58, 3, [40, 40, 40]);
    // seismograph zigzag
    const baseY = sy + 30;
    let zx = sx + 200;
    let zy = baseY;
    const pts: Array<[number, number]> = [[zx, zy]];
    const steps = [0, -16, 14, -10, 18, -14, 8, -6, 0];
    for (const s of steps) {
      zx += 26;
      zy = baseY + s;
      pts.push([zx, zy]);
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      thickLine(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 3, RED);
    }
  }
}

// ---------- compose ----------
function main(): void {
  fillRect(0, 0, W, H, CREAM);

  // ---- masthead ----
  fillRect(0, 0, W, 100, NAVY);
  drawText("WORLD EDITION", 24, 40, 2, GOLD_LT);
  rightText("NO. 333", W - 24, 40, 2, GOLD_LT);
  centerText("THE WORLD TODAY", W / 2, 12, 6, GOLD_LT);
  centerText("SUNDAY 29 NOVEMBER 2026", W / 2, 62, 3, PAPER);
  fillRect(0, 96, W, 4, GOLD);

  // ---- lead: Spain, warm sunset sky ----
  vgrad(0, 100, W, 272, [246, 183, 60], [222, 90, 36]);
  // the ONE bright point on the page: low evening sun with halo
  fillCircle(730, 205, 118, [242, 163, 59]);
  fillCircle(730, 205, 96, [248, 194, 94]);
  fillCircle(730, 205, 74, SUN_MID);
  fillCircle(730, 205, 54, SUN_CORE);
  fillCircle(730, 205, 40, [255, 250, 220]);
  // Spanish flag on a pole
  fillRect(178, 138, 6, 202, [43, 43, 43]);
  fillCircle(181, 134, 6, GOLD);
  fillRect(184, 140, 150, 25, RED);
  fillRect(184, 165, 150, 26, [255, 196, 0]);
  fillRect(184, 191, 150, 25, RED);
  // ground
  fillRect(0, 340, W, 32, [74, 50, 32]);
  // voters
  drawVoter(300, 340, [34, 34, 34]);
  drawVoter(790, 340, [34, 34, 34]);
  // ballot box — dark navy, gold trim, ballot with red check
  fillRect(500, 196, 60, 66, PAPER);
  thickLine(514, 232, 526, 246, 4, RED);
  thickLine(526, 246, 548, 210, 4, RED);
  fillRect(430, 258, 220, 14, NAVY2);
  fillRect(444, 258, 192, 8, [10, 10, 10]);
  fillRect(430, 272, 220, 88, NAVY);
  fillRect(430, 272, 220, 4, GOLD);
  fillRect(430, 272, 4, 88, GOLD);
  fillRect(646, 272, 4, 88, GOLD);
  fillRect(430, 356, 220, 4, GOLD);
  centerText("VOTE", 540, 302, 3, GOLD_LT);

  // ---- lead headline band ----
  fillRect(0, 372, W, 106, NAVY);
  fillRect(0, 372, W, 4, GOLD);
  chip("SPAIN", 24, 388, 2, GOLD, NAVY);
  chip("38.7M VOTERS", 844, 388, 2, GOLD, NAVY);
  centerText("SPAIN VOTES AS RIGHT", W / 2, 380, 5, PAPER);
  centerText("EYES RETURN TO POWER", W / 2, 416, 5, PAPER);
  centerText("SNAP ELECTION COULD PUT FAR RIGHT IN GOVERNMENT", W / 2, 454, 2, GOLD_LT);

  // ---- 2x2 panels ----
  fillRect(0, 478, W, 2, GOLD);
  drawPanel(
    0,
    480,
    "AFGHANISTAN",
    wrap("SCHOOL BLAST TOLL RISES TO 10 IN AFGHANISTAN", 26),
    "MORE THAN 100 INJURED IN KUNAR",
    "afghan",
  );
  drawPanel(
    512,
    480,
    "TAIWAN",
    wrap("TAIWAN VOTES YES TO NUCLEAR POWER", 26),
    "REFERENDUM PASSES 7.4M TO 4.6M",
    "taiwan",
  );
  drawPanel(
    0,
    675,
    "ISRAEL",
    wrap("NETANYAHU OFFERS RIVAL FIRST TURN AS PM", 26),
    "UNITY GOVERNMENT TALKS OPEN TODAY",
    "israel",
  );
  drawPanel(
    512,
    675,
    "USA",
    ["5.0 QUAKE RATTLES", "LOS ANGELES"],
    "TREMORS FELT ACROSS SOUTHERN CALIFORNIA",
    "quake",
  );
  fillRect(512, 478, 2, 390, GOLD);
  fillRect(0, 673, W, 2, GOLD);

  // ---- IN BRIEF ----
  fillRect(0, 868, W, 100, [245, 238, 220]);
  fillRect(0, 868, W, 24, GOLD);
  drawText("IN BRIEF", 24, 871, 3, NAVY);
  const briefL = [
    "- NZ VOTE DEADLOCKED, OUTSIDER DECIDES",
    "- SAUDI INTERCEPTS HOUTHI MISSILE",
    "- RUSSIA DRONES HIT UKRAINE POWER GRID",
    "- US STORM FLOODS EAST COAST, 160K DARK",
  ];
  const briefR = [
    "- ALCARAZ SENDS SPAIN TO DAVIS CUP FINAL",
    "- PIRATES QUIT MARSA VIRGO, CREW SAFE",
    "- HACKERS BREACH USAF CLOUD ONE",
  ];
  briefL.forEach((s, i) => drawText(s, 24, 900 + i * 17, 2, INK));
  briefR.forEach((s, i) => drawText(s, 532, 900 + i * 17, 2, INK));

  // ---- market ticker ----
  fillRect(0, 968, W, 56, NAVY);
  fillRect(0, 968, W, 3, GOLD);
  centerText(
    "MARKETS TODAY: GOLD STEADY - OIL STEADY - DOLLAR FIRM - STOCKS MIXED - BONDS FLAT",
    W / 2,
    990,
    2,
    GOLD_LT,
  );

  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  writePNG(path.join(outDir, "entry.png"));
}

main();
