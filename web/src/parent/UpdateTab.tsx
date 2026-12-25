import { appInfo, downloadUpdate, installUpdate } from '@/native/bridge';
import { BigButton } from '@/ui';
import {
  canRetryDownload,
  canRetryInstall,
  errorCodeFallback,
  formatBytes,
  manualCheckUpdate,
  needsAutoBlockerHint,
  useFullUpdate,
} from './updateState';

function AutoBlockerHint() {
  return (
    <div class="rb-hint-box" data-testid="autoblocker-hint">
      <b>Samsung-tablet (Auto Blocker)</b>
      <p>Houdt de tablet de installatie tegen? Zet Auto Blocker heel even uit:</p>
      <ol>
        <li>Open <b>Instellingen</b> op de tablet.</li>
        <li>Ga naar <b>Beveiliging en privacy</b> &rarr; <b>Auto Blocker</b>.</li>
        <li>Zet <b>Auto Blocker</b> uit.</li>
        <li>Kom terug naar Regenboogland en tik op <b>Installeren</b>.</li>
        <li>Zet <b>Auto Blocker</b> daarna meteen weer aan.</li>
      </ol>
    </div>
  );
}

/** App update screen, following every state and field of the native 'update' event (android/README.md). */
export function UpdateTab() {
  const u = useFullUpdate();
  const info = appInfo();
  const curName = u.currentVersionName || info.versionName;
  const curCode = u.currentVersionCode || info.versionCode;
  const sizeText = formatBytes(u.size);
  const showAutoBlocker = needsAutoBlockerHint(u);
  const errorText = u.message || errorCodeFallback(u.code);
  const retryInstall = canRetryInstall(u);
  const retryDownload = canRetryDownload(u);

  return (
    <div class="rb-pt" data-testid="update">
      <h3>App-versie</h3>
      <p>Je hebt versie <b data-testid="version">{curName}</b>{curCode ? ' (' + curCode + ')' : ''}.</p>
      {!info.native ? <p class="rb-pt-note">Updaten kan alleen in de Android-app. In de browser is er niets te updaten.</p> : null}

      {u.state === 'none' ? (
        <p data-testid="update-none">
          {u.checked ? 'Je hebt de nieuwste versie.' : 'Je hebt de nieuwste versie, of er is nog niet gekeken.'}
        </p>
      ) : null}

      {u.state === 'available' ? (
        <div data-testid="update-available">
          <p>
            Er is een nieuwe versie: <b>{u.versionName}</b>
            {u.versionCode ? ' (' + u.versionCode + ')' : ''}
            {sizeText ? ' · ' + sizeText : ''}.
          </p>
          {u.notes ? <p class="rb-notes">{u.notes}</p> : null}
          {u.message ? <p class="rb-pt-note">{u.message}</p> : null}
          <div class="rb-upd-actions">
            <BigButton kind="green" size="s" testid="update-download" onClick={() => downloadUpdate()}>Downloaden</BigButton>
          </div>
        </div>
      ) : null}

      {u.state === 'downloading' ? (
        <div data-testid="update-downloading">
          <p>Bezig met downloaden... {u.progress}%{sizeText ? ' (' + sizeText + ')' : ''}</p>
          <div class="rb-progress"><div class="rb-progress-fill" style={{ width: u.progress + '%' }} /></div>
          {u.message ? <p class="rb-pt-note">{u.message}</p> : null}
        </div>
      ) : null}

      {u.state === 'ready' ? (
        <div data-testid="update-ready">
          <p>
            De update{u.versionName ? ' (' + u.versionName + ')' : ''} is klaar. Je voortgang blijft bewaard.
          </p>
          {u.notes ? <p class="rb-notes">{u.notes}</p> : null}
          {u.message ? <p class="rb-pt-note" data-testid="update-message">{u.message}</p> : null}
          {u.canInstall === false ? (
            <p class="rb-pt-note is-warn" data-testid="update-permission-note">
              Android vraagt zo om toestemming voor "Onbekende apps installeren". Zet de schakelaar aan voor Regenboogland en ga daarna terug.
            </p>
          ) : null}
          {showAutoBlocker ? <AutoBlockerHint /> : null}
          <div class="rb-upd-actions">
            <BigButton kind="green" size="s" testid="update-install" onClick={() => installUpdate()}>Installeren</BigButton>
          </div>
        </div>
      ) : null}

      {u.state === 'error' ? (
        <div data-testid="update-error">
          <p class="rb-pt-note is-warn">{errorText}</p>
          {u.needsPermission ? (
            <p class="rb-pt-note is-warn" data-testid="update-needs-permission">
              Open <b>Instellingen &rarr; Apps &rarr; Regenboogland &rarr; Onbekende apps installeren</b>, zet <b>Toestaan</b> aan en keer terug naar deze app.
            </p>
          ) : null}
          {showAutoBlocker ? <AutoBlockerHint /> : null}
          {u.code ? <p class="rb-pt-note" data-testid="update-code">Meldingscode: {u.code}</p> : null}
          <div class="rb-upd-actions">
            {retryInstall ? <BigButton kind="green" size="s" testid="update-install" onClick={() => installUpdate()}>Installeren</BigButton> : null}
            {retryDownload ? <BigButton kind="green" size="s" testid="update-download" onClick={() => downloadUpdate()}>Opnieuw downloaden</BigButton> : null}
          </div>
        </div>
      ) : null}

      <div class="rb-upd-actions">
        <BigButton kind="secondary" size="s" testid="update-check" onClick={() => manualCheckUpdate()}>Nu controleren</BigButton>
      </div>
    </div>
  );
}
