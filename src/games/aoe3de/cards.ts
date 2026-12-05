import cardsJson from './data/cards.json';
import type { Card } from './types';

export const cardsByCiv = cardsJson as unknown as Record<string, Card[]>;

/** Strip the "TEAM " prefix used on team cards. */
export const cardLabel = (name: string) => name.replace(/^TEAM\s+/, '');
export const isTeamCard = (c: Card) => /^TEAM\s/.test(c.name);
