import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { waveform } from '../shared/media';

export const clock = (seconds:number) => {
  const s = Math.max(0,Math.floor(seconds));
  return String(Math.floor(s/60)).padStart(2,'0') + ':' + String(s%60).padStart(2,'0');
};

export function Wave({ levels, progress=1 }: { levels:number[]; progress?:number }) {
  return <div className="signal-bars" aria-hidden="true">{levels.map((level,i) =>
    <i key={i} className={i/levels.length<progress?'lit':''} style={{height:Math.max(7,Math.min(level*1.35,100))+'%'}}/>
  )}</div>;
}

type Props = { url:string; label:string; durationMs:number; peaks?:number[] };

export default function VoicePlayer({ url, label, durationMs, peaks }: Props) {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing,setPlaying] = useState(false);
  const [error,setError] = useState(false);
  const [elapsed,setElapsed] = useState(0);
  const [rate,setRate] = useState(1);
  const [legacy,setLegacy] = useState<number[]>();
  const duration = durationMs/1000;
  const levels = peaks ?? legacy;

  useEffect(() => {
    const audio = ref.current!;
    const pause = () => audio.pause();
    window.addEventListener('pagehide',pause);
    return () => { pause(); window.removeEventListener('pagehide',pause); };
  },[url]);

  async function toggle() {
    const audio = ref.current!;
    if (!audio.paused) { audio.pause(); return; }
    document.querySelectorAll<HTMLAudioElement>('.voice-player audio').forEach(other => {
      if (other !== audio) other.pause();
    });
    try {
      if (error) {setError(false); audio.load();}
      audio.muted = false;
      audio.volume = 1;
      audio.playbackRate = rate;
      await audio.play();
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name==='AbortError')) setError(true);
      return;
    }
    // Legacy clips have no peaks in PostgreSQL. Only inspect a clip when the viewer plays it.
    if (!levels) {
      try {
        const response = await fetch(url,{cache:'no-store'});
        if (response.ok) setLegacy(waveform(new DataView(await response.arrayBuffer(),44)));
      } catch { /* playback still works with just the progress indicator */ }
    }
  }
  function changeRate() {
    const speed = rate===1 ? 1.5 : rate===1.5 ? 2 : 1;
    setRate(speed);
    ref.current!.playbackRate = speed;
  }
  const progress = Math.min(1,elapsed/duration);
  return <div className="voice-player" data-playing={playing}>
    <audio ref={ref} aria-label={label} src={url} preload="none" hidden
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
      onTimeUpdate={e => setElapsed(e.currentTarget.currentTime)}
      onEnded={() => { setPlaying(false);setElapsed(0); }} onError={() => {setError(true);setPlaying(false);}}/>
    <button className="voice-play" type="button" onClick={() => void toggle()}
      aria-label={(error?'重試':playing?'暫停':'播放')+label}>
      {error?<RotateCcw size={17}/>:playing?<Pause size={16} fill="currentColor"/>:<Play size={16} fill="currentColor"/>}
    </button>
    <div className="voice-center">
      <div className="voice-seek">
        {levels ? <Wave levels={levels} progress={progress}/> : <progress value={progress} max="1"/>}
        <input type="range" min="0" max={duration} step="0.01" value={Math.min(duration,elapsed)}
          aria-label={label+'播放位置'} aria-valuetext={clock(elapsed)+'，共 '+clock(duration)}
          onChange={e => {const value = Number(e.target.value);ref.current!.currentTime=value;setElapsed(value);}}/>
      </div>
      <small>{error ? '無法播放，點左側重試' : <>
        <span>{clock(elapsed)}</span><span>{duration<1?'不到 1 秒':clock(duration)}</span></>}</small>
    </div>
    <button type="button" className="voice-speed" aria-label={'播放速度 '+rate+' 倍'} title="切換播放速度"
      onClick={changeRate}>{rate}×</button>
  </div>;
}
