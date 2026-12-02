// Render three gentle timer chimes without external audio dependencies.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const rate = 44100;
const duration = 5.2;
const output = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sounds');
mkdirSync(output, { recursive: true });

function render(name, notes, partials, decay, echoes) {
  const samples = new Float64Array(Math.round(rate * duration));
  for (const [start, frequency, volume] of notes) {
    const begin = Math.round(start * rate);
    const length = Math.min(samples.length - begin, Math.round(4.7 * rate));
    for (let index = 0; index < length; index++) {
      const seconds = index / rate;
      const envelope = (1 - Math.exp(-seconds * 90)) * Math.exp(-seconds / decay);
      let value = 0;
      for (const [ratio, weight] of partials) {
        value += weight * Math.sin(2 * Math.PI * frequency * ratio * seconds) * Math.exp(-seconds * (ratio - 1) * 0.32);
      }
      samples[begin + index] += volume * envelope * value;
    }
  }

  const dry = samples.slice();
  for (const [delay, strength] of echoes) {
    const offset = Math.round(delay * rate);
    for (let index = offset; index < samples.length; index++) samples[index] += dry[index - offset] * strength;
  }

  let peak = 1;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  const pcm = Buffer.alloc(44 + samples.length * 2);
  pcm.write('RIFF', 0);
  pcm.writeUInt32LE(pcm.length - 8, 4);
  pcm.write('WAVEfmt ', 8);
  pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20);
  pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(rate, 24);
  pcm.writeUInt32LE(rate * 2, 28);
  pcm.writeUInt16LE(2, 32);
  pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36);
  pcm.writeUInt32LE(samples.length * 2, 40);
  const fade = Math.round(0.25 * rate);
  for (let index = 0; index < samples.length; index++) {
    const tail = Math.min(1, (samples.length - index) / fade);
    const value = Math.max(-1, Math.min(1, samples[index] * 0.65 / peak * tail));
    pcm.writeInt16LE(Math.round(value * 32767), 44 + index * 2);
  }
  writeFileSync(join(output, name), pcm);
}

render('focus-chime-01-soft-bells.wav',
  [[0.15, 523.25, 0.58], [1.32, 659.25, 0.5], [2.42, 523.25, 0.28]],
  [[1, 1], [2, 0.22], [3.01, 0.08]], 1.15, [[0.18, 0.12], [0.37, 0.08]]);

render('focus-chime-02-music-box.wav',
  [[0.12, 523.25, 0.45], [0.64, 659.25, 0.42], [1.16, 783.99, 0.43], [1.82, 1046.5, 0.5], [2.58, 783.99, 0.24]],
  [[1, 1], [2, 0.35], [4, 0.1]], 0.82, [[0.14, 0.10], [0.29, 0.07]]);

render('focus-chime-03-class-bell.wav',
  [[0.14, 392, 0.46], [0.87, 523.25, 0.48], [1.62, 587.33, 0.42], [2.41, 783.99, 0.56]],
  [[1, 1], [2.02, 0.18], [2.99, 0.07]], 1.35, [[0.22, 0.13], [0.44, 0.08]]);
