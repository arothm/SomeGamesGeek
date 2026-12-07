import cardsJson from './data/cards.json';
import type { Card } from './types';

export const cardsByCiv = cardsJson as unknown as Record<string, Card[]>;

/** Strip the "TEAM " prefix used on team cards. */
export const cardLabel = (name: string) => name.replace(/^TEAM\s+/, '');
export const isTeamCard = (c: Card) => c.flags.includes('team') || /^TEAM\s/.test(c.name);

/** Tags shown on a card, following the wiki's Home City card legend (Template:HCCTypes). */
export const cardTags = (c: Card) => {
  const tags: { label: string; title: string }[] = [];
  if (isTeamCard(c)) tags.push({ label: 'Team', title: 'TEAM card: also affects your allies' });
  if (c.flags.includes('infinite')) tags.push({ label: '∞', title: 'Can be sent an unlimited number of times' });
  if (c.flags.includes('twice')) tags.push({ label: '×2', title: 'Can be sent twice' });
  if (c.flags.includes('fast')) tags.push({ label: 'Fast', title: 'Arrives fast (5 seconds)' });
  if (c.flags.includes('imperial-resend')) tags.push({ label: 'V', title: 'Can be sent a second time in the Imperial Age' });
  return tags;
};
