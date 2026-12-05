import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="page narrow center">
      <h1>Page not found</h1>
      <p className="muted">That page wandered off the map.</p>
      <Link className="btn" to="/">Back to the start</Link>
    </div>
  );
}
