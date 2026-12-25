import { useEffect, useState } from 'preact/hooks';
import { now } from '@/core/clock';
import { store } from '@/core/store';
import { blobToBase64 } from '@/core/store';
import { onNative, openFile, saveFile } from '@/native/bridge';
import { BigButton, Dialog } from '@/ui';

export function Backup() {
  const [msg, setMsg] = useState('');
  const [pending, setPending] = useState<string>('');
  useEffect(() => {
    const a = onNative<{ type: string; name?: string; base64?: string }>('file', (e) => {
      try { setPending(decodeURIComponent(escape(atob(e.base64 || '')))); } catch { setMsg('Dit bestand is niet te lezen.'); }
    });
    const b = onNative<{ type: string; ok?: boolean; name?: string }>('saved', (e) => setMsg(e.ok === false ? 'Bewaren is niet gelukt.' : 'Bewaard als ' + (e.name || 'bestand') + '.'));
    return () => { a(); b(); };
  }, []);
  const doExport = async (): Promise<void> => {
    setMsg('Bezig...');
    const json = await store.exportJson(true);
    const day = new Date(now()).toISOString().slice(0, 10);
    saveFile('regenboogland-backup-' + day + '.json', await blobToBase64(new Blob([json], { type: 'application/json' })));
  };
  const doImport = async (): Promise<void> => {
    const err = await store.importJson(pending);
    setPending('');
    setMsg(err || 'Teruggezet. Alles staat weer zoals in de backup.');
  };
  return (
    <div class="rb-pt" data-testid="backup">
      <h3>Backup maken</h3>
      <p>Bewaart voortgang, beloningen, tuin en je eigen opnames in een bestand. Zet het bestand op een veilige plek (bijvoorbeeld in je e-mail of cloud).</p>
      <BigButton kind="green" size="s" testid="backup-export" onClick={() => void doExport()}>Backup bewaren</BigButton>
      <h3>Backup terugzetten</h3>
      <p>Kies een eerder bewaard bestand. De huidige voortgang wordt dan vervangen.</p>
      <BigButton kind="secondary" size="s" testid="backup-import" onClick={() => openFile()}>Bestand kiezen</BigButton>
      {msg ? <p class="rb-pt-note" data-testid="backup-msg">{msg}</p> : null}
      {pending ? (
        <Dialog title="Terugzetten?" onClose={() => setPending('')}>
          <p>De huidige voortgang wordt vervangen door de backup.</p>
          <div class="rb-friend-btns"><BigButton kind="secondary" onClick={() => setPending('')}>Nee</BigButton><BigButton kind="green" testid="backup-yes" onClick={() => void doImport()}>Ja, terugzetten</BigButton></div>
        </Dialog>
      ) : null}
    </div>
  );
}
