// node scripts/make-washi.mjs — use the shared local Chrome only as a Canvas/WebP encoder.
// No network resources or reference pixels. All dimensions below are at one CSS pixel per sample.
import {writeFileSync} from 'node:fs';
import {connectCdp, SHARED_DEBUG_PORT} from './lib/plate-env.mjs';

function makeSheets() {
  let seed = 1225;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32;
  const signed = () => rand() * 2 - 1;
  const normal = () => signed() + signed() + signed();
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const w = canvas.width = 576, h = canvas.height = 448;
  const pulp = new Float32Array(w * h);
  // Broad, uneven pools of pulp down to the flocs caught between the screen ribs.
  // Wrap the lattice and every fibre through both seams.
  for (const [cols, rows, depth] of [[5,6,13],[11,16,17],[25,38,19],[53,84,18],[112,160,15],[256,320,12]]) {
    const grid = Float32Array.from({length:cols * rows}, normal);
    const at = (x, y) => grid[x % cols + y % rows * cols];
    const mix = (a, b, t) => a + (b - a) * t * t * (3 - 2 * t);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x * cols / w, v = y * rows / h, i = Math.floor(u), j = Math.floor(v);
      pulp[x + y * w] += depth * mix(mix(at(i,j), at(i+1,j), u-i), mix(at(i,j+1), at(i+1,j+1), u-i), v-j);
    }
  }
  const tau = Math.PI * 2;
  // A bundle frays into thinner, slightly wandering strands towards both tips.
  function fibre(length, radius, value, direction) {
    const sx = rand() * w, sy = rand() * h, bend = signed() * .55, phase = rand() * tau;
    const dx = Math.cos(direction), dy = Math.sin(direction);
    for (let s = 0; s < length; s += .5) {
      const t = s / length, taper = Math.sin(t * Math.PI) ** .55;
      const curve = bend * s * (1 - t) + radius * Math.sin(phase + t * 8) + signed() * .28;
      const x = sx + dx * s - dy * curve, y = sy + dy * s + dx * curve;
      const r = radius * taper + .55, weight = value * taper * (.5 + signed() * .18);
      for (let j = Math.ceil(y-r); j <= y+r; j++) for (let i = Math.ceil(x-r); i <= x+r; i++) {
        const falloff = 1 - ((x-i)**2 + (y-j)**2) / (r*r);
        if (falloff > 0) pulp[(i+w)%w + (j+h)%h*w] += falloff * weight;
      }
    }
  }
  const area = w * h;
  for (let i = 0; i < area / 10; i++) fibre(3 + rand()*13, .36, signed()*65, rand()*tau);
  for (let i = 0; i < area / 155; i++) fibre(10 + rand()*28, .54, signed()*70, normal()*.9);
  for (let i = 0; i < area / 3200; i++) fibre(18 + rand()*54, .46 + rand()*.68, rand()<.7 ? 92 : -71, normal()*.49);
  const image = g.createImageData(w, h);
  for (let i = 0; i < area; i++) {
    const x = i % w, y = Math.floor(i / w);
    const ribs = Math.sin(tau * (y/4 + .15*Math.sin(tau*x/w))) * 7 + (x%36 === 0 ? 12 : 0);
    const v = 126 + pulp[i] + ribs + normal()*10;
    image.data.set([v,v,v,255], i*4);
  }
  g.putImageData(image, 0, 0);
  const encode = quality => canvas.toDataURL('image/webp', quality).split(',')[1];
  const kozo = encode(.22);

  // Two banks of sunago. Leave the middle and the final edge clear for type.
  const width = canvas.width = 720, height = canvas.height = 140;
  const gold = ['#b2781b','#e2ab3e','#cf9020','#ffe59b','#fff8cb'];
  const silver = ['#847e71','#adc1c6','#e5e3d9','#fffdf3'];
  const pick = palette => palette[Math.floor(rand()*palette.length)];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2430; i++) {
      const u = Math.abs(normal()) * .19;
      const x = width * (side < 0 ? u : 1-u);
      const y = height * (.26 + .21*Math.sin(9*u + side) + .16*normal() + .25*u);
      const palette = rand() < .28 ? silver : gold;
      const strip = i % 40 === 0, cut = i % 13 === 0;
      const size = strip ? 7 + rand()*18 : cut ? 2 + rand()**3*8 : .65 + rand()*1.5;
      const thick = strip ? 1 : size * (.65 + rand()*.5);
      g.save();
      g.translate(x,y); g.rotate(signed()*Math.PI);
      g.globalAlpha = Math.min(1, Math.max(0, 1.55 - u*3.2) * (1-y/height) * (.52+rand()*.66));
      g.fillStyle = pick(palette);
      g.fillRect(0,0,size,thick);
      if (cut || strip) {
        g.fillStyle = pick(palette);
        g.fillRect(0,0,size,thick*.27);
        g.fillStyle = pick(palette);
        g.fillRect(0,0,size*.23,thick);
      }
      g.restore();
    }
  }
  return {kozo, foil:encode(.62)};
}

const {evalJs, send, ws} = await connectCdp(SHARED_DEBUG_PORT, {throwOnException:true});
try {
  const sheets = await evalJs('(' + makeSheets + ')()');
  const files = Object.entries(sheets).map(([name, src]) => ({name, bytes:Buffer.from(src, 'base64')}));
  const budget = 150_000;
  if (files.reduce((sum, {bytes}) => sum + bytes.length, 0) > budget) throw Error('Paper exceeds 150 KB');
  for (const {name, bytes} of files) {
    console.log(name, bytes.length);
    writeFileSync(new URL('../public/washi-' + name + '.webp', import.meta.url), bytes);
  }
} finally {
  await send('Page.close');
  ws.close();
}
