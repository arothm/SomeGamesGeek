// Why a rune suits a champion: one line built from what the kit reader found (archetype, range, damage type,
// crowd control, dashes, healing). What the rune itself does is runeGist (build.ts); this is the "why this one".
import type { Rune } from '../types';
import type { Archetype, Kit } from './kit';

const is = (k: Kit, ...a: Archetype[]) => a.includes(k.archetype);
const first = (xs: { ability: { name: string } }[]) => xs[0]?.ability.name;
const assassin = (k: Kit) => is(k, 'assassin-ad', 'assassin-ap');
const fighter = (k: Kit) => is(k, 'juggernaut', 'diver', 'skirmisher', 'fighter-ap');
const mage = (k: Kit) => is(k, 'burst', 'artillery', 'battlemage');
const supportish = (k: Kit) => is(k, 'enchanter', 'catcher') || k.champ.roles.includes('Support');
const frontline = (k: Kit) => is(k, 'tank', 'juggernaut', 'catcher');
const cc = (k: Kit) => first(k.hardCC);
const dash = (k: Kit) => first(k.dashes);

type Fit = (k: Kit, n: string) => string;

const FIT: Record<string, Fit> = {
  Electrocute: (k, n) => assassin(k) ? `${n} jumps in, lands a full combo and gets out: three hits come in a second.`
    : `${n}'s abilities land close together, so the three hits come quickly.`,
  Aery: (k, n) => k.shields.length || k.sustain.length ? `${n} shields or heals allies often (${first(k.shields.length ? k.shields : k.sustain)}), and Aery strengthens each one.`
    : `${n} pokes from range, and Aery adds damage to every hit.`,
  'Phase Rush': (k, n) => `${n} wants to hit and then step away; the speed burst gets ${k.ranged ? 'back out of range' : 'out before the reply'}.`,
  Conqueror: (_k, n) => `${n} wins by staying in longer fights, where full stacks add damage and healing.`,
  'Fleet Footwork': (_k, n) => `${n} trades often in lane; the heal and speed keep you healthy between trades.`,
  Empowerment: (_k, n) => `${n} keeps attacking in extended trades, so every third hit lands often.`,
  'Grasp of the Undying': (_k, n) => `${n} trades in melee range often enough to proc it every few seconds, and grows tankier over the game.`,
  Aftershock: (k, n) => cc(k) ? `${n} starts fights with ${cc(k)}, which sets off the resistances right as the enemy hits back.`
    : `${n} goes in first, and the resistances help survive the reply.`,
  'Lethal Tempo': (_k, n) => `${n} deals most of the damage with basic attacks, and attack speed scales that.`,
  'First Strike': (_k, n) => `${n} can start trades on their own terms, turning the first hit into gold.`,
  'Glacial Augment': (k, n) => cc(k) ? `${n}'s ${cc(k)} sets off the slowing zones, so the target can't escape.` : `${n}'s attacks slow, so targets can't escape.`,
  'Ice Overlord': (k, n) => cc(k) ? `${n}'s ${cc(k)} leaves slowing zones that keep the enemy in the fight.` : `Keeps enemies near ${n} slowed.`,
  'Dark Harvest': (_k, n) => `${n} finishes off low-health champions, and each takedown makes the next one hit harder.`,
  Guardian: (_k, n) => `${n} plays next to an ally, so the shield protects you both in every fight.`,
  'Arcane Comet': (_k, n) => `${n} lands abilities from range, so comets fall on the enemy safely.`,
  Scorch: (_k, n) => `${n} pokes with abilities early, and each one burns for extra damage.`,
  'Sudden Impact': (k, n) => dash(k) ? `${n}'s ${dash(k)} sets off the penetration as you go in.` : `${n} has ways to reposition before damaging.`,
  'Empowered Attack': (_k, n) => `${n} opens with a basic attack after closing in.`,
  'Cheap Shot': (k, n) => cc(k) ? `${n}'s ${cc(k)} sets up the true damage.` : `${n}'s slows and crowd control set up the true damage.`,
  'Chain Assault': (_k, n) => `${n} weaves basic attacks between abilities.`,
  Tyrant: (_k, n) => `${n} commits to kills, and this helps finish them.`,
  Hubris: (_k, n) => `${n} snowballs from early takedowns.`,
  'Eyeball Collection': (_k, n) => `${n} gets takedowns, each adding permanent damage.`,
  'Relentless Hunter': (_k, n) => `${n} roams between lanes, and the speed gets you there sooner.`,
  'Zombie Ward': (_k, n) => `${n} clears enemy wards while roaming, and each one becomes yours.`,
  Brutal: (_k, n) => `${n} deals damage with basic attacks from the first level.`,
  Triumph: (_k, n) => `${n} is in the middle of fights, so a heal on every takedown keeps you alive for the next.`,
  'Battle Zeal': (_k, n) => `${n} stays in long fights, where abilities hit harder over time.`,
  'Gathering Storm': (_k, n) => `${n} gets stronger the longer the game lasts.`,
  'Absolute Focus': (_k, n) => `${n} deals damage from safety while still at high health.`,
  'Last Stand': (_k, n) => `${n} fights up close and often at low health, where this adds damage.`,
  'Cut Down': (_k, n) => `${n} fights tanks and high-health champions.`,
  'Coup de Grace': (_k, n) => `${n} finishes off champions who are already low.`,
  'Legend: Alacrity': (_k, n) => `${n} relies on basic attacks, and attack speed grows over the game.`,
  'Legend: Haste': (_k, n) => `${n} relies on ability cooldowns, so more haste means more casts.`,
  'Legend: Bloodline': (_k, n) => `${n} stays in fights and heals from damage.`,
  'Font of Life': (k, n) => cc(k) ? `${n}'s ${cc(k)} marks enemies, so the allies attacking them heal.` : `${n} marks enemies so allies heal while attacking them.`,
  'Courage of the Colossus': (k, n) => cc(k) ? `${n} uses ${cc(k)} to start fights, and each one gives a shield.` : `${n} gets a shield whenever crowd control lands.`,
  Unshakeable: (_k, n) => `${n} is in front taking hits, and resistances grow over the game.`,
  'Nullifying Orb': (_k, n) => `A safety shield for ${n} against magic burst.`,
  'Second Wind': (_k, n) => `${n} takes poke in lane and recovers it over time.`,
  'Bone Plating': (_k, n) => `${n} takes the enemy's burst in short trades, and this blunts it.`,
  Overgrowth: (_k, n) => `${n} spends the game near minions and monsters, so health keeps growing.`,
  Revitalize: (k, n) => k.shields.length || k.sustain.length ? `${n}'s ${first(k.shields.length ? k.shields : k.sustain)} heals or shields for more.` : `Stronger healing and shields for ${n}.`,
  Perseverance: (_k, n) => `${n} has to stand in the fight, so crowd control ends sooner.`,
  'Sweet Tooth': (_k, n) => `${n} uses Honeyfruit to stay in lane longer.`,
  Botanist: (_k, n) => `${n} uses plants to move around the map.`,
  Hexflash: (_k, n) => `${n} gets an extra short blink to start or escape fights.`,
  'Hextech Flashtraption': (_k, n) => `${n} gets an extra short blink to start or escape fights.`,
  'Item Crafting': (_k, n) => `${n} completes items without going back to base.`,
  Transcendence: (_k, n) => `${n} relies on ability cooldowns.`,
  "Future's Market": (_k, n) => `${n} reaches item power spikes sooner.`,
  Celerity: (_k, n) => `${n} relies on positioning and movement speed.`,
  'Axiom Arcanist': (_k, n) => `${n}'s ultimate decides fights, so a stronger and faster one matters most.`,
  'Ixtali Seedjar': (_k, n) => `${n} places plants where the fight is.`,
  'Nimbus Cloak': (_k, n) => `${n} gets speed after a summoner spell to chase or escape.`,
  Demolish: (_k, n) => `${n} pushes towers in side lanes.`,
  'Manaflow Band': (_k, n) => `${n} uses mana-hungry abilities, so extra mana keeps you casting.`,
};

/** Fallback by tree, when a rune isn't listed above. */
const BY_PATH: Record<Rune['path'], Fit> = {
  Keystone: (_k, n) => `${n}'s main fighting pattern fits this keystone.`,
  Domination: (_k, n) => `Adds damage when ${n} goes for a kill.`,
  Precision: (_k, n) => `Keeps ${n}'s damage up through longer fights.`,
  Resolve: (_k, n) => `Makes ${n} harder to kill.`,
  Inspiration: (_k, n) => `Utility that suits ${n}'s game plan.`,
};

/** One line on why this rune suits the champion. */
export function runeFit(r: Rune, k: Kit): string {
  const n = k.champ.name;
  const f = FIT[r.name] ?? BY_PATH[r.path];
  let s = f(k, n);
  // A note for the role, when it adds something.
  if (r.name === 'Guardian' && !supportish(k)) s = `${n} fights beside allies, and the shield protects you both.`;
  if (r.name === 'Bone Plating' && frontline(k)) s = `${n} is the one the enemy hits first, and this blunts their opening combo.`;
  if (r.name === 'Conqueror' && mage(k)) s = `${n} casts repeatedly in long fights, so stacks build quickly.`;
  if (r.name === 'Electrocute' && fighter(k)) s = `${n} lands a quick burst of hits when going in.`;
  return s;
}
