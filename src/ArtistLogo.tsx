type ArtistLogoProps = { artistId: string };

/** Original SVG marks for the three fictional demonstration artists. */
export default function ArtistLogo({ artistId }: ArtistLogoProps) {
  return <svg className="artist-monogram" viewBox="0 0 64 64" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    {!['mio', 'nagi', 'yuzu'].includes(artistId) && <path d="m32 6 6 20 20 6-20 6-6 20-6-20-20-6 20-6Z" />}
    {artistId === 'mio' && <>
      <path d="M42 10a23 23 0 1 0 12 33A22 22 0 0 1 42 10Z" />
      <path d="m43 13 3.1 9.9L56 26l-9.9 3.1L43 39l-3.1-9.9L30 26l9.9-3.1L43 13Z" />
      <path d="M10 46c12 2 30-6 43-19" opacity=".45" />
      <circle cx="17" cy="48" r="2.2" fill="currentColor" stroke="none" />
    </>}
    {artistId === 'nagi' && <>
      <path d="m32 5 24 27-24 27L8 32 32 5Z" opacity=".5" />
      <path d="M21 43C14 29 24 19 44 18c1 20-9 32-23 25Z" />
      <path d="M18 49 39 23M25 40l-1-9m7 3 9 1" />
      <circle cx="32" cy="5" r="2" fill="currentColor" stroke="none" />
    </>}
    {artistId === 'yuzu' && <>
      <circle cx="32" cy="32" r="20" />
      <circle cx="32" cy="32" r="14.5" opacity=".4" />
      <path d="M32 12v40M12 32h40M18 18l28 28M18 46l28-28" />
      <path d="M32 2v4m30 26h-4M32 62v-4M2 32h4M11 11l3 3m39-3-3 3m3 39-3-3m-39 3 3-3" opacity=".65" />
      <circle cx="32" cy="32" r="3" fill="currentColor" stroke="none" />
    </>}
  </svg>;
}
