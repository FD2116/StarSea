import { useEffect, useRef, type ReactNode } from 'react';

type ArtistCardProps = {
  name: string;
  artistId: 'mio' | 'nagi' | 'yuzu';
  onOpen: () => void;
  children: ReactNode;
};

export default function ArtistCard({ name, artistId, onOpen, children }: ArtistCardProps) {
  const card = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const element = card.current;
    const stage = element?.querySelector('.artist-stage');
    if (!element || !stage) return;
    const touch = window.matchMedia('(hover: none) and (pointer: coarse)');
    let observer: IntersectionObserver | undefined;
    const observe = () => {
      observer?.disconnect();
      delete element.dataset.inView;
      if (!touch.matches || !('IntersectionObserver' in window)) return;
      observer = new IntersectionObserver(([entry]) => {
        element.dataset.inView = String(entry.isIntersecting && entry.intersectionRatio >= .6);
      }, { threshold: [0, .3, .6, 1], rootMargin: '-90px 0px -90px 0px' });
      observer.observe(stage);
    };
    observe();
    touch.addEventListener('change', observe);
    return () => { observer?.disconnect(); touch.removeEventListener('change', observe); };
  }, []);

  return <button ref={card} className="creator-card" data-artist={artistId} aria-label={`查看${name}的日常`} onClick={onOpen}>{children}</button>;
}
