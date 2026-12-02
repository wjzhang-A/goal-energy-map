import { mkdir, writeFile } from 'node:fs/promises';

const rate = 44100;
const output = new URL('../public/sounds/', import.meta.url);
await mkdir(output, { recursive: true });

function render(name, length, voices, sweep = 0) {
  const samples = Math.ceil(length * rate);
  const data = Buffer.alloc(44 + samples * 2);
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24); data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(samples * 2, 40);
  let noise = 1;
  for (let i = 0; i < samples; i++) {
    const t = i / rate;
    let signal = 0;
    for (const [start, frequency, duration, strength, color = 0] of voices) {
      const age = t - start;
      if (age < 0 || age > duration) continue;
      const envelope = Math.min(1, age / 0.018) * Math.exp(-age * (color ? 2.5 : 3.7) / duration);
      const phase = 2 * Math.PI * frequency * age;
      signal += strength * envelope * (Math.sin(phase) + 0.22 * Math.sin(phase * 2) + (color ? 0.1 * Math.sin(phase * 3) : 0));
      const echoAge = age - 0.19;
      if (echoAge > 0) signal += strength * 0.16 * Math.exp(-echoAge * 4 / duration) * Math.sin(2 * Math.PI * frequency * echoAge);
    }
    if (sweep && t < 0.7) {
      noise = (noise * 1664525 + 1013904223) >>> 0;
      const n = (noise / 2147483648 - 1);
      const shape = Math.sin(Math.PI * t / 0.7) ** 2;
      signal += n * shape * sweep * (0.25 + t);
    }
    const fade = Math.min(1, (length - t) / 0.2);
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, signal * fade)) * 26000), 44 + i * 2);
  }
  return writeFile(new URL(name, output), data);
}

await Promise.all([
  render('draw-demo-crystal.wav', 2.4, [[0, 523.25, 1.4, 0.22], [0.13, 659.25, 1.4, 0.2], [0.26, 783.99, 1.5, 0.19], [0.42, 1046.5, 1.7, 0.22]]),
  render('draw-demo-starlight.wav', 2.6, [[0.42, 392, 1.2, 0.18], [0.56, 587.33, 1.2, 0.19], [0.7, 783.99, 1.4, 0.2], [0.88, 1174.66, 1.5, 0.2]], 0.12),
  render('draw-demo-triumph.wav', 2.8, [[0, 392, 0.7, 0.2, 1], [0.17, 523.25, 0.7, 0.19, 1], [0.34, 659.25, 0.7, 0.19, 1], [0.57, 783.99, 1.7, 0.2, 1], [0.57, 1046.5, 1.7, 0.17, 1]], 0.06),
]);
