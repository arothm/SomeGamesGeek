import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import NotFound from './pages/NotFound';
import Landing from './pages/Landing';

const aoe3 = () => import('./games/aoe3de/pages');
const Hub = lazy(() => aoe3().then((m) => ({ default: m.Hub })));
const CivList = lazy(() => aoe3().then((m) => ({ default: m.CivList })));
const CivPage = lazy(() => aoe3().then((m) => ({ default: m.CivPage })));
const UnitsPage = lazy(() => aoe3().then((m) => ({ default: m.UnitsList })));
const UnitPage = lazy(() => aoe3().then((m) => ({ default: m.UnitPage })));
const MatchupPage = lazy(() => aoe3().then((m) => ({ default: m.Matchup })));
const aoe2 = () => import('./games/aoe2de/pages');
const A2Hub = lazy(() => aoe2().then((m) => ({ default: m.Hub })));
const A2Civs = lazy(() => aoe2().then((m) => ({ default: m.CivList })));
const A2Civ = lazy(() => aoe2().then((m) => ({ default: m.CivPage })));
const A2Units = lazy(() => aoe2().then((m) => ({ default: m.UnitsList })));
const A2Unit = lazy(() => aoe2().then((m) => ({ default: m.UnitPage })));
const A2Matchup = lazy(() => aoe2().then((m) => ({ default: m.Matchup })));
const lol = () => import('./games/lol/pages');
const LolHub = lazy(() => lol().then((m) => ({ default: m.Hub })));
const LolChampions = lazy(() => lol().then((m) => ({ default: m.Champions })));
const LolChampion = lazy(() => lol().then((m) => ({ default: m.ChampionPage })));
const LolItems = lazy(() => lol().then((m) => ({ default: m.Items })));
const LolRunes = lazy(() => lol().then((m) => ({ default: m.Runes })));
const LolMatchup = lazy(() => lol().then((m) => ({ default: m.Matchup })));
const LolNotFound = lazy(() => lol().then((m) => ({ default: m.NotFound })));
const aoe4 = () => import('./games/aoe4/pages');
const A4Hub = lazy(() => aoe4().then((m) => ({ default: m.Hub })));
const A4Civs = lazy(() => aoe4().then((m) => ({ default: m.CivList })));
const A4Civ = lazy(() => aoe4().then((m) => ({ default: m.CivPage })));
const A4Units = lazy(() => aoe4().then((m) => ({ default: m.UnitsList })));
const A4Unit = lazy(() => aoe4().then((m) => ({ default: m.UnitPage })));
const A4Matchup = lazy(() => aoe4().then((m) => ({ default: m.Matchup })));
const wildrift = () => import('./games/wildrift/pages');
const WrHub = lazy(() => wildrift().then((m) => ({ default: m.Hub })));
const WrChampions = lazy(() => wildrift().then((m) => ({ default: m.Champions })));
const WrChampion = lazy(() => wildrift().then((m) => ({ default: m.ChampionPage })));
const WrItems = lazy(() => wildrift().then((m) => ({ default: m.Items })));
const WrRunes = lazy(() => wildrift().then((m) => ({ default: m.Runes })));
const WrCounters = lazy(() => wildrift().then((m) => ({ default: m.Counters })));
const WrMatchup = lazy(() => import('./games/wildrift/matchup').then((m) => ({ default: m.MatchupPage })));
const WrNotFound = lazy(() => wildrift().then((m) => ({ default: m.NotFound })));
const forgemaster = () => import('./games/forgemaster/pages');
const fmBuild = () => import('./games/forgemaster/build');
const FmHub = lazy(() => forgemaster().then((m) => ({ default: m.Hub })));
const FmItems = lazy(() => forgemaster().then((m) => ({ default: m.Items })));
const FmPets = lazy(() => forgemaster().then((m) => ({ default: m.Pets })));
const FmMounts = lazy(() => forgemaster().then((m) => ({ default: m.Mounts })));
const FmSkills = lazy(() => forgemaster().then((m) => ({ default: m.Skills })));
const FmNotFound = lazy(() => forgemaster().then((m) => ({ default: m.NotFound })));
const FmPvp = lazy(() => import('./games/forgemaster/pvp').then((m) => ({ default: m.PvpPage })));
const FmMyBuild = lazy(() => fmBuild().then((m) => ({ default: m.MyBuildPage })));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const PricingPage = lazy(() => import('./pages/legal/LegalPages').then((m) => ({ default: m.PricingPage })));
const TermsPage = lazy(() => import('./pages/legal/LegalPages').then((m) => ({ default: m.TermsPage })));
const PrivacyPage = lazy(() => import('./pages/legal/LegalPages').then((m) => ({ default: m.PrivacyPage })));
const RefundsPage = lazy(() => import('./pages/legal/LegalPages').then((m) => ({ default: m.RefundsPage })));
const FeedbackInbox = lazy(() => import('./pages/FeedbackInbox'));

export default function App() {
  return (
    <Layout>
      <Suspense fallback={<div className="loading">Loading…</div>}>
        <Routes>
          {/* No landing page: the header's game menu switches games, and "/" opens the last one used. */}
          <Route path="/" element={<Landing />} />
          <Route path="/aoe3de" element={<Hub />} />
          <Route path="/aoe3de/civs" element={<CivList />} />
          <Route path="/aoe3de/civs/:id" element={<CivPage />} />
          <Route path="/aoe3de/units" element={<UnitsPage />} />
          <Route path="/aoe3de/units/:id" element={<UnitPage />} />
          <Route path="/aoe3de/1v1" element={<MatchupPage />} />
          <Route path="/aoe2de" element={<A2Hub />} />
          <Route path="/aoe2de/civs" element={<A2Civs />} />
          <Route path="/aoe2de/civs/:id" element={<A2Civ />} />
          <Route path="/aoe2de/units" element={<A2Units />} />
          <Route path="/aoe2de/units/:id" element={<A2Unit />} />
          <Route path="/aoe2de/1v1" element={<A2Matchup />} />
          <Route path="/lol" element={<LolHub />} />
          <Route path="/lol/champions" element={<LolChampions />} />
          <Route path="/lol/champions/:id" element={<LolChampion />} />
          <Route path="/lol/items" element={<LolItems />} />
          <Route path="/lol/runes" element={<LolRunes />} />
          <Route path="/lol/1v1" element={<LolMatchup />} />
          <Route path="/lol/*" element={<LolNotFound />} />
          <Route path="/aoe4" element={<A4Hub />} />
          <Route path="/aoe4/civs" element={<A4Civs />} />
          <Route path="/aoe4/civs/:id" element={<A4Civ />} />
          <Route path="/aoe4/units" element={<A4Units />} />
          <Route path="/aoe4/units/:id" element={<A4Unit />} />
          <Route path="/aoe4/1v1" element={<A4Matchup />} />
          <Route path="/wildrift" element={<WrHub />} />
          <Route path="/wildrift/champions" element={<WrChampions />} />
          <Route path="/wildrift/champions/:id" element={<WrChampion />} />
          <Route path="/wildrift/items" element={<WrItems />} />
          <Route path="/wildrift/runes" element={<WrRunes />} />
          <Route path="/wildrift/1v1" element={<WrMatchup />} />
          <Route path="/wildrift/counters" element={<WrCounters />} />
          <Route path="/wildrift/*" element={<WrNotFound />} />
          <Route path="/forgemaster" element={<FmHub />} />
          <Route path="/forgemaster/items" element={<FmItems />} />
          <Route path="/forgemaster/pets" element={<FmPets />} />
          <Route path="/forgemaster/mounts" element={<FmMounts />} />
          <Route path="/forgemaster/skills" element={<FmSkills />} />
          <Route path="/forgemaster/build" element={<FmMyBuild />} />
          <Route path="/forgemaster/pvp" element={<FmPvp />} />
          {/* Build Compare became a tab of My Build. */}
          <Route path="/forgemaster/compare" element={<Navigate to="/forgemaster/build?tab=try" replace />} />
          <Route path="/forgemaster/*" element={<FmNotFound />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/refunds" element={<RefundsPage />} />
          <Route path="/admin/feedback" element={<FeedbackInbox />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
