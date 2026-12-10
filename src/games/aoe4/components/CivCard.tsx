import { Link } from 'react-router-dom';
import Img from '../../../components/Img';
import { civById, unitById } from '../data';
import type { Civ } from '../types';

/** A civilization card: crest on a navy field, focus, signature units and difficulty diamonds. */
export default function CivCard({ civ: c, units }: { civ: Civ; units?: boolean }) {
  return (
    <Link to={`/aoe4/civs/${c.id}`} className="a4-panel a4-civ rv-item">
      <span className="a4-fl"><Img src={c.flag} alt="" /></span>
      <span className="a4-civ-body">
        <h3>{c.name}</h3>
        {c.parent && <p>Variant of {civById.get(c.parent)?.name}</p>}
        <p>{c.focus}</p>
        {units && (
          <span className="a4-icon-row">
            {c.uniqueUnits.map((id) => unitById.get(id)).filter((u) => !!u).slice(0, 5).map((u) => (
              <Img key={u!.id} src={u!.icon} alt={u!.name} size={30} className="a4-icon" />
            ))}
          </span>
        )}
        {c.difficulty != null && (
          <span className="a4-diff" title={`Difficulty ${c.difficulty} of 3`}>
            Difficulty {[1, 2, 3].map((i) => <i key={i} className={i <= c.difficulty! ? 'f' : ''} />)}
          </span>
        )}
      </span>
    </Link>
  );
}
