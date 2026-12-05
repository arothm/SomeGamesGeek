export default function Bars({ value, max = 5 }: { value: number; max?: number }) {
  return (
    <span className="bars" aria-label={`${value} of ${max}`} title={`${value} / ${max}`}>
      {Array.from({ length: max }, (_, i) => <i key={i} className={i < value ? 'on' : ''} />)}
    </span>
  );
}
