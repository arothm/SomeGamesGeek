// What to buy for each way of playing, and why. POOL lists the candidates in buying order with a starting score; `bonus` moves the score
// by what the champion's kit does, `against` by what the opponent does. build.ts turns the scores into a legal build.
import { type Item } from '../data';
import { isBurster, isTanky, list, type AbilityTraits, type Kit } from './kit';
import type { Lane } from '../data';

export type Style =
  | 'crit' | 'onhit' | 'caster-ad' | 'crit-fighter' | 'skirmisher' | 'bruiser' | 'lethality' | 'tank' | 'tank-support' | 'enchanter'
  | 'ap-burst' | 'ap-assassin' | 'ap-dot' | 'ap-poke' | 'ap-onhit' | 'ap-fighter';

export const has = (i: Item, ...keys: string[]) => i.stats.some((s) => keys.includes(s.key) && s.value > 0);
export const critOf = (i: Item) => (i.name === 'Yun Tal Wildarrows' ? 25 : i.stats.find((s) => s.key === 'crit')?.value ?? 0);
/** Mana, mana regeneration, or an effect that restores or spends it. */
export const needsMana = (i: Item) => has(i, 'mana', 'mp5') || !!i.group?.includes('Manaflow') || i.name === 'Essence Reaver';
export const ult = (k: Kit) => k.abilities.find((a) => a.ability.key === 'R')!;
const basics = (k: Kit) => k.abilities.filter((a) => a.ability.key !== 'R' && a.ability.key !== 'P');
const quick = (k: Kit) => basics(k).filter((a) => (a.cooldown ?? 99) <= 9);
/** Jhin's attack speed doesn't grow and he has to reload: attack speed items do little for him. */
export const noAttackSpeed = (k: Kit) => k.champ.id === 'jhin';
export const nameOr = (xs: AbilityTraits[], other: string) => xs[0]?.name ?? other;
/** An ultimate that powers up the champion's own basic attacks. */
const attackUltimate = (k: Kit) => {
  const r = ult(k);
  return (r.attackSpeed || r.onHit || /bonus attack (damage|range)/i.test(r.ability.description)) && /Self/.test(r.ability.affects ?? '');
};
const critsOn = (k: Kit) => k.abilities.find((a) => a.ability.key !== 'P' && /infinity edge/i.test(`${a.ability.description} ${a.ability.scaling.map((s) => s.text).join()}`));

type Row = [name: string, score: number];
export const POOL: Record<Style, Row[]> = {
  crit: [['Yun Tal Wildarrows', 6.3], ['The Collector', 4.6], ['Essence Reaver', 3.4], ['Stormrazor', 3.6], ['Fiendhunter Bolts', 3.6], ['Infinity Edge', 12], ['Navori Flickerblade', 3.6], ['Hexoptics C44', 4.2],
    ["Runaan's Hurricane", 3.8], ['Phantom Dancer', 3.4], ['Rapid Firecannon', 4.2], ["Lord Dominik's Regards", 8], ['Mortal Reminder', 2.5], ['Bloodthirster', 6], ['Immortal Shieldbow', 3.6], ['Guardian Angel', 4.4], ['Mercurial Scimitar', 1.5]],
  onhit: [['Blade of The Ruined King', 10], ['Kraken Slayer', 5.8], ["Guinsoo's Rageblade", 9], ['Statikk Shiv', 2.4], ["Runaan's Hurricane", 3.6], ['Terminus', 7.4], ["Wit's End", 4.4], ['Phantom Dancer', 2], ['Infinity Edge', 1],
    ["Jak'Sho, The Protean", 3], ['Guardian Angel', 4], ['Mercurial Scimitar', 1.5], ['Mortal Reminder', -1]],
  'caster-ad': [['Manamune', 4.4], ['Trinity Force', 6.6], ['Essence Reaver', 5.2], ['Spear of Shojin', 5.4], ['Infinity Edge', 3], ["Serylda's Grudge", 6], ['Rapid Firecannon', 2.5], ["Lord Dominik's Regards", 3], ['Black Cleaver', 3],
    ['Bloodthirster', 3.6], ['Guardian Angel', 4.2], ['Mortal Reminder', 2], ['Maw of Malmortius', 2]],
  'crit-fighter': [['Blade of The Ruined King', 5], ['Trinity Force', 0.8], ['Essence Reaver', 0], ['The Collector', 4.2], ['Kraken Slayer', 3], ['Phantom Dancer', 3.4], ['Infinity Edge', 12], ['Immortal Shieldbow', 6], ['Navori Flickerblade', 3], ["Lord Dominik's Regards", 5.4],
    ['Mortal Reminder', 2], ['Bloodthirster', 4.6], ["Death's Dance", 4.6], ['Guardian Angel', 4], ["Wit's End", 2], ['Maw of Malmortius', 1.5], ['Mercurial Scimitar', 1.5]],
  skirmisher: [['Blade of The Ruined King', 10], ['Trinity Force', 5.4], ['Kraken Slayer', 4], ["Guinsoo's Rageblade", 3.6], ['Titanic Hydra', 2.4], ['Stridebreaker', 3], ['Experimental Hexplate', 2.6], ['Sundered Sky', 4.2], ["Sterak's Gage", 5.6], ["Wit's End", 4.6], ['Terminus', 3],
    ["Death's Dance", 5.4], ["Jak'Sho, The Protean", 3.4], ['Guardian Angel', 3.6], ['Hullbreaker', 2.6], ['Chempunk Chainsword', 2], ['Spirit Visage', 1.6], ['Maw of Malmortius', 1.6], ["Randuin's Omen", 1]],
  bruiser: [['Trinity Force', 4.4], ['Eclipse', 3.8], ['Stridebreaker', 4], ['Black Cleaver', 7], ['Ravenous Hydra', 3], ['Titanic Hydra', 2.8], ['Iceborn Gauntlet', 2], ['Sundered Sky', 6], ['Spear of Shojin', 4.8], ['Hullbreaker', 2.6],
    ['Experimental Hexplate', 2.8], ["Overlord's Bloodmail", 2.4], ["Sterak's Gage", 7], ["Death's Dance", 6], ["Serylda's Grudge", 2], ['Endless Hunger', 3], ["Dead Man's Plate", 2.6], ['Spirit Visage', 1.2], ["Jak'Sho, The Protean", 2.8],
    ['Guardian Angel', 3.4], ['Chempunk Chainsword', 2.4], ['Maw of Malmortius', 2.4], ["Randuin's Omen", 1.4], ['Force of Nature', 1.2], ['Frozen Heart', 1]],
  lethality: [["Youmuu's Ghostblade", 5.6], ['Eclipse', 2.4], ['Hubris', 5.4], ['Voltaic Cyclosword', 4.8], ['Profane Hydra', 4.6], ['Bastionbreaker', 4.6], ['Umbral Glaive', 2.4], ['The Collector', 3], ['Axiom Arc', 4], ['Black Cleaver', 2.6],
    ["Serylda's Grudge", 8.4], ['Edge of Night', 5.6], ["Serpent's Fang", 2.6], ["Death's Dance", 2.4], ['Guardian Angel', 3.2], ['Maw of Malmortius', 2], ['Chempunk Chainsword', 1.4]],
  tank: [['Heartsteel', 4.6], ['Sunfire Aegis', 7], ['Hollow Radiance', 4], ['Iceborn Gauntlet', 3], ["Winter's Approach", 2.6], ['Titanic Hydra', 1.4], ['Unending Despair', 5.4], ['Kaenic Rookern', 5.8], ['Thornmail', 5.2], ["Jak'Sho, The Protean", 6.4],
    ['Spirit Visage', 4.6], ['Force of Nature', 4.8], ["Randuin's Omen", 4.8], ['Frozen Heart', 4], ["Dead Man's Plate", 4], ['Abyssal Mask', 3.4], ['Protoplasm Harness', 3], ["Warmog's Armor", 3]],
  'tank-support': [['Locket of the Iron Solari', 8], ["Zeke's Convergence", 6.6], ['Bandlepipes', 5.2], ["Knight's Vow", 6], ['Frozen Heart', 3.6], ['Thornmail', 4], ['Unending Despair', 3], ['Abyssal Mask', 3], ["Randuin's Omen", 3], ['Kaenic Rookern', 3],
    ['Force of Nature', 2.6], ['Protoplasm Harness', 2]],
  enchanter: [['Imperial Mandate', 3], ['Echoes of Helia', 4.6], ['Moonstone Renewer', 6], ['Ardent Censer', 4.6], ['Staff of Flowing Water', 5], ["Shurelya's Battlesong", 4], ['Redemption', 5.4], ["Mikael's Blessing", 4], ['Whispering Circlet', 3.4],
    ['Dawncore', 4.4], ['Locket of the Iron Solari', 2.4], ['Morellonomicon', 1.4]],
  'ap-burst': [['Rod of Ages', 1.6], ["Archangel's Staff", 1], ["Luden's Echo", 7.6], ['Malignance', 5], ['Blackfire Torch', 3], ['Hextech Rocketbelt', 2.4], ['Lich Bane', 2.6], ['Stormsurge', 4.8], ['Horizon Focus', 3], ['Cosmic Drive', 2.6], ['Shadowflame', 7.6],
    ["Zhonya's Hourglass", 6], ["Rabadon's Deathcap", 9], ["Liandry's Torment", 2], ["Banshee's Veil", 3.6], ['Void Staff', 7.2], ['Cryptbloom', 3], ['Morellonomicon', 2]],
  'ap-assassin': [["Luden's Echo", 2], ['Malignance', 2.4], ['Stormsurge', 6.4], ['Lich Bane', 6], ['Hextech Rocketbelt', 4.6], ['Shadowflame', 8], ["Zhonya's Hourglass", 7], ["Rabadon's Deathcap", 9], ["Banshee's Veil", 4], ['Void Staff', 6.8],
    ['Cryptbloom', 2.6], ['Riftmaker', 1.6], ['Morellonomicon', 1.8]],
  'ap-dot': [['Rod of Ages', 3], ["Archangel's Staff", 3.4], ['Blackfire Torch', 6.4], ['Malignance', 3], ["Liandry's Torment", 8.4], ["Rylai's Crystal Scepter", 5.4], ['Cosmic Drive', 3.6], ['Riftmaker', 2.8], ["Zhonya's Hourglass", 5.4],
    ['Horizon Focus', 1.6], ["Rabadon's Deathcap", 7.4], ["Bloodletter's Curse", 3], ['Morellonomicon', 3], ["Banshee's Veil", 2.8], ['Void Staff', 6.4], ['Cryptbloom', 4]],
  'ap-poke': [["Luden's Echo", 7], ['Blackfire Torch', 4.4], ['Malignance', 3.4], ['Horizon Focus', 6.4], ["Liandry's Torment", 4], ['Shadowflame', 7.4], ['Cosmic Drive', 2.6], ['Stormsurge', 3], ["Zhonya's Hourglass", 4], ["Rabadon's Deathcap", 8.6],
    ["Banshee's Veil", 3], ['Morellonomicon', 2.4], ['Void Staff', 7], ['Cryptbloom', 3.4]],
  'ap-onhit': [["Nashor's Tooth", 10], ['Lich Bane', 4], ['Dusk and Dawn', 4.6], ["Guinsoo's Rageblade", 2.6], ['Riftmaker', 5.6], ["Liandry's Torment", 4], ['Shadowflame', 4.8], ["Zhonya's Hourglass", 5.4], ["Rabadon's Deathcap", 8.4], ['Void Staff', 6.4],
    ["Banshee's Veil", 3], ['Cosmic Drive', 2.4], ["Rylai's Crystal Scepter", 2], ['Morellonomicon', 1.6]],
  'ap-fighter': [['Rod of Ages', 3.4], ['Blackfire Torch', 2.4], ['Hextech Rocketbelt', 2.6], ["Liandry's Torment", 7.4], ['Riftmaker', 8], ["Rylai's Crystal Scepter", 5], ['Cosmic Drive', 4.6], ["Zhonya's Hourglass", 6.4], ["Bloodletter's Curse", 3],
    ['Shadowflame', 2.6], ["Rabadon's Deathcap", 5.6], ['Void Staff', 4], ['Cryptbloom', 3], ['Morellonomicon', 2.4], ["Banshee's Veil", 2.8], ['Spirit Visage', 2], ['Hollow Radiance', 1], ["Jak'Sho, The Protean", 1.8], ['Abyssal Mask', 1.8], ['Thornmail', 0.5]],
};

/** How the kit moves an item's score, with the reason when the kit singles the item out. */
export function bonus(i: Item, k: Kit, lane: Lane): [score: number, why?: string] {
  const n = k.champ.name, r = ult(k), autos = k.autos, tags = k.champ.tags, rate = k.champ.ratings;
  const casts = k.champ.abilityReliance ?? 50, short = quick(k), dash = k.dashes.find((a) => a.ability.key !== 'R');
  const burst = k.archetype === 'assassin' || k.archetype === 'burst';
  switch (i.name) {
    // Critical strikes and on-hit
    case 'Infinity Edge': { const c = critsOn(k); return c ? [1, `${c.name} can strike critically too, and this makes it hit harder.`] : [0]; }
    case 'Essence Reaver': return casts >= 60 && k.abilities.some((a) => a.ability.key === 'Q' && a.onHit) ? [7, `${k.abilities.find((a) => a.ability.key === 'Q')!.name} counts as a hit, so it triggers the bonus damage and gives mana back.`] : short.length >= 2 && autos >= 0.3 && autos < 0.85 ? [2.6, `${n} casts often between attacks, which sets off its bonus hit and gives mana back.`] : [0];
    case 'Navori Flickerblade': return dash && (dash.cooldown ?? 0) >= 5 ? [2.4, `Attacks shorten basic cooldowns, so ${dash.name} comes back sooner.`] : [0];
    case 'Hexoptics C44': return k.range >= 600 ? [3.4, `Hits from far away deal more damage, and ${n} attacks from ${k.range} range.`] : [0];
    case 'Fiendhunter Bolts': return attackUltimate(k) ? [3.4, `${r.name} powers up ${n}'s attacks, and the first three after it strike critically.`] : [-1];
    case "Runaan's Hurricane": return k.onHits.some((a) => /expir\w+ upon attacking a new/i.test(a.ability.description)) ? [-3] : tags.includes('Hypercarry') ? [2.4, `${n}'s basic attacks also hit two more enemies in team fights.`] : [0];
    case 'Rapid Firecannon': return k.range <= 550 && !k.dashes.length ? [1.4, `${n} has no dash, so a charged attack with extra range starts fights more safely.`] : [0];
    case 'Phantom Dancer': return !k.ranged ? [1.4, `${n} gets attack speed and movement speed to stay on a target.`] : [noAttackSpeed(k) ? -5 : 0];
    case 'The Collector': return tags.includes('Hypercarry') ? [0] : k.execute ? [1.6, `${k.execute.name} hits low targets harder, and this finishes them.`] : tags.includes('Burst') ? [1.6] : [0];
    case 'Immortal Shieldbow': return rate.mobility >= 2 && k.range <= 550 ? [1.2, `${n} dashes into danger, and the shield comes when health runs low.`] : [0];
    case 'Bloodthirster': return autos >= 0.8 ? [0.6] : [0];
    case 'Yun Tal Wildarrows': case 'Stormrazor': return [noAttackSpeed(k) ? -6 : 0];
    case 'Kraken Slayer': return [k.percentHealth ? -0.6 : 0];
    case 'Statikk Shiv': return k.apShare > 0.45 ? [1.6] : [0];
    case "Guinsoo's Rageblade": return autos >= 0.9 && k.onHits.length ? [2, `At full stacks, ${n}'s attacks apply on-hit effects a second time.`] : [0];
    case 'Terminus': return k.percentHealth && k.ranged ? [0.8] : [0];
    case 'Blade of The Ruined King': return autos >= 0.8 ? [1.4, `${n} attacks often, and each hit takes a share of the target's current health.`] : autos < 0.5 ? [-4] : [0];
    // Attack damage
    case 'Manamune': return casts >= 40 && casts < 70 ? [5, `${n} casts constantly, which fills it up and turns mana into attack damage.`] : [-1.5];
    case 'Trinity Force': return autos >= 0.4 && short.length >= 2 ? [2.4, `${n} attacks between short cooldowns (${list(short.slice(0, 2).map((a) => a.name))}), and each cast empowers the next attack.`] : [0];
    case 'Spear of Shojin': return autos <= 0.6 ? [1.8, `${n}'s basic abilities come back faster and hit harder as a fight goes on.`] : [0];
    case "Serylda's Grudge": return k.poke && k.poke.reach >= 800 ? [0.8, `By now enemies have armor. This gets through it, and ${k.poke.name} slows low targets from range.`] : [0];
    case 'Titanic Hydra': return k.healthScaling ? [3, `${n}'s ${k.healthScaling.name} scales with health, and so does this.`] : [0];
    case "Overlord's Bloodmail": return k.healthScaling ? [2.8, `${n} wants health for ${k.healthScaling.name}, and this turns it into attack damage.`] : [0];
    case 'Experimental Hexplate': return attackUltimate(k) ? [2.6, `${r.name} opens ${n}'s fighting window, and this adds attack speed and movement speed to it.`] : [0];
    case 'Stridebreaker': return !k.dashes.length ? [3, `${n} has no dash, so its slow helps reach and hold a target.`] : [0];
    case "Dead Man's Plate": return !k.dashes.length ? [1.8, `${n} has no dash, so the movement speed helps reach the fight.`] : [0];
    case 'Eclipse': return k.dashes.length >= 2 ? [1.6, `${n} lands two hits quickly after ${k.dashes[0].name}, which gives damage and a shield.`] : [0];
    case 'Black Cleaver': return [0.6, `${n} hits several times in a fight, and each hit lowers the target's armor.`];
    case 'Ravenous Hydra': return tags.includes('AoE') || rate.mobility === 3 ? [1.4, `${n} hits several enemies at once, and all of it heals.`] : [0];
    case 'Sundered Sky': return rate.toughness >= 2 ? [0.6, `${n} trades up close, and the first hit on each champion heals.`] : [0];
    case 'Iceborn Gauntlet': return autos >= 0.55 ? [2.6, `${n} mixes abilities and attacks, so the slowing field appears often.`] : [0];
    case 'Hullbreaker': return autos >= 0.55 && tags.includes('Duelist') ? [1.4, `${n} wins duels in a side lane, and every fifth hit there deals heavy damage.`] : [0];
    case 'Endless Hunger': return casts >= 50 ? [0.8] : [0];
    case "Sterak's Gage": return rate.toughness >= 2 ? [0.6, `${n} stands in the middle of fights, and the shield comes when health runs low.`] : [0];
    case "Wit's End": case "Death's Dance": return [0];
    // Lethality
    case 'Umbral Glaive': return lane === 'Support' ? [4, `${n} clears enemy wards quickly, which matters most in this role.`] : [-1];
    case 'Hubris': return k.archetype === 'assassin' ? [0.8, `${n} picks off targets, and every takedown gives more attack damage.`] : [0];
    case 'Voltaic Cyclosword': return k.dashes.length >= 2 ? [2.2, `${list(k.dashes.slice(0, 2).map((a) => a.name))} keep ${n} moving, which charges the opening hit.`] : [0];
    case 'Profane Hydra': return !k.ranged ? [1.2, `${n} fights in melee range, where the cleave adds to the combo.`] : [-3];
    case 'Axiom Arc': return r.damaging && (r.cooldown ?? 999) <= 125 ? [1.4, `Takedowns bring ${r.name} back sooner.`] : [0];
    case "Youmuu's Ghostblade": return k.dashes.length <= 1 ? [1, `The speed helps ${n} reach a target${dash ? ` before using ${dash.name}` : ', as there is no basic dash in the kit'}.`] : [0];
    case 'Edge of Night': return !k.ranged ? [0.8, `${n} has to go in, and the spell shield blocks the first ability in the way.`] : [0];
    // Tanks
    case 'Heartsteel': return k.healthScaling ? [4, `${n}'s ${k.healthScaling.name} scales with health, and this keeps adding more.`] : [0];
    case "Warmog's Armor": return k.healthScaling ? [2, `${n} gains even more from health because of ${k.healthScaling.name}.`] : [0];
    case 'Thornmail': case "Jak'Sho, The Protean": return k.resistScaling ? [2.6, `${n}'s ${k.resistScaling.name} scales with resistances.`] : [0];
    case 'Spirit Visage': {
      const h = k.heals.filter((a) => a.ability.key !== 'P');
      return h.length ? [Math.min(3, 1.2 + h.length * 0.7), `${list(h.slice(0, 2).map((a) => a.name))} ${h.length > 1 ? 'heal' : 'heals'} ${n}, and this makes healing stronger.`] : [0];
    }
    case "Winter's Approach": return k.hardCC.length >= 2 ? [1.6, `${n} casts a lot, and the mana it stores becomes health.`] : [0];
    case 'Abyssal Mask': return k.damageType === 'magic' ? [1.2, `${n} deals magic damage up close, and enemies nearby take more of it.`] : [-3];
    case 'Unending Despair': return rate.mobility <= 2 ? [0.6] : [0];
    // Supports
    case "Zeke's Convergence": return r.hardCC.length || r.softCC.length ? [1, `${n} casts ${r.name} to start fights, and the storm slows everyone around.`] : [0];
    case 'Bandlepipes': return k.hardCC.length >= 2 ? [0.8, `${list(k.hardCC.slice(0, 2).map((a) => a.name))} set it off, giving allies attack speed.`] : [0];
    case 'Imperial Mandate': return k.hardCC.length ? [k.hardCC.length >= 2 ? 2.4 : 0.6, `${k.hardCC[0].name} marks enemies, so the whole team hits them harder.`] : [-3];
    case 'Echoes of Helia': return !k.helps.length ? [-6] : k.poke ? [2, `Damage from ${k.poke.name} is stored and turned into healing by ${k.helps[0].name}.`] : [0];
    case 'Moonstone Renewer': return k.helps.length ? [1, `${k.helps[0].name} also reaches a second ally.`] : [-6];
    case 'Ardent Censer': { const f = k.helps.find((a) => (a.cooldown ?? 99) <= 12); return f ? [1, `${f.name} is ready often, and it speeds up the ally's attacks.`] : [k.helps.length ? 0 : -6]; }
    case 'Staff of Flowing Water': return k.helps.length ? [0.4, `${k.helps[0].name} gives you and the ally ability power and haste.`] : [-6];
    case 'Dawncore': return k.helps.length >= 2 ? [1.2, `${list(k.helps.slice(0, 2).map((a) => a.name))} both gain from stronger heals and shields.`] : [k.helps.length ? -0.5 : -6];
    case 'Whispering Circlet': return [k.helps.length ? 0 : -20];
    case "Shurelya's Battlesong": return k.hardCC.some((a) => a.ability.key !== 'R') ? [1.2, `${n} can start a fight with ${k.hardCC[0].name}, and this brings the team along.`] : k.dashes.length ? [1.2] : [0];
    case 'Locket of the Iron Solari': return [isTanky(k) ? 0.6 : 0];
    // Mages
    case "Nashor's Tooth": return [1.5, `${n}'s attacks and abilities both scale with ability power, and this adds attack speed too.`];
    case 'Malignance': return r.damaging && (r.cooldown ?? 999) <= 125 ? [1.8, `${r.name} comes back sooner and lowers magic resist where it hits.`] : [0];
    case "Luden's Echo": return [0, k.poke ? `${k.poke.name} sets off extra damage, and ${n} needs the mana.` : undefined];
    case 'Blackfire Torch': return k.dot ? [1.4, `${k.dot.name} keeps the burn going on several enemies, which raises ability power.`] : [0];
    case 'Rod of Ages': return k.manaScaling ? [6.4, `${k.manaScaling.name} gets stronger with mana, and this keeps adding more.`] : k.range <= 550 && rate.toughness >= 2 ? [2, `${n} fights at short range, so health and mana that grow over time fit.`] : [0];
    case "Archangel's Staff": return k.manaScaling ? [5, `${k.manaScaling.name} gets stronger with mana, which this also turns into ability power.`] : k.archetype === 'battlemage' ? [2.4, `${n} casts constantly and needs mana, which this turns into ability power.`] : [0];
    case 'Lich Bane': return !k.ranged || autos >= 0.3 ? [1.6, `${n} attacks between abilities, and the first attack after each one hits much harder.`] : [0];
    case 'Hextech Rocketbelt': return !k.ranged || k.range <= 500 ? [1.4, `The dash brings ${n} into range for ${nameOr(k.hardCC, 'the combo')}.`] : [0];
    case 'Horizon Focus': return k.poke && k.poke.reach >= 900 ? [2.4, `${k.poke.name} reaches ${k.poke.reach} units, far enough to mark the target for 10% more damage.`] : [-1];
    case 'Stormsurge': return burst ? [0.8, `${n}'s combo takes a quarter of a target's health quickly, which sets off the lightning.`] : [0];
    case 'Shadowflame': return k.execute ? [0.8, `${k.execute.name} finishes low targets, and this makes damage on them critical.`] : [0];
    case "Zhonya's Hourglass": { const inn = k.dashes.find((a) => a.damaging); return inn ? [1, `${n} goes in with ${inn.name}, and stasis keeps you safe while cooldowns return.`] : [0]; }
    case "Rylai's Crystal Scepter": return k.dot ? [1, `${k.dot.name} hits again and again, so enemies stay slowed.`] : [0];
    case 'Cosmic Drive': return k.range <= 550 && k.dashes.length <= 1 ? [0.8, `${n} hits often, and each hit gives speed to keep the right distance.`] : [0];
    case "Bloodletter's Curse": return k.dot ? [0.6, `${k.dot.name} hits many times, which quickly lowers magic resist.`] : [0];
    case 'Dusk and Dawn': return short.length >= 2 && !k.ranged ? [1.4, `${n} attacks between short cooldowns, and each empowered attack hits twice and heals.`] : [0];
    case "Liandry's Torment": return k.dot ? [1.6, `${k.dot.name} deals damage over time, which keeps the burn going.`] : [0];
    case 'Riftmaker': return !k.ranged ? [1, `${n} stays in long fights up close, where its damage and healing build up.`] : [-1];
    default: return [0];
  }
}

/** What an item does for a champion when nothing in the kit singles it out. Written from the items' own stats and effects. */
const PLAIN: Record<string, (n: string) => string> = {
  'Infinity Edge': (n) => `The biggest boost to critical strikes, which carry ${n}'s basic attacks.`,
  'Yun Tal Wildarrows': (n) => `${n} attacks all the time, and every attack builds critical chance.`,
  'The Collector': (n) => `Critical chance and lethality early, and it finishes targets ${n} leaves almost dead.`,
  Stormrazor: (n) => `A charged attack that hits hard and speeds ${n} up at the start of a fight.`,
  "Lord Dominik's Regards": (n) => `By now enemies have armor, and ${n}'s physical damage has to get through it.`,
  'Mortal Reminder': (n) => `Armor penetration, and ${n}'s hits cut healing.`,
  Bloodthirster: (n) => `${n}'s attacks heal, and extra healing becomes a shield.`,
  'Guardian Angel': (n) => `Late fights are often lost when ${n} dies, so a second life is worth a slot.`,
  'Immortal Shieldbow': (n) => `Damage and critical chance, with a shield when ${n} drops low.`,
  'Mercurial Scimitar': (n) => `Lets ${n} remove crowd control on demand.`,
  'Rapid Firecannon': (n) => `Attack speed, and a charged attack that lets ${n} hit from a little further.`,
  'Phantom Dancer': (n) => `Attack speed and movement speed, so ${n} can keep hitting while moving.`,
  'Navori Flickerblade': (n) => `${n}'s attacks bring abilities back sooner.`,
  "Runaan's Hurricane": (n) => `${n}'s attacks also hit two enemies nearby.`,
  'Hexoptics C44': (n) => `Damage and critical chance, and more damage when ${n} hits from range.`,
  'Fiendhunter Bolts': () => 'A shorter ultimate cooldown and three critical hits after it.',
  'Blade of The Ruined King': (n) => `Hits take a share of the target's current health, which helps ${n} against anyone with a lot of it.`,
  'Kraken Slayer': (n) => `${n} attacks quickly, and every third hit deals bonus damage.`,
  "Guinsoo's Rageblade": (n) => `${n}'s attacks speed up during a fight and apply on-hit effects more often.`,
  Terminus: (n) => `Longer fights give ${n} resistances and penetration against both armor and magic resist.`,
  "Wit's End": (n) => `Attack speed and magic damage on hit, with magic resist and tenacity for ${n}.`,
  'Statikk Shiv': () => 'Attacks set off chain lightning, which clears waves quickly.',
  "Nashor's Tooth": (n) => `Attack speed and magic damage on every one of ${n}'s hits.`,
  Manamune: (n) => `${n}'s casts turn mana into attack damage.`,
  'Trinity Force': (n) => `Damage, attack speed, health and haste, and a stronger hit after each of ${n}'s abilities.`,
  'Essence Reaver': (n) => `A stronger hit after each of ${n}'s abilities, and mana back with it.`,
  'Spear of Shojin': (n) => `Haste for ${n}'s basic abilities, and more damage as they keep landing.`,
  "Serylda's Grudge": (n) => `By now enemies have armor, and ${n}'s abilities have to get through it.`,
  'Black Cleaver': (n) => `Health and haste, and ${n}'s hits lower the target's armor.`,
  'Umbral Glaive': () => 'Lethality that also finds and clears wards.',
  'Maw of Malmortius': (n) => `Magic resist and a shield against magic damage for ${n}.`,
  "Death's Dance": (n) => `${n} takes part of the damage over time instead of at once, and takedowns clear it.`,
  "Sterak's Gage": (n) => `Attack damage and tenacity, and a big shield when ${n} runs low.`,
  'Sundered Sky': (n) => `The first hit on each champion is a critical strike that heals ${n}.`,
  Stridebreaker: (n) => `Attack speed, and an area slow that helps ${n} stay on a target.`,
  'Titanic Hydra': (n) => `Health, and area damage that grows with it when ${n} fights several enemies.`,
  'Ravenous Hydra': (n) => `${n}'s attacks hit everyone around the target and heal.`,
  Eclipse: (n) => `Two quick hits give ${n} bonus damage and a shield.`,
  Hullbreaker: (n) => `${n}'s fifth hit in a row deals heavy damage, to turrets too.`,
  'Experimental Hexplate': () => 'A shorter ultimate cooldown and a burst of speed after casting it.',
  "Overlord's Bloodmail": () => 'Health that also gives attack damage.',
  'Endless Hunger': (n) => `Attack damage that also becomes haste, so ${n} casts more.`,
  'Chempunk Chainsword': (n) => `${n}'s physical damage cuts enemy healing.`,
  'Spirit Visage': (n) => `Magic resist, and all healing and shielding on ${n} gets stronger.`,
  'Iceborn Gauntlet': (n) => `Armor, and ${n}'s attacks after abilities slow everyone around.`,
  "Youmuu's Ghostblade": (n) => `Speed between fights helps ${n} find a target first.`,
  Hubris: (n) => `${n} gains attack damage with every takedown.`,
  'Voltaic Cyclosword': (n) => `${n}'s opening hit deals more damage and adds lethality.`,
  'Profane Hydra': (n) => `Lethality and haste, and ${n} can clear waves faster.`,
  Bastionbreaker: (n) => `${n}'s next ability adds true damage, and takedowns help break turrets.`,
  'Axiom Arc': (n) => `Haste, and takedowns bring ${n}'s ultimate back sooner.`,
  'Edge of Night': (n) => `A spell shield stops the first ability aimed at ${n}.`,
  "Serpent's Fang": (n) => `${n}'s damage breaks shields.`,
  Heartsteel: (n) => `Health that keeps growing while ${n} fights.`,
  'Sunfire Aegis': (n) => `${n} stands close to enemies, and everyone around burns.`,
  'Hollow Radiance': (n) => `Magic resist, and enemies around ${n} burn.`,
  "Winter's Approach": (n) => `Health that grows with ${n}'s mana.`,
  'Unending Despair': (n) => `${n} drains everyone nearby in long fights.`,
  'Kaenic Rookern': (n) => `The most magic resist of any item, and a magic shield before each fight for ${n}.`,
  Thornmail: (n) => `A lot of armor, and whoever attacks ${n} takes damage and heals less.`,
  "Jak'Sho, The Protean": (n) => `Armor and magic resist that grow while ${n} stays in the fight.`,
  'Force of Nature': (n) => `Magic resist and movement speed, so ${n} can walk up to mages.`,
  "Randuin's Omen": (n) => `Armor against critical strikes, and an area slow around ${n}.`,
  'Frozen Heart': (n) => `Armor and haste, and enemies around ${n} attack more slowly.`,
  "Dead Man's Plate": (n) => `Armor and movement speed, so ${n} gets to the fight sooner.`,
  'Abyssal Mask': (n) => `Enemies near ${n} take more magic damage from the whole team.`,
  'Protoplasm Harness': (n) => `A burst of health and healing when ${n} runs low.`,
  "Warmog's Armor": (n) => `${n} recovers between fights without going back to base.`,
  'Locket of the Iron Solari': (n) => `A shield for the whole team, cheap enough for ${n} on a support's gold.`,
  "Zeke's Convergence": (n) => `A storm around ${n} slows enemies after the ultimate.`,
  Bandlepipes: (n) => `${n}'s crowd control gives allies attack speed.`,
  "Knight's Vow": (n) => `${n} takes part of the damage aimed at the carry.`,
  Redemption: (n) => `An area heal ${n} can place from far away.`,
  'Imperial Mandate': (n) => `${n}'s crowd control marks enemies for more damage.`,
  'Echoes of Helia': (n) => `${n}'s damage is stored for the next heal or shield.`,
  'Moonstone Renewer': (n) => `${n}'s heals and shields reach a second ally.`,
  'Ardent Censer': (n) => `Allies ${n} heals or shields attack faster.`,
  'Staff of Flowing Water': (n) => `Allies ${n} heals or shields get ability power and haste.`,
  "Shurelya's Battlesong": () => 'Speeds up the whole team to start or leave a fight.',
  "Mikael's Blessing": (n) => `${n} can remove crowd control from an ally.`,
  'Whispering Circlet': (n) => `Mana that makes ${n}'s heals and shields stronger.`,
  Dawncore: (n) => `Turns ${n}'s mana regeneration into stronger heals and shields.`,
  Morellonomicon: (n) => `${n}'s magic damage cuts enemy healing.`,
  "Zhonya's Hourglass": (n) => `Ability power and armor, and 2.5 seconds of stasis when ${n} is in trouble.`,
  "Luden's Echo": (n) => `Mana and burst: ${n}'s abilities set off extra damage on several enemies.`,
  Malignance: (n) => `Haste for ${n}'s ultimate.`,
  'Rod of Ages': (n) => `Health, mana and ability power that grow for ten minutes, so ${n} buys it early.`,
  'Blackfire Torch': (n) => `${n}'s abilities burn, and each burning enemy raises ability power.`,
  'Hextech Rocketbelt': (n) => `A short dash that helps ${n} get in range.`,
  'Lich Bane': (n) => `${n}'s attack after each ability hits much harder.`,
  Stormsurge: (n) => `Magic penetration and speed, and a lightning strike after ${n}'s burst.`,
  'Horizon Focus': (n) => `More damage when ${n} hits from 600 units or further.`,
  'Cosmic Drive': (n) => `Haste, and ${n} speeds up with every hit.`,
  Shadowflame: (n) => `Magic penetration, and ${n}'s magic damage crits on targets below 40% health.`,
  "Rabadon's Deathcap": (n) => `Raises all of ${n}'s ability power by 30%, best once other items are in.`,
  "Banshee's Veil": (n) => `Magic resist, and a spell shield that stops the first ability aimed at ${n}.`,
  'Void Staff': (n) => `By now enemies have magic resist, and ${n}'s damage has to get through it.`,
  Cryptbloom: (n) => `Magic penetration, and takedowns heal ${n}'s team.`,
  "Liandry's Torment": (n) => `${n}'s abilities burn for a share of the target's health.`,
  Riftmaker: (n) => `${n}'s damage grows in long fights.`,
  "Archangel's Staff": (n) => `${n}'s casts add mana, which becomes ability power and later a shield.`,
  "Rylai's Crystal Scepter": (n) => `${n}'s abilities slow, so enemies can't walk away.`,
  "Bloodletter's Curse": (n) => `${n}'s repeated hits lower magic resist for the whole team.`,
  'Dusk and Dawn': (n) => `${n}'s attack after each ability hits twice and heals.`,
};
export const plain = (i: Item, k: Kit) => PLAIN[i.name]?.(k.champ.name) ?? `Gives ${list(i.stats.slice(0, 3).map((s) => s.label.toLowerCase()))}, which ${k.champ.name} uses.`;

/** Healing worth cutting: more than a small passive. */
export const bigHealer = (o: Kit) => {
  const active = o.heals.filter((a) => a.ability.key !== 'P');
  return active.length >= 2 || o.champ.tags.includes('Self Healing') || (active.length > 0 && o.champ.ratings.utility === 3);
};

/** How an opponent moves an item's score. */
export function against(i: Item, k: Kit, o: Kit | undefined): [score: number, why?: string] {
  if (!o) return [0];
  const e = o.champ.name;
  let s = 0, w: string | undefined, top = 0;
  const add = (v: number, t: string) => { s += v; if (v > top) { top = v; w = t; } };
  const squishy = !isTanky(k);
  const armor = has(i, 'armor'), mr = has(i, 'mr');
  if (i.traits.includes('antiheal') && bigHealer(o)) add(5.5, `${e} heals with ${list(o.heals.slice(0, 2).map((a) => a.name))}, and this cuts it.`);
  if (i.traits.includes('antishield') && o.shields.length >= 2) add(4.5, `${e} uses shields (${list(o.shields.slice(0, 2).map((a) => a.name))}), and this breaks them.`);
  if (o.damageType === 'physical' && armor) add(mr ? 0.8 : 1.9, `${e} deals physical damage, so armor pays off. ${plain(i, k)}`);
  if (o.damageType === 'magic' && mr) add(armor ? 0.8 : 1.9, `${e} deals magic damage, so magic resist pays off. ${plain(i, k)}`);
  if (o.damageType === 'physical' && mr && !armor) s -= 2.6;
  if (o.damageType === 'magic' && armor && !mr && !i.traits.includes('stasis') && !i.traits.includes('revive')) s -= 2.6;
  if (i.traits.includes('cleanse') && o.hardCC.length >= 2 && squishy && has(i, 'ad')) add(3.6, `${e} has ${list(o.hardCC.map((a) => a.name))}, and this removes most crowd control.`);
  if (i.traits.includes('spellshield') && isBurster(o) && squishy) add(1.4, `Blocks the first ability ${e} opens with.`);
  if (i.traits.includes('stasis') && isBurster(o) && squishy) add(1.4, `Stasis lets you sit out ${e}'s combo.`);
  if (i.name === "Randuin's Omen" && o.damageType === 'physical' && o.archetype === 'marksman') add(1.2, `${e} relies on basic attacks and critical strikes, and this blunts them.`);
  if (i.name === 'Frozen Heart' && o.autos >= 0.7) add(1.6, `${e} relies on basic attacks, and this slows them down.`);
  if (isTanky(o)) {
    if (['Black Cleaver', "Lord Dominik's Regards", "Serylda's Grudge"].includes(i.name)) add(1.6, `${e} stacks health and armor, and this gets through it.`);
    if (i.name === 'Blade of The Ruined King' || i.name === "Liandry's Torment") add(1.6, `${e} has a lot of health, and this deals more the more a target has.`);
    if (i.name === 'Void Staff' || i.name === "Bloodletter's Curse") add(1.6, `${e} buys resistances, and this keeps your damage useful.`);
  }
  return [s, w];
}
