import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import NotFound from './pages/NotFound';

const Home = lazy(() => import('./pages/Home'));
const Hub = lazy(() => import('./games/aoe3de/pages/Hub'));
const CivList = lazy(() => import('./games/aoe3de/pages/CivList'));
const CivPage = lazy(() => import('./games/aoe3de/pages/CivPage'));
const UnitsPage = lazy(() => import('./games/aoe3de/pages/UnitsPage'));
const UnitPage = lazy(() => import('./games/aoe3de/pages/UnitPage'));
const MatchupPage = lazy(() => import('./games/aoe3de/pages/MatchupPage'));

export default function App() {
  return (
    <Layout>
      <Suspense fallback={<div className="loading">Loading…</div>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/aoe3de" element={<Hub />} />
          <Route path="/aoe3de/civs" element={<CivList />} />
          <Route path="/aoe3de/civs/:id" element={<CivPage />} />
          <Route path="/aoe3de/units" element={<UnitsPage />} />
          <Route path="/aoe3de/units/:id" element={<UnitPage />} />
          <Route path="/aoe3de/1v1" element={<MatchupPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}
