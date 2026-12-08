import { useState } from 'react';
import type { GameShell } from '../games/registry';

/** The game's own app icon, falling back to its text mark. */
export default function GameMark({ game, className }: { game: GameShell; className: string }) {
  const [failed, setFailed] = useState(false);
  if (game.icon && !failed) {
    return <img src={game.icon} alt="" className={`${className} game-mark-img`} onError={() => setFailed(true)} />;
  }
  return <span className={className} aria-hidden="true">{game.mark}</span>;
}
