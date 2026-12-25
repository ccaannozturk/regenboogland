import { appInfo, downloadUpdate, installUpdate } from '@/native/bridge';
import { checkNow, useUpdate } from '@/native/update';
import { BigButton } from '@/ui';

/** App update screen, driven by the native bridge (events 'update'). */
export function UpdateTab() {
  const u = useUpdate();
  const info = appInfo();
  return (
    <div class="rb-pt" data-testid="update">
      <h3>App-versie</h3>
      <p>Je hebt versie <b data-testid="version">{info.versionName}</b>{info.native ? ' (' + info.versionCode + ')' : ''}.</p>
      {!info.native ? <p class="rb-pt-note">Updaten kan alleen in de Android-app. In de browser is er niets te updaten.</p> : null}
      {u.state === 'none' ? <p data-testid="update-none">Je hebt de nieuwste versie, of er is nog niet gekeken.</p> : null}
      {u.state === 'available' ? (
        <div data-testid="update-available">
          <p>Er is een nieuwe versie: <b>{u.versionName}</b>.</p>
          {u.notes ? <p class="rb-notes">{u.notes}</p> : null}
          <BigButton kind="green" size="s" testid="update-download" onClick={() => downloadUpdate()}>Downloaden</BigButton>
        </div>
      ) : null}
      {u.state === 'downloading' ? (
        <div data-testid="update-downloading"><p>Bezig met downloaden... {Math.round(u.progress * 100)}%</p><div class="rb-progress"><div class="rb-progress-fill" style={{ width: Math.round(u.progress * 100) + '%' }} /></div></div>
      ) : null}
      {u.state === 'ready' ? (
        <div data-testid="update-ready"><p>De update is klaar. Je voortgang blijft bewaard.</p><BigButton kind="green" size="s" testid="update-install" onClick={() => installUpdate()}>Installeren</BigButton></div>
      ) : null}
      {u.state === 'error' ? <p class="rb-pt-note is-warn" data-testid="update-error">Het updaten is niet gelukt. Controleer het internet en probeer het later nog eens.</p> : null}
      <BigButton kind="secondary" size="s" testid="update-check" onClick={() => checkNow()}>Nu controleren</BigButton>
    </div>
  );
}
