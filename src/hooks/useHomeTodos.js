import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadTodos, addStoredTodo, addStoredTodos, editStoredTodo, toggleStoredTodo, removeStoredTodo,
} from '@/services/local/todoStorage';
import useTodoSync from './useTodoSync';

export default function useHomeTodos() {
  const [todos, setTodos] = useState([]);
  const [title, setTitle] = useState('');
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const queueRef = useRef(Promise.resolve());
  const addingRef = useRef(false);
  const readyRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    readyRef.current = false;
    setReady(false);
    setLoadError('');

    async function restore() {
      try {
        await queueRef.current;
        const restored = await loadTodos();
        if (cancelled) return;
        setTodos(restored);
        readyRef.current = true;
        setReady(true);
      } catch (error) {
        if (!cancelled) {
          setLoadError(error?.message || 'SQLite에서 할 일을 불러오지 못했습니다.');
        }
      }
    }
    void restore();
    return () => { cancelled = true; };
  }, [reloadKey]);

  const retryLoad = () => setReloadKey((key) => key + 1);

  const refresh = useCallback(async () => {
    const latest = await loadTodos();
    setTodos(latest);
    return latest;
  }, []);

  const enqueue = useCallback((write) => {
    const operation = queueRef.current.then(write);
    queueRef.current = operation.catch(() => {});
    return operation;
  }, []);

  const sync = useTodoSync({ ready, enqueue, refresh });

  const persistChange = useCallback((write) => {
    const operation = enqueue(async () => {
      if (!readyRef.current) throw new Error('할 일 목록을 불러오는 중입니다.');
      await write();
      await refresh();
      setSaveError('');
    });
    void operation.then(sync.onLocalChange).catch(() => {});
    return operation.catch((error) => {
      setSaveError(error?.message || 'SQLite 저장에 실패했습니다.');
      throw error;
    });
  }, [enqueue, refresh, sync.onLocalChange]);

  const addTodo = async () => {
    const trimmed = title.trim();
    if (!trimmed || addingRef.current) return;
    addingRef.current = true;
    try {
      const currentTitle = title;
      const todo = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`,
        title: trimmed,
        completed: false,
      };
      await persistChange(() => addStoredTodo(todo));
      setTitle((current) => current === currentTitle ? '' : current);
    } finally {
      addingRef.current = false;
    }
  };

  const addImportedTodos = async (titles) => {
    if (!Array.isArray(titles) || titles.length === 0 || titles.length > 30) {
      throw new Error('1~30개의 할 일을 선택해 주세요.');
    }
    const cleanTitles = titles.map((text) => typeof text === 'string' ? text.trim() : '');
    if (cleanTitles.some((text) => !text || text.length > 120)) {
      throw new Error('각 할 일은 1~120자로 입력해 주세요.');
    }
    const now = Date.now();
    const imported = cleanTitles.map((itemTitle, index) => ({
      id: `${now}-ocr-${index}-${Math.random().toString(36).slice(2, 12)}`,
      title: itemTitle,
      completed: false,
    }));
    await persistChange(() => addStoredTodos(imported));
    return imported.length;
  };

  const toggleTodo = (id) => persistChange(() => toggleStoredTodo(id));
  const editTodo = (id, nextTitle) => {
    const trimmed = nextTitle.trim();
    if (!trimmed) return Promise.reject(new Error('할 일을 입력해 주세요.'));
    return persistChange(() => editStoredTodo(id, trimmed));
  };
  const removeTodo = (id) => persistChange(() => removeStoredTodo(id));

  const countDone = todos.filter((todo) => todo.completed).length;
  const progress = todos.length ? Math.round(countDone / todos.length * 100) : 0;

  return {
    todos, title, setTitle, countDone, progress,
    ready, loadError, saveError, retryLoad,
    online: sync.online,
    syncStatus: sync.syncStatus,
    syncError: sync.syncError,
    pendingCount: sync.pendingCount,
    syncNow: sync.syncNow,
    addTodo, addImportedTodos, toggleTodo, editTodo, removeTodo,
  };
}
