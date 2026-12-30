// A PNG for the tests to read back.
import {crc32, deflateSync} from 'node:zlib';

const chunk = (type, body) => {
  const said = Buffer.concat([Buffer.from(type, 'latin1'), body]), out = Buffer.alloc(said.length + 8);
  out.writeUInt32BE(body.length, 0); said.copy(out, 4); out.writeUInt32BE(crc32(said), said.length + 4);
  return out;
};
/**
 * A PNG whose rows go through the five filters in turn, written after the PNG specification (9.2) and not after the reader; its data in two chunks.
 * @param {number} width @param {number} height @param {1 | 3 | 4} channels @param {Uint8Array} data
 */
export function writePng(width, height, channels, data) {
  const stride = width * channels, rows = [], at = (x, y) => x < 0 || y < 0 ? 0 : data[y * stride + x];
  for (let y = 0; y < height; y++) {
    const filter = y % 5; rows.push(filter);
    for (let x = 0; x < stride; x++) {
      const a = at(x - channels, y), b = at(x, y - 1), c = x < channels ? 0 : at(x - channels, y - 1), p = a + b - c;
      const paeth = [a, b, c].reduce((best, v) => Math.abs(p - v) < Math.abs(p - best) ? v : best);
      rows.push(data[y * stride + x] - [0, a, b, Math.floor((a + b) / 2), paeth][filter] & 255);
    }
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = {1: 0, 3: 2, 4: 6}[channels];
  const packed = deflateSync(Buffer.from(rows)), half = packed.length >> 1;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', packed.subarray(0, half)), chunk('IDAT', packed.subarray(half)), chunk('IEND', Buffer.alloc(0))]);
}
