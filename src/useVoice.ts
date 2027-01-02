import { useCallback, useEffect, useRef, useState } from 'react';
import { maxSeconds, minSamples, sampleRate, wavHeader, waveform } from '../shared/media';

type Take = { stream?: MediaStream; recorder?: MediaRecorder; timer?: number; context?: AudioContext };
export type VoiceClip = { file:Blob; durationMs:number; peaks:number[] };
type Phase = 'idle' | 'requesting' | 'recording' | 'encoding';

// Decode the browser's native recorder format, resample, then write a single portable codec.
async function toWav(blob: Blob) {
  const decoder = new OfflineAudioContext(1,1,sampleRate);
  const audio = await decoder.decodeAudioData(await blob.arrayBuffer());
  const samples = Math.min(audio.length, maxSeconds * sampleRate);
  if (samples < minSamples) throw new Error('too short');
  const buffer = new ArrayBuffer(samples * 2);
  const pcm = new DataView(buffer);
  const channels = Array.from({length:audio.numberOfChannels},(_,i) => audio.getChannelData(i));
  let peak = 0;
  for (let i = 0; i < samples; i++) {
    let level = 0;
    for (const channel of channels) level += channel[i];
    const value = Math.max(-1,Math.min(1,level / channels.length));
    peak = Math.max(peak, Math.abs(value));
    pcm.setInt16(i*2,Math.round(value * 32767),true);
  }
  if (peak < 0.001) return null;
  // Bring up quiet speech without boosting background noise without bound.
  const gain = Math.min(6,0.85 / peak);
  if (gain > 1) for (let i=0; i<samples; i++) {
    pcm.setInt16(i*2,Math.round(pcm.getInt16(i*2,true)*gain),true);
  }
  const file = new Blob([wavHeader(samples),buffer],{type:'audio/wav'});
  return {file,durationMs:Math.round(samples * 1000 / sampleRate),peaks:waveform(pcm)};
}

function release(take: Take) {
  window.clearInterval(take.timer);
  if (take.context && take.context.state !== 'closed') void take.context.close().catch(() => {});
  take.context = undefined;
  if (take.recorder?.state === 'recording') take.recorder.stop();
  take.stream?.getTracks().forEach(track => track.stop());
}

export function useVoice(onSave: (clip:VoiceClip, test:boolean) => void, onError:(message:string) => void) {
  const active = useRef<Take>();
  const [phase,setPhase] = useState<Phase>('idle');
  const [seconds,setSeconds] = useState(0);
  const [levels,setLevels] = useState<number[]>([]);
  const [testing,setTesting] = useState(false);
  const discard = useCallback(() => {
    const take = active.current;
    active.current = undefined;
    if (take) release(take);
  },[]);
  const cancel = useCallback(() => {
    discard();
    setPhase('idle');
  },[discard]);
  useEffect(() => {
    window.addEventListener('pagehide',cancel);
    return () => { window.removeEventListener('pagehide',cancel); discard(); };
  },[discard,cancel]);

  function stop() {
    const take = active.current;
    if (take?.recorder?.state !== 'recording') return;
    setPhase('encoding');
    release(take);
  }

  async function start(test=false) {
    if (active.current) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || !window.OfflineAudioContext || !window.AudioContext) {
      onError('目前瀏覽器無法錄音。請使用支援錄音的瀏覽器與本機或 HTTPS 網址。');
      return;
    }
    const take: Take = {};
    active.current = take;
    onError('');
    setPhase('requesting');
    setSeconds(0);
    setTesting(test);
    setLevels(new Array<number>(48).fill(0));
    try {
      document.querySelectorAll<HTMLAudioElement>('.voice-player audio').forEach(el => el.pause());
      const context = take.context = new AudioContext();
      if (context.state === 'suspended') await context.resume();
      if (active.current !== take) return;
      take.stream = await navigator.mediaDevices.getUserMedia({
        audio:{channelCount:1,autoGainControl:true,echoCancellation:true,noiseSuppression:true},
      });
      if (active.current !== take) { release(take); return; }
      const source = context.createMediaStreamSource(take.stream);
      const meter = context.createAnalyser();
      meter.fftSize = 2048;
      source.connect(meter);
      const signal = new Float32Array(meter.fftSize);
      const recorder = take.recorder = new MediaRecorder(take.stream);
      const parts: Blob[] = [];
      recorder.ondataavailable = event => { if (event.data.size) parts.push(event.data); };
      recorder.onerror = () => {
        if (active.current !== take) return;
        cancel();
        onError('錄音中斷，請確認麥克風後再試。');
      };
      recorder.onstop = async () => {
        if (active.current !== take) return;
        release(take);
        setPhase('encoding');
        try {
          const voice = await toWav(new Blob(parts,{type:recorder.mimeType}));
          if (active.current === take) {
            if (voice) onSave(voice,test);
            else onError('沒有錄到聲音。請確認麥克風沒有靜音，並檢查輸入裝置。');
          }
        } catch {
          if (active.current === take) onError('錄音太短或無法讀取，請重新錄製。');
        } finally {
          if (active.current === take) cancel();
        }
      };
      recorder.start();
      const startTime = performance.now();
      setPhase('recording');
      take.timer = window.setInterval(() => {
        if (active.current !== take) return;
        meter.getFloatTimeDomainData(signal);
        let peak=0;
        for (const value of signal) peak = Math.max(Math.abs(value),peak);
        setLevels(values => [...values.slice(1),Math.round(Math.sqrt(peak)*100)]);
        const elapsed = Math.floor((performance.now() - startTime) / 1000);
        setSeconds(elapsed);
        if (elapsed >= (test ? 5 : maxSeconds)) stop();
      },60);
    } catch (error) {
      if (active.current !== take) return;
      cancel();
      onError(error instanceof DOMException && error.name === 'NotAllowedError'
        ? '尚未允許錄音。請在瀏覽器的網站設定中允許麥克風，再試一次。'
        : '無法啟用麥克風，請確認裝置已連接且可使用。');
    }
  }
  return { phase, seconds, levels, testing, start, stop, cancel };
}
