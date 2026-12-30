import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAccount } from './AccountContext';

/** Shows its children to members (or to everyone while memberships are off), and an invitation to everyone else. */
export default function Members({ feature, children, perks }: { feature: string; children: ReactNode; perks?: string[] }) {
  const { loading, entitled, user, billing, openSignIn } = useAccount();
  if (loading) return <div className="loading">Loading…</div>;
  if (entitled) return <>{children}</>;
  return (
    <div className="panel members-gate">
      <p className="eyebrow">Members</p>
      <h2 style={{ marginTop: 0 }}>{feature} is for members</h2>
      <p className="lead">{billing.trialDays ? `Try it free for ${billing.trialDays} days, then` : 'Membership is'} {billing.price ?? 'paid every 6 months'}. It keeps this site running, and you can cancel any time.</p>
      {perks && <ul className="members-perks">{perks.map((p) => <li key={p}>{p}</li>)}</ul>}
      <div className="hero-actions">
        {user
          ? <Link to="/account" className="btn btn-primary">{billing.trialDays && !user.subscription ? `Start the ${billing.trialDays}-day free trial` : 'Become a member'}</Link>
          : <>
              <button className="btn btn-primary" onClick={() => openSignIn('signup', 'Create a free account first, then pick the membership.')}>Create an account</button>
              <button className="btn" onClick={() => openSignIn('login')}>Sign in</button>
            </>}
      </div>
    </div>
  );
}
