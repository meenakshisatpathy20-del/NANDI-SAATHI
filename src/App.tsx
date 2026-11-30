import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import { isExtra, prepareLanguage, langStatus, loadLanguage, localize } from './lib/translate';
import { speak } from './lib/speech';
import { LANG_SOURCES } from './lib/langSources';
import { LANGUAGES } from '../shared/i18n/lang';
import { useStore } from './state/store';
import { useT } from './lib/i18n';
import { DoodleBg } from './components/Doodles';
import Home from './pages/Home';
import Onboarding from './pages/Onboarding';
import Landing from './pages/Landing';

const RoutePlayer = lazy(() => import('./pages/RoutePlayer'));
const CasePage = lazy(() => import('./pages/CasePage'));
const Cases = lazy(() => import('./pages/Cases'));
const AdviceCheck = lazy(() => import('./pages/AdviceCheck'));
const Practice = lazy(() => import('./pages/Practice'));
const DoseGuide = lazy(() => import('./pages/DoseGuide'));
const VetPortal = lazy(() => import('./pages/VetPortal'));
const Bharosa = lazy(() => import('./pages/Bharosa'));
const Settings = lazy(() => import('./pages/Settings'));
const Parchi = lazy(() => import('./pages/Parchi'));

export default function App() {
  const { data, update } = useStore();
  const { t } = useT();
  const loc = useLocation();
  const vetSide = loc.pathname.startsWith('/vet');
  const ui = data.profile.lang;
  useEffect(() => {
    if (isExtra(ui)) void prepareLanguage(ui, LANG_SOURCES);
  }, [ui]);
  /** Change language and say so in the new language, in its own voice. */
  const switchLang = (code: string) => {
    update((d) => ({ ...d, profile: { ...d.profile, lang: code } }));
    const line = { hi: 'अब से मैं आपकी भाषा में बोलूँगी।', en: 'From now on, I will speak in your language.' };
    const say = () => speak(code === 'en' ? line.en : isExtra(code) ? localize(code, line) : line.hi, code);
    if (isExtra(code)) void loadLanguage(code).then(say);
    else void say();
  };
  const fallback = !vetSide && isExtra(ui) && langStatus(ui).state === 'fallback';
  // While a language is being prepared for the first time, show that instead of flashing Hindi.
  // Never hold the farmer up for long: after 8 s the app shows (Hindi fills any gaps).
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    setWaited(false);
    const id = setTimeout(() => setWaited(true), 8000);
    return () => clearTimeout(id);
  }, [ui]);
  const preparing = !waited && !vetSide && data.onboarded && isExtra(ui) && langStatus(ui).state === 'loading' && !(langStatus(ui).count ?? 0);
  const needsOnboarding = !data.onboarded && !vetSide && !loc.pathname.startsWith('/bharosa') && loc.pathname !== '/onboarding' && loc.pathname !== '/welcome';

  return (
    <div className="app">
      <DoodleBg />
      <header className="topbar">
        <Link to={vetSide ? '/vet' : '/'} className="brand">
          <img src="/icon.svg" alt="" />
          <span>
            Nandi Saathi
            <small>{vetSide ? 'Vet portal · पशु चिकित्सक' : t('हाथ पशु पे, साथी आपके साथ', 'Hands on the animal, Saathi by your side')}</small>
          </span>
        </Link>
        <span className="spacer" />
        {vetSide ? (
          <Link className="chip-btn" to="/">🧑‍🌾 Farmer app</Link>
        ) : (
          <>
            <label className="lang-pick" title="Language / भाषा">
              <span aria-hidden>🌐</span>
              <select aria-label="Language / भाषा" value={data.profile.lang || 'hi'} onChange={(e) => switchLang(e.target.value)}>
                {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
              </select>
            </label>
            <a className="chip-btn" href="tel:1962" style={{ background: 'var(--danger)', color: '#fff' }}>📞 1962</a>
            <Link className="chip-btn" to="/settings" aria-label="Settings">⚙️</Link>
          </>
        )}
      </header>
      {fallback && (
        <div className="pill orange" role="status" style={{ margin: '6px auto', display: 'block', width: 'fit-content' }}>
          {LANGUAGES.find((l) => l.code === ui)?.name}: translation not available right now, Saathi speaks Hindi. · अनुवाद अभी नहीं मिला, साथी हिंदी में बोलेगी।
        </div>
      )}
      <main className="page">
        <Suspense fallback={<p className="doodle center" style={{ fontSize: 22, marginTop: 40 }}>…</p>}>
          {preparing ? (
            <div className="center col" style={{ marginTop: 60, gap: 10 }} role="status">
              <span style={{ fontSize: 56 }}>🗣️</span>
              <h2>{LANGUAGES.find((l) => l.code === ui)?.name}</h2>
              <p className="muted">Preparing your language… / भाषा तैयार हो रही है…</p>
            </div>
          ) : needsOnboarding ? (
            <Navigate to="/welcome" replace />
          ) : (
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/onboarding" element={<Onboarding />} />
              <Route path="/welcome" element={<Landing />} />
              <Route path="/route/:id" element={<RoutePlayer />} />
              <Route path="/cases" element={<Cases />} />
              <Route path="/case/:id" element={<CasePage />} />
              <Route path="/check" element={<AdviceCheck />} />
              <Route path="/practice" element={<Practice />} />
              <Route path="/dose/:caseId/:item" element={<DoseGuide />} />
              <Route path="/vet" element={<VetPortal />} />
              <Route path="/bharosa" element={<Bharosa />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/parchi" element={<Parchi />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          )}
        </Suspense>
      </main>
      {!vetSide && data.onboarded && (
        <nav className="bottom-nav" aria-label="Main">
          <NavLink to="/" end><span className="ico">🏠</span>{t('घर', 'Home')}</NavLink>
          <NavLink to="/cases"><span className="ico">🩺</span>{t('डॉक्टर', 'Vet')}</NavLink>
          <NavLink to="/check"><span className="ico">✅</span>{t('सलाह जाँच', 'Check')}</NavLink>
          <NavLink to="/practice"><span className="ico">🎮</span>{t('अभ्यास', 'Practice')}</NavLink>
          <NavLink to="/bharosa"><span className="ico">🛡️</span>{t('भरोसा', 'Trust')}</NavLink>
        </nav>
      )}
    </div>
  );
}
