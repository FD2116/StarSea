import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';

export default function Voice({ light = false, duration = 32 }: { light?: boolean; duration?: number }) {
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setElapsed(value => Math.min(duration, value + .25)), 250);
    return () => window.clearInterval(timer);
  }, [playing, duration]);
  useEffect(() => { if (elapsed >= duration) { setPlaying(false); setElapsed(0); } }, [elapsed, duration]);
  const seconds = playing ? Math.floor(elapsed) : duration;
  return <div className={`voice ${light ? 'light' : ''}`}><button type="button" className="voice-play" aria-label={playing ? '暫停語音示範' : '播放語音示範'} onClick={() => setPlaying(value => !value)}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button><div className={`waveform ${playing ? 'playing' : ''}`} aria-hidden="true">{Array.from({ length: 37 }, (_, i) => <i key={i} className={i < elapsed / duration * 37 ? 'played' : ''} style={{ height: `${7 + ((i * 13 + 7) % 25)}px`, animationDelay: `${i * 35}ms` }} />)}</div><span className="voice-duration">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span></div>;
}
