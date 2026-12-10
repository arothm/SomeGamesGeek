/** Line icons for the phone tab bars. A name starting with "/" is an image (the game's own icons). */
const PATHS: Record<string, string> = {
  home: 'M3 11 12 4l9 7v9h-6v-6H9v6H3z',
  flag: 'M5 21V4M5 4h12l-2 4 2 4H5',
  soldier: 'M12 3.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM5 21c0-4 3-7 7-7s7 3 7 7',
  swords: 'M5 19 19 5M14 5h5v5M5 5l5 5M14 14l5 5',
  helmet: 'M4 14a8 8 0 0 1 16 0v3h-5l-1 4h-4l-1-4H4zM12 6v8',
  bag: 'M6 8h12l-1 13H7zM9 8a3 3 0 0 1 6 0',
  rune: 'M12 3l7 9-7 9-7-9zM12 8v8',
  target: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 1v4M12 19v4M1 12h4M19 12h4',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
};

export default function TabIcon({ name }: { name: string }) {
  if (name.startsWith('/')) return <img src={name} alt="" className="tab-icon" />;
  return (
    <svg viewBox="0 0 24 24" className="tab-icon" aria-hidden="true">
      <path d={PATHS[name] ?? PATHS.home} />
    </svg>
  );
}
