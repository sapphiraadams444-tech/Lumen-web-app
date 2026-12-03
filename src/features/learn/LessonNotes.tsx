import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NotePencil, Trash2 } from '../../components/ui/icons';
import { Button } from '../../components/ui/Button';
import { Textarea } from '../../components/ui/Field';
import { useLearner, newId } from '../../state/learner';
import { useOnline } from '../../state/network';
import { api } from '../../lib/api';
import { idb } from '../../offline/idb';
import { useFormat } from '../../i18n/format';

/** Device copy of a note. `version` is the server version this copy is based on. */
interface LocalNote {
  id: string;
  courseId: string | null;
  lessonKey: string | null;
  body: string;
  version: number;
  updatedAt: string;
  /** Saved on the device but not yet confirmed by the server. */
  dirty: boolean;
}

interface ServerNote {
  id: string;
  courseId: string | null;
  lessonKey: string | null;
  body: string;
  updatedAt: string;
  version: number;
}

/**
 * Lesson notes, offline-first: saved to IndexedDB at once and synced as note_upsert ops.
 * Each save predicts the server's next version (+1), so edits from one device never collide.
 * If two devices edit the same note offline, the server keeps both texts (a conflicting copy),
 * which appears here as a second note.
 */
export function LessonNotes({ courseId, lessonKey }: { courseId: string; lessonKey: string }) {
  const { t } = useTranslation();
  const f = useFormat();
  const online = useOnline();
  const { queueOp, sync } = useLearner();
  const [notes, setNotes] = useState<LocalNote[]>([]);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let live = true;
    const mine = (n: { courseId: string | null; lessonKey: string | null }) => n.courseId === courseId && n.lessonKey === lessonKey;
    (async () => {
      const local = (await idb.getAll<LocalNote>('notes').catch(() => [] as LocalNote[])).filter(mine);
      if (live) setNotes(local);
      if (!online) return;
      const remote = (await api<{ notes: ServerNote[] }>('/notes').catch(() => ({ notes: [] as ServerNote[] }))).notes.filter(mine);
      const byId = new Map(local.map((n) => [n.id, n]));
      const merged: LocalNote[] = [];
      for (const r of remote) {
        const l = byId.get(r.id);
        // Unsynced local edits win on this device until the server has reached their version.
        merged.push(l?.dirty && r.version < l.version ? l : { ...r, dirty: false });
        byId.delete(r.id);
      }
      for (const l of byId.values()) if (l.dirty) merged.push(l); // created offline, not pushed yet
      await idb.putMany('notes', merged).catch(() => undefined);
      const gone = local.filter((l) => !l.dirty && !remote.some((r) => r.id === l.id)).map((l) => l.id);
      if (gone.length) await idb.deleteMany('notes', gone).catch(() => undefined);
      if (live) setNotes(merged.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)));
    })();
    return () => {
      live = false;
    };
  }, [courseId, lessonKey, online, sync.lastSyncedAt]);

  const save = async () => {
    const body = draft.trim();
    if (!body) return;
    const existing = notes.find((n) => n.id === editing);
    const note: LocalNote = existing
      ? { ...existing, body, version: existing.version + 1, updatedAt: new Date().toISOString(), dirty: true }
      : { id: newId(), courseId, lessonKey, body, version: 1, updatedAt: new Date().toISOString(), dirty: true };
    await idb.put('notes', note).catch(() => undefined);
    queueOp({ type: 'note_upsert', noteId: note.id, courseId, lessonKey, body, baseVersion: existing ? existing.version : 0 });
    setNotes((xs) => [...xs.filter((n) => n.id !== note.id), note]);
    setDraft('');
    setEditing(null);
    setSaved(true);
  };

  const remove = async (id: string) => {
    await idb.delete('notes', id).catch(() => undefined);
    queueOp({ type: 'note_delete', noteId: id });
    setNotes((xs) => xs.filter((n) => n.id !== id));
  };

  return (
    <section aria-labelledby="notes-title" className="flex flex-col gap-3 rounded-2xl border border-line p-4">
      <h2 id="notes-title" className="flex items-center gap-2 text-lg font-bold">
        <NotePencil aria-hidden className="h-5 w-5" />
        {t('notes.title')}
      </h2>
      {notes.length > 0 && (
        <ul className="flex flex-col gap-2">
          {notes.map((n) => (
            <li key={n.id} className="flex flex-col gap-2 rounded-lg bg-surface-sunken p-3">
              <p className="whitespace-pre-wrap">{n.body}</p>
              <div className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                <span>{n.dirty ? t('notes.onDevice') : t('notes.synced', { date: f.date(n.updatedAt) })}</span>
                <Button
                  size="sm"
                  variant="tertiary"
                  onClick={() => {
                    setEditing(n.id);
                    setDraft(n.body);
                    setSaved(false);
                  }}
                >
                  {t('notes.edit')}
                </Button>
                <Button size="sm" variant="tertiary" icon={Trash2} onClick={() => remove(n.id)}>
                  {t('notes.delete')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Textarea
        label={editing ? t('notes.editLabel') : t('notes.label')}
        hint={t('notes.hint')}
        value={draft}
        onChange={(e) => {
          setDraft(e.target.value);
          setSaved(false);
        }}
        rows={3}
        maxLength={20000}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" size="sm" onClick={save} disabled={!draft.trim()}>
          {t('notes.save')}
        </Button>
        {editing && (
          <Button
            size="sm"
            onClick={() => {
              setEditing(null);
              setDraft('');
            }}
          >
            {t('common.cancel')}
          </Button>
        )}
        {saved && (
          <span role="status" className="text-sm text-success-strong">
            {online ? t('notes.savedOnline') : t('notes.savedOffline')}
          </span>
        )}
      </div>
    </section>
  );
}
