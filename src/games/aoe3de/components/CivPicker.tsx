import Img from '../../../components/Img';
import { CIV_GROUPS, civs } from '../data';

interface Props {
  value?: string;
  onChange: (id: string) => void;
  disabledId?: string;
  label: string;
}

export default function CivPicker({ value, onChange, label }: Props) {
  return (
    <div className="civ-picker">
      <div className="civ-picker-label">{label}</div>
      {CIV_GROUPS.map((g) => (
        <div key={g} className="civ-picker-group">
          <div className="civ-picker-group-name">{g}</div>
          <div className="civ-picker-grid">
            {civs.filter((c) => c.group === g).map((c) => (
              <button
                key={c.id}
                type="button"
                className={`civ-chip ${value === c.id ? 'selected' : ''}`}
                onClick={() => onChange(c.id)}
                title={c.name}
              >
                <Img src={c.flag} alt={c.name} className="civ-chip-flag" />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
