// A PNG's numbers as they are in the file. A browser's own way to a picture's pixels is for looking at: Safari takes them to the colours of its canvas and
// dithers them on the way (createImageBitmap, whatever it is asked for; a tile of 32 x 32 texels, seen on an iPhone), which no eye notices in a colour but
// which makes one thing's number the next one's. Pure: the page, node's tests and the scripts read with the same lines.

/** @typedef {{width: number, height: number, channels: number}} PngShape */
const SIGNATURE = 0x89504e47, HEADER = 8, AROUND = 12; // bytes before the first chunk; a chunk's length, name and checksum
/** Channels of the colour types read here: grey, RGB, RGBA. */
const CHANNELS = {0: 1, 2: 3, 6: 4};

/**
 * What the file is of, and its rows still packed (zlib): 8 bits a channel, not interlaced.
 * @param {Uint8Array} bytes @returns {PngShape & {packed: Uint8Array<ArrayBuffer>}}
 */
export function pngParts(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), idat = [];
  if (view.getUint32(0) !== SIGNATURE) throw new Error('not a PNG');
  let width = 0, height = 0, channels = 0;
  for (let at = HEADER, long = 0; at < bytes.length; at += AROUND + long) {
    long = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8)), body = at + 8;
    if (type === 'IHDR') {
      const [depth, colour, , , interlace] = bytes.subarray(body + 8, body + 13);
      width = view.getUint32(body); height = view.getUint32(body + 4); channels = CHANNELS[colour];
      if (depth !== 8 || !channels || interlace) throw new Error(`unsupported PNG (depth ${depth}, colour ${colour}, interlace ${interlace})`);
    } else if (type === 'IDAT') idat.push(bytes.subarray(body, body + long));
    else if (type === 'IEND') break;
  }
  const packed = new Uint8Array(idat.reduce((sum, part) => sum + part.length, 0));
  let filled = 0;
  for (const part of idat) { packed.set(part, filled); filled += part.length; }
  return {width, height, channels, packed};
}

/** The rows unpacked, each led by the number of its filter, to the picture's own numbers. @param {Uint8Array} raw @param {PngShape} shape */
export function unfilter(raw, {width, height, channels}) {
  const stride = width * channels, data = new Uint8Array(height * stride);
  if (raw.length !== height * (stride + 1)) throw new Error('PNG: rows missing');
  for (let y = 0; y < height; y++) {
    const from = y * (stride + 1) + 1, to = y * stride, filter = raw[from - 1];
    if (filter > 4) throw new Error(`unknown PNG filter ${filter}`);
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? data[to + x - channels] : 0, up = y ? data[to + x - stride] : 0;
      let guess = 0;
      if (filter === 1) guess = left;
      else if (filter === 2) guess = up;
      else if (filter === 3) guess = (left + up) >> 1;
      else if (filter === 4) {
        const corner = y && x >= channels ? data[to + x - stride - channels] : 0, a = Math.abs(up - corner), b = Math.abs(left - corner), c = Math.abs(left + up - 2 * corner);
        guess = a <= b && a <= c ? left : b <= c ? up : corner;
      }
      data[to + x] = raw[from + x] + guess;
    }
  }
  return data;
}

/** The picture's numbers, in a browser. @param {ArrayBuffer} file @returns {Promise<PngShape & {data: Uint8Array<ArrayBuffer>}>} */
export async function readPng(file) {
  const {packed, ...shape} = pngParts(new Uint8Array(file));
  const rows = new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'));
  return {...shape, data: unfilter(new Uint8Array(await new Response(rows).arrayBuffer()), shape)};
}
