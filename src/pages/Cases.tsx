import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useStore } from '../state/store';
import { useT } from '../lib/i18n';
import { api, type CaseView } from '../lib/api';
import { ROUTES } from '../../shared/routes/routes';
import type { RouteId } from '../../shared/nlp/intent';
import { CowFace } from '../components/Doodles';

export default function Cases() {
  const { data } = useStore();
  const { t, lang } = useT();
  const [list, setList] = useState<CaseView[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all(data.cases.map((c) => api.getCase(c.id).catch(() => null)))
      .then((r) => setList(r.filter((x): x is CaseView => !!x).reverse()))
      .finally(() => setLoading(false));
  }, [data.cases]);

  return (
    <div className="col" style={{ gap: 14 }}>
      <h1>🩺 {t('डॉक्टर और केस', 'Vet & cases')}</h1>
      <div className="card sun row">
        <span style={{ fontSize: 40 }}>🚑</span>
        <div style={{ flex: 1 }}>
          <b>{t('डॉक्टर चाहिए?', 'Need a vet?')}</b>
          <div className="small">{t('साथी पहले पहली मदद कराएगी और साथ-साथ डॉक्टर को केस भेजेगी।', 'Saathi starts first aid and sends the case to a vet at the same time.')}</div>
        </div>
        <Link className="btn primary" to="/route/triage?vet=1">{t('शुरू करें', 'Start')}</Link>
      </div>
      {loading && <p className="doodle">…</p>}
      {!loading && list.length === 0 && <p className="muted">{t('अभी कोई केस नहीं। आपके पशु स्वस्थ रहें! 🐄', 'No cases yet. May your animals stay healthy! 🐄')}</p>}
      {list.map((c) => {
        const a = data.animals.find((x) => x.name === c.animal.name);
        return (
          <Link key={c.id} to={`/case/${c.id}`} className={`card ${c.status === 'closed' ? '' : c.level === 'emergency' ? 'danger' : 'warn'}`} style={{ textDecoration: 'none' }}>
            <div className="row">
              <CowFace size={56} colour={a?.colour} species={c.animal.species} mood={c.status === 'closed' ? 'happy' : 'sick'} />
              <div style={{ flex: 1 }}>
                <b>{c.animal.name}: {ROUTES[c.routeId as RouteId]?.title[lang] ?? c.routeId}</b>
                <div className="faint">{new Date(c.createdAt).toLocaleString()}</div>
              </div>
              <span className="pill">{c.status === 'closed' ? (c.outcome === 'recovered' ? '✅' : '✔') : c.status === 'replied' ? '💬' : c.vet ? '👩‍⚕️' : '⏳'}</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
