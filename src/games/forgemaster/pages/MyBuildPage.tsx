import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAccount } from '../../../account/AccountContext';
import Members from '../../../account/Members';
import { computeStats, emptyBuild, type Build } from '../engine/build';
import { Hero } from '../components/Bits';
import { exampleBuild } from '../components/BuildParts';
import { GearSection, PetsSection, SkillsSection, SkinsMountSection, TechSection, TotalStatsSection } from '../components/BuildSections';
import { useMyBuild, type SyncStatus } from '../buildStore';

export default function MyBuildPage() {
  return (
    <div className="page">
      <Hero
        title="My Build"
        lead="Everything you have equipped, in one place: gear, skins and mount, skills, pets and tech tree bonuses. Build Compare tests new pieces against it."
      />
      <Members
        feature="My Build"
        perks={['Your whole build saved to your account, on every device.', 'Build Compare uses it, and one click equips a better piece.']}
      >
        <MyBuild />
      </Members>
    </div>
  );
}

/** Where the build is kept, and whether it is saved. */
export function SyncNote({ sync }: { sync: SyncStatus }) {
  const { user, available, openSignIn } = useAccount();
  if (!available) return <span className="fm-note">Saved in this browser.</span>;
  if (!user) {
    return (
      <span className="fm-note">
        Saved in this browser. <button className="link-btn" onClick={() => openSignIn('login', 'Sign in to keep your build on every device.')}>Sign in</button> to keep it on every device.
      </span>
    );
  }
  const text = sync.state === 'syncing' ? 'Saving…'
    : sync.state === 'saved' ? `Saved to ${user.username}${sync.at ? ` · ${new Date(sync.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`
    : sync.state === 'error' ? `Not saved online: ${sync.error}`
    : 'Saved in this browser.';
  return <span className={`fm-note fm-sync ${sync.state}`} role="status">{text}</span>;
}

function MyBuild() {
  const { build, sync, setBuild } = useMyBuild();
  const upd = (f: (b: Build) => void) => setBuild((b) => { const n = structuredClone(b); f(n); return n; });
  const stats = useMemo(() => computeStats(build), [build]);
  const p = { build, upd, stats };
  return (
    <>
      <div className="fm-build-bar">
        <SyncNote sync={sync} />
        <span className="hero-actions">
          <Link className="btn small-btn btn-primary" to="/forgemaster/compare">Try a new piece</Link>
          <button className="btn small-btn" onClick={() => { if (!Object.keys(build.gear).length || confirm('Replace your build with the example?')) setBuild(exampleBuild()); }}>Load an example</button>
          <button className="btn small-btn" onClick={() => { if (confirm('Clear your whole build?')) setBuild(emptyBuild()); }}>Clear</button>
        </span>
      </div>
      <p className="fm-note">Values are what your item, pet and mount screens show. Substats are in %.</p>
      <div className="fm-lab fm-mybuild">
        <div className="stack">
          <section className="panel"><GearSection {...p} /></section>
          <section className="panel"><SkinsMountSection {...p} /></section>
          <section className="panel"><SkillsSection {...p} /></section>
          <section className="panel"><PetsSection {...p} /></section>
          <section className="panel"><TechSection {...p} /></section>
        </div>
        <div className="sticky">
          <section className="panel"><TotalStatsSection {...p} /></section>
        </div>
      </div>
    </>
  );
}
