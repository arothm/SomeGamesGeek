// The build order and the rune page, shown on champion pages and in matchups.
import { runePathByName, type Lane } from './data';
import type { BuildPlan, RunePage } from './engine/build';
import { Img, ItemIcon, Panel, RuneIcon, Why, fmt } from './ui';

/** The items in buying order with the boots in their place, then why each one. */
export function BuildPath({ b, lane, title = 'Item order' }: { b: BuildPlan; lane: Lane; title?: string }) {
  const steps = b.items.map((p) => ({ p, boots: false }));
  steps.splice(b.bootsAfter, 0, { p: b.boots, boots: true });
  const gold = steps.reduce((s, x) => s + (x.p.value.upgradeOf != null ? 0 : x.p.value.cost), 0);
  const label = (i: number) => (steps[i].p.value.upgradeOf != null ? 'Quest upgrade' : steps[i].boots ? 'Boots' : undefined);
  return (
    <>
      <Panel title={title} aside={`${fmt(gold)} gold in all`} className="path-pan">
        <p className="idea"><b>{b.label}.</b> {b.idea}</p>
        <div className="path"><small>Start with</small><span className="path-row">{b.start.map((s) => <ItemIcon key={s.value.id} i={s.value} size={34} />)}</span></div>
        <ol className="path-main">{steps.map((s, i) => <li key={s.p.value.id} className={s.p.changed ? 'changed' : ''}><ItemIcon i={s.p.value} size={46} /><small>{i + 1}</small></li>)}</ol>
        <p className="fine">Worked out from the kit and the items, not from match statistics.</p>
      </Panel>
      <Panel title="Why these items" keep={false}>
        <ul className="whys">
          {b.start.slice(0, 1).map((s) => <Why key={s.value.id} p={s} icon={<ItemIcon i={s.value} size={38} />} tag="Start" />)}
          {steps.map((s, i) => <Why key={s.p.value.id} p={s.p} icon={<ItemIcon i={s.p.value} size={38} />} tag={label(i)} />)}
        </ul>
      </Panel>
      {lane === 'Mid' && <Panel title="Mid lane quest"><p>The mid lane quest upgrades your boots for free once it is done, so {b.boots.value.name} become better on their own.</p></Panel>}
    </>
  );
}

export function RunePagePanel({ r }: { r: RunePage }) {
  const tree = (name: string) => <span className="tree-h"><Img src={runePathByName.get(name)!.icon} alt="" size={22} eager /><b>{name}</b></span>;
  return (
    <>
      <Panel title="Runes" className="rpage">
        <div className="rpage-in">
          <div>{tree(r.primary)}<RuneIcon r={r.keystone.value} size={58} keystone /><span className="rpage-row">{r.first.map((x) => <RuneIcon key={x.value.id} r={x.value} size={38} />)}</span></div>
          <div>{tree(r.secondary)}<span className="rpage-row">{r.second.map((x) => <RuneIcon key={x.value.id} r={x.value} size={38} />)}</span>
            <ul className="shards">{r.shards.map((s, i) => <li key={i}><Img src={s.icon} alt="" size={22} eager /><span>{s.text}</span></li>)}</ul></div>
        </div>
      </Panel>
      <Panel title="Why these runes" keep={false}>
        <ul className="whys">{[r.keystone, ...r.first, ...r.second].map((x) => <Why key={x.value.id} p={x} icon={<span className="ri"><Img src={x.value.icon} alt="" size={34} eager /></span>} tag={x.value.keystone ? 'Keystone' : undefined} />)}</ul>
      </Panel>
    </>
  );
}
