import { useState, useCallback, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';

export function useHighlights({ bookId, chapterId, apiBase }) {
  // Each chapter owns its requests: late responses cannot replace another page.
  const contextKey = `${apiBase}:${bookId}:${chapterId}`;
  const scopesRef = useRef(new Map());
  const getScope = useCallback(() => {
    if (!scopesRef.current.has(contextKey)) scopesRef.current.set(contextKey, {
      bookId, chapterId, active: true, revision: 0, items: [],
      pending: new Map(), ids: new Map(), keys: new Map(), confirmed: new Map()
    });
    return scopesRef.current.get(contextKey);
  }, [bookId, chapterId, contextKey]);
  const [snapshot, setSnapshot] = useState({ contextKey, items: [], loading: true });

  const publish = useCallback((items, loading = false) => {
    const scope = getScope();
    scope.items = items;
    if (scope.active) setSnapshot({ contextKey, items, loading });
  }, [contextKey, getScope]);

  const request = useCallback(async (path, method = 'GET', body) => {
    const token = localStorage.getItem('topkorbo_token');
    const res = await fetch(`${apiBase}/highlights${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.message || 'Highlight request failed');
    return data.data;
  }, [apiBase]);

  const fetchHighlights = useCallback(async () => {
    const scope = getScope();
    if (!scope.bookId || !scope.chapterId || !localStorage.getItem('topkorbo_token')) return;
    const revision = ++scope.revision;
    try {
      const data = await request(`?chapterId=${scope.chapterId}`);
      if (!scope.active || revision !== scope.revision) return;
      // Keep local edits if a refresh races an in-flight write.
      const pendingKeys = new Set(scope.pending.keys());
      const items = (data.highlights || [])
        .map((item) => ({ ...item, clientId: scope.keys.get(item._id) || item._id }))
        .filter((item) => !pendingKeys.has(item.clientId));
      for (const item of items) scope.confirmed.set(item.clientId, item);
      publish([...items, ...scope.items.filter((item) => pendingKeys.has(item.clientId || item._id))]);
    } catch (err) {
      if (scope.active && revision === scope.revision) {
        publish(scope.items);
        toast.error('Could not load highlights. Try reopening this chapter.');
      }
      console.error('Error fetching highlights:', err);
    }
  }, [getScope, publish, request]);

  useEffect(() => {
    const scope = getScope();
    scope.active = true;
    // State is published after the network response, never synchronously here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchHighlights();
    return () => { scope.active = false; scope.revision += 1; };
  }, [fetchHighlights, getScope]);

  const recover = useCallback((key, task, error) => {
    const scope = getScope();
    if (scope.pending.get(key) !== task) return;
    const confirmed = scope.confirmed.get(key);
    publish([
      ...scope.items.filter((item) => (item.clientId || item._id) !== key),
      ...(confirmed ? [{ ...confirmed, clientId: key }] : [])
    ]);
    console.error('Highlight save failed:', error);
    toast.error('Could not save the highlight change. Please try again.');
  }, [getScope, publish]);

  const addHighlight = useCallback((highlightData) => {
    const scope = getScope();
    if (!localStorage.getItem('topkorbo_token')) return Promise.resolve();
    const key = `local-${crypto.randomUUID()}`;
    scope.revision += 1;
    publish([...scope.items, { ...highlightData, _id: key, clientId: key }]);
    const task = request('', 'POST', { bookId, chapterId, ...highlightData }).then((saved) => {
      scope.ids.set(key, saved._id);
      scope.keys.set(saved._id, key);
      scope.confirmed.set(key, saved);
      publish(scope.items.map((item) => item.clientId === key
        ? { ...saved, ...item, _id: saved._id }
        : item));
      return saved;
    });
    scope.pending.set(key, task);
    return task.catch((error) => recover(key, task, error)).finally(() => {
      if (scope.pending.get(key) === task) scope.pending.delete(key);
    });
  }, [bookId, chapterId, getScope, publish, recover, request]);

  const mutateHighlight = useCallback((id, updates, restore) => {
    const scope = getScope();
    if (!localStorage.getItem('topkorbo_token')) return Promise.resolve();
    const key = scope.keys.get(id) || id;
    scope.revision += 1;
    const items = scope.items.flatMap((item) => (item.clientId || item._id) === key
      ? (updates ? [{ ...item, ...updates }] : [])
      : [item]);
    if (restore && !items.some((item) => (item.clientId || item._id) === key)) items.push({ ...restore, clientId: key });
    publish(items);
    // Serialize per highlight, including its creation. Fast erases never use a
    // temporary server ID and older writes cannot overwrite the newest cut.
    const previous = scope.pending.get(key) || Promise.resolve();
    const task = previous.catch(() => undefined).then(async () => {
      const serverId = scope.ids.get(key) || (String(key).startsWith('local-') ? null : key);
      const create = restore && !scope.confirmed.has(key);
      if (!serverId && !create) throw new Error('Highlight creation failed');
      const body = restore ? { color: updates.color, note: updates.note, boundingRect: updates.boundingRect, rects: updates.rects } : updates;
      const saved = create
        ? await request('', 'POST', { bookId, chapterId, ...updates })
        : await request(`/${serverId}`, updates ? 'PUT' : 'DELETE', body);
      if (updates) {
        scope.confirmed.set(key, saved);
        scope.ids.set(key, saved._id);
        scope.keys.set(saved._id, key);
      }
      else scope.confirmed.delete(key);
      if (scope.pending.get(key) === task && updates) {
        publish(scope.items.map((item) => (item.clientId || item._id) === key ? { ...saved, clientId: key } : item));
      }
      return saved;
    });
    scope.pending.set(key, task);
    return task.catch((error) => recover(key, task, error)).finally(() => {
      if (scope.pending.get(key) === task) scope.pending.delete(key);
    });
  }, [bookId, chapterId, getScope, publish, recover, request]);

  const updateHighlight = useCallback((id, updates) => mutateHighlight(id, updates), [mutateHighlight]);
  const deleteHighlight = useCallback((id) => mutateHighlight(id, null), [mutateHighlight]);
  const restoreHighlight = useCallback((highlight) => {
    const { pageNumber, text, color, note, boundingRect, rects } = highlight;
    return mutateHighlight(highlight.clientId || highlight._id, { pageNumber, text, color, note, boundingRect, rects }, highlight);
  }, [mutateHighlight]);

  return {
    highlights: snapshot.contextKey === contextKey ? snapshot.items : [],
    loading: snapshot.contextKey === contextKey ? snapshot.loading : true,
    addHighlight, updateHighlight, deleteHighlight, restoreHighlight, refreshHighlights: fetchHighlights
  };
}
