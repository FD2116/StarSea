import { useCallback, useEffect, useRef, useState } from 'react';
import { maxSeconds, minSamples, sampleRate, wavHeader } from '../shared/media';

type Take = { stream?: MediaStream; recorder?: MediaRecorder; timer?: number };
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
  for (let i = 0; i < samples; i++) {
    let level = 0;
    for (const channel of channels) level += channel[i];
    const value = Math.max(-1,Math.min(1,level / channels.length));
    pcm.setInt16(i*2,Math.round(value * 32767),true);
  }
  return new Blob([wavHeader(samples),buffer],{type:'audio/wav'});
}

function release(take: Take) {
  window.clearInterval(take.timer);
  if (take.recorder?.state === 'recording') take.recorder.stop();
  take.stream?.getTracks().forEach(track => track.stop());
}

export function useVoice(onSave: (file:Blob) => void, onError:(message:string) => void) {
  const active = useRef<Take>();
  const [phase,setPhase] = useState<Phase>('idle');
  const [seconds,setSeconds] = useState(0);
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

  async function start() {
    if (active.current) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder || !window.OfflineAudioContext) {
      onError('目前瀏覽器無法錄音。請使用支援錄音的瀏覽器與本機或 HTTPS 網址。');
      return;
    }
    const take: Take = {};
    active.current = take;
    onError('');
    setPhase('requesting');
    setSeconds(0);
    try {
      take.stream = await navigator.mediaDevices.getUserMedia({audio:{ channelCount:1 }});
      if (active.current !== take) { release(take); return; }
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
          if (active.current === take) onSave(voice);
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
        const elapsed = Math.floor((performance.now() - startTime) / 1000);
        setSeconds(elapsed);
        if (elapsed >= maxSeconds) stop();
      },200);
    } catch (error) {
      if (active.current !== take) return;
      cancel();
      onError(error instanceof DOMException && error.name === 'NotAllowedError'
        ? '尚未允許錄音。請在瀏覽器的網站設定中允許麥克風，再試一次。'
        : '無法啟用麥克風，請確認裝置已連接且可使用。');
    }
  }
  return { phase, seconds, start, stop, cancel };
}
