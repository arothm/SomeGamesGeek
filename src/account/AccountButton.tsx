import { Link } from 'react-router-dom';
import { useAccount } from './AccountContext';

/** Header corner: "Sign in", or the signed-in username linking to the account page. */
export default function AccountButton() {
  const { loading, available, user, openSignIn } = useAccount();
  if (loading || !available) return null;
  if (!user) return <button className="account-btn" onClick={() => openSignIn('login')}>Sign in</button>;
  return (
    <Link to="/account" className="account-btn" title="Your account">
      <span aria-hidden="true" className="account-dot">{user.username[0].toUpperCase()}</span>
      <span className="account-name">{user.username}</span>
      {user.member && <span className="account-member" title="Member">★</span>}
    </Link>
  );
}
