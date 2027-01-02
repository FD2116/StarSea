export const imageBytes = 8 * 1024 * 1024;
export const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
export const sampleRate = 16000;
export const maxSeconds = 60;
export const minSamples = sampleRate / 4;

export type Attachment =
  | { id: string; kind: 'image'; width: number; height: number }
  | { id: string; kind: 'voice'; durationMs: number; peaks?: number[] };

// 48 peak amplitudes from the actual mono PCM, in time order.
export function waveform(pcm: DataView) {
  const samples = pcm.byteLength / 2;
  const bins = new Array<number>(48).fill(0);
  for (let i=0; i<samples; i++) {
    const index = Math.floor(i*48/samples);
    bins[index] = Math.max(bins[index], Math.abs(pcm.getInt16(i*2,true)));
  }
  return bins.map(level => Math.round(100 * Math.sqrt(level / 32768)));
}

// The application accepts exactly one voice format, a 44-byte WAV header and 16-bit mono PCM.
export function wavHeader(samples: number) {
  const bytes = new Uint8Array(44);
  const view = new DataView(bytes.buffer);
  const tag = (offset: number, s: string) => bytes.set(new TextEncoder().encode(s), offset);
  tag(0, 'RIFF');
  view.setUint32(4, 36 + samples * 2, true);
  tag(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, samples * 2, true);
  return bytes;
}
