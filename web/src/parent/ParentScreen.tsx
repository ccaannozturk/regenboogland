import { useState } from 'preact/hooks';
import { nav } from '@/nav';
import { useUpdate } from '@/native/update';
import { BackButton } from '@/world/Stats';
import { Backup } from './Backup';
import { Credits } from './Credits';
import { Dashboard } from './Dashboard';
import { Gate } from './Gate';
import { Settings } from './Settings';
import { Studio } from './Studio';
import { UpdateTab } from './UpdateTab';
import { hasWaitingUpdate, useFullUpdate } from './updateState';

const TABS = [
  { id: 'progress', name: 'Voortgang' }, { id: 'settings', name: 'Instellingen' }, { id: 'studio', name: 'Opnemen' },
  { id: 'backup', name: 'Backup' }, { id: 'update', name: 'Update' }, { id: 'credits', name: 'Over' },
];

export function ParentScreen() {
  const [ok, setOk] = useState(false);
  const [tab, setTab] = useState('progress');
  const upd = useUpdate();
  const fullUpd = useFullUpdate();
  const showDot = hasWaitingUpdate(fullUpd.state, upd.state);
  if (!ok) return <Gate onPass={() => setOk(true)} />;
  return (
    <div class="rb-screen rb-parent" data-testid="parent">
      <div class="rb-top"><BackButton onClick={() => nav.back()} /><div class="rb-top-title"><span class="rb-top-name">Ouderhoek</span></div><div class="rb-ghost-box" /></div>
      <div class="rb-parent-main">
        <div class="rb-ptabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" class={'rb-ptab' + (tab === t.id ? ' is-on' : '')} data-testid={'ptab-' + t.id} onClick={() => setTab(t.id)}>
              {t.name}{t.id === 'update' && showDot ? <i class="rb-dot" /> : null}
            </button>
          ))}
        </div>
        <div class="rb-pbody">
          {tab === 'progress' ? <Dashboard /> : tab === 'settings' ? <Settings /> : tab === 'studio' ? <Studio /> : tab === 'backup' ? <Backup /> : tab === 'update' ? <UpdateTab /> : <Credits />}
        </div>
      </div>
    </div>
  );
}
