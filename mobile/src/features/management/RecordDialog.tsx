import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Text, View } from 'react-native';
import { Screen } from '../../components/Screen';
import { ActionButton } from '../../components/ActionButton';
import { font, space, usePalette } from '../../theme';
import type { Account } from '../../database/types';
import { ValidationMessage } from '../auth/FormInput';
import { Summary } from './Controls';
import { RecordForm } from './RecordForm';
import { canWrite, fields, titleOf, validate, type Entity, type Resource } from './model';
import type { Service } from './service';
import { safeError, type useDirectory } from './useDirectory';

type Mode = 'view' | 'edit' | 'create' | 'delete';
type Props = {
  service: Service; resource: Resource; actor: Account; id?: string;
  close: () => void; list: ReturnType<typeof useDirectory>;
};

export function RecordDialog({ service, resource, actor, id, close, list }: Props) {
  const c = usePalette();
  const noun = resource === 'users' ? 'user' : 'project';
  const [mode, setMode] = useState<Mode>(id ? 'view' : 'create');
  const [row, setRow] = useState<Entity>();
  const [values, setValues] = useState(() => fields());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(id));
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [retry, reload] = useState(0);
  const pending = useRef(false);
  const alive = useRef(true);
  const { cache, invalidate } = list;
  const cacheRef = useRef(cache);
  const invalidateRef = useRef(invalidate);
  useEffect(() => { cacheRef.current = cache; invalidateRef.current = invalidate; }, [cache, invalidate]);
  const allowed = canWrite(actor, resource, id);
  const form = mode === 'create' || mode === 'edit';
  const dirty = form && JSON.stringify(values) !== JSON.stringify(fields(row));

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load(key: string) {
      setLoading(true);
      setError('');
      try {
        const data = await service.get(key, signal);
        if (signal.aborted) return;
        setRow(data);
        setValues(fields(data));
        void cacheRef.current([data]);
      } catch (e) {
        if (signal.aborted) return;
        const failure = safeError(e);
        setRow(undefined);
        setError(failure.message);
        if (['FORBIDDEN','NOT_FOUND'].includes(failure.kind)) {
          void cacheRef.current([], key);
          invalidateRef.current(failure.message);
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    void load(id);
    return () => controller.abort();
  }, [id, mode, retry, service]);

  function dismiss() {
    if (pending.current) return;
    if (dirty && !blocked) {
      Alert.alert('Discard unsaved changes?', 'Your changes have not been saved.', [
        { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: close },
      ]);
    } else close();
  }
  async function submit() {
    if (!allowed || pending.current || blocked || (id && !row)) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setError('Offline. Reconnect to submit this change.');
      return;
    }
    const deleting = mode === 'delete';
    const { changes, errors: issues } = validate(resource, values, row);
    if (!deleting) {
      setErrors(issues);
      if (Object.keys(issues).length) return;
      if (!Object.keys(changes).length) return setError('No changes to save.');
    }
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      if (deleting && id) {
        await service.remove(id);
        if (alive.current) await cache([], id);
      } else {
        const saved = await service.save(values, row);
        if (alive.current) await cache([saved]);
      }
      if (!alive.current) return;
      const action = deleting ? 'deleted' : id ? 'updated' : 'created';
      invalidate((resource === 'users' ? 'User ' : 'Project ') + action + ' successfully.' +
        (!id && (list.query.search || list.query.filter) ? ' Active filters may hide it.' : ''));
      close();
    } catch (e) {
      if (!alive.current) return;
      const failure = safeError(e);
      setError(failure.kind === 'UNAUTHORIZED' ? 'Session refreshed. Reopen this record before submitting again.' : failure.message);
      if (failure.kind === 'DUPLICATE_EMAIL' || failure.kind === 'IDENTITY_LOCKED') {
        setError('');
        setErrors({ email: failure.message });
      }
      if (failure.kind === 'VALIDATION') setErrors(Object.fromEntries(failure.fields.map(key => [key, 'Check this field.'])));
      if (['UNCERTAIN','NOT_FOUND','FORBIDDEN','UNAUTHORIZED'].includes(failure.kind)) {
        setBlocked(true);
        if (id) void cache([], id);
        invalidate(failure.kind === 'UNAUTHORIZED' ? 'Session refreshed. Check the record before submitting again.' : failure.message);
        if (failure.kind === 'FORBIDDEN') close();
      }
    } finally {
      pending.current = false;
      if (alive.current) setSaving(false);
    }
  }
  const heading = mode === 'view' ? (resource === 'users' ? 'User details' : 'Project details') :
    (mode === 'create' ? 'Create ' : mode === 'edit' ? 'Edit ' : 'Delete ') + noun;
  return <Modal visible onRequestClose={dismiss} animationType="slide">
    <Screen>
      <Text accessibilityRole="header" style={{ fontFamily: font.bold, fontSize: 25, color: c.ink }}>{heading}</Text>
      {loading ? <ActivityIndicator accessibilityLabel="Loading details" /> : id && !row ?
        <ActionButton label="Retry details" onPress={() => reload(n => n + 1)} /> :
        <View style={{ gap: space.lg }} pointerEvents={saving || (blocked && form) ? 'none' : 'auto'}>
          {form && allowed && <RecordForm resource={resource} values={values} errors={errors}
            update={patch => { if (!pending.current && !blocked) { setValues(old => ({ ...old, ...patch })); setErrors({}); setError(''); } }} />}
          {mode === 'view' && row && <>
            <Summary row={row} detail />
            {allowed && <>
              <ActionButton label={'Edit ' + noun} onPress={() => { setLoading(true); setMode('edit'); }} />
              <ActionButton outlined label={'Delete ' + noun} onPress={() => { setLoading(true); setMode('delete'); }} />
            </>}
          </>}
          {mode === 'delete' && row && <>
            <Text style={{ color: c.ink }}>Delete “{titleOf(row)}”? This cannot be undone.</Text>
            <ActionButton label="Cancel" disabled={saving} onPress={close} />
          </>}
          {mode !== 'view' && allowed && <ActionButton outlined={mode === 'delete'} disabled={saving || blocked}
            label={saving ? 'Submitting…' : mode === 'delete' ? 'Confirm deletion' : mode === 'edit' ? 'Save changes' : heading}
            onPress={() => { void submit(); }} />}
        </View>}
      <ValidationMessage message={error} />
      {(mode !== 'delete' || !row || loading) && <ActionButton outlined label={form ? 'Cancel' : 'Close'} disabled={saving} onPress={dismiss} />}
    </Screen>
  </Modal>;
}
