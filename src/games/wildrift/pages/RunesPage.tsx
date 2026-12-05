import Img from '../../../components/Img';
import { spells, RUNE_PATHS } from '../data';
import { runeRows } from '../engine/build';

const PATH_BLURB: Record<string, string> = {
  Keystone: 'The strongest effect — pick one.',
  Domination: 'Burst damage and target access.',
  Precision: 'Improved attacks and sustained damage.',
  Resolve: 'Durability and crowd control.',
  Inspiration: 'Creative tools and rule bending.',
};

export default function RunesPage() {
  return (
    <div className="page">
      <section className="hero compact">
        <div className="eyebrow">Wild Rift</div>
        <h1>Runes & summoner spells</h1>
        <p className="lead">
          A rune page is one keystone, three runes from a primary path (one per row) and one rune from a secondary path.
        </p>
      </section>
      <div className="wr-paths">
        {RUNE_PATHS.map((p) => (
          <section key={p} className={`panel wr-panel wr-path path-${p.toLowerCase()}`}>
            <h3>{p}</h3>
            <p className="muted small">{PATH_BLURB[p]}</p>
            {runeRows(p).map((row, k) => (
              <div key={k} className="wr-rune-row">
                {p !== 'Keystone' && <div className="wr-row-name">{row[0].slot}</div>}
                {row.map((r) => (
                  <div key={r.id} className="wr-rune-card">
                    <Img src={r.icon} alt={r.name} size={p === 'Keystone' ? 48 : 40} />
                    <div>
                      <strong>{r.name}</strong>
                      <p className="small muted">{r.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </section>
        ))}
      </div>
      <h2 className="section-title">Summoner spells</h2>
      <div className="wr-spell-grid">
        {spells.map((s) => (
          <div key={s.id} className="panel wr-panel wr-spell-card">
            <Img src={s.icon} alt={s.name} size={48} />
            <div>
              <strong>{s.name}</strong> {s.cooldown && <span className="tag">{s.cooldown}s</span>}
              <p className="small muted">{s.effect}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
