// 홈 화면의 할 일 상태와 추가·수정·삭제를 관리하고, SQLite 저장 및 동기화 훅을 연결합니다.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadTodos, addStoredTodo, addStoredTodos, editStoredTodo, toggleStoredTodo, removeStoredTodo,
} from '@/services/local/todoStorage';
import useTodoSync from './useTodoSync';

// 홈 화면에서 사용하는 할 일 데이터, 처리 함수, 동기화 상태를 제공하는 커스텀 훅입니다.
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

  // 화면 진입 또는 재시도 시 SQLite에 저장된 할 일 목록을 불러옵니다.
  useEffect(() => {
    let cancelled = false;
    readyRef.current = false;
    setReady(false);
    setLoadError('');

    // SQLite의 할 일 목록을 복원하고 초기 로딩 상태를 갱신합니다.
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

  // 로딩 오류가 발생했을 때 목록 불러오기를 다시 실행합니다.
  const retryLoad = () => setReloadKey((key) => key + 1);

  // SQLite에서 최신 할 일 목록을 다시 읽어 화면에 반영합니다.
  const refresh = useCallback(async () => {
    const latest = await loadTodos();
    setTodos(latest);
    return latest;
  }, []);

  // SQLite 작업을 순서대로 실행하도록 대기열에 등록합니다.
  const enqueue = useCallback((write) => {
    const operation = queueRef.current.then(write);
    queueRef.current = operation.catch(() => {});
    return operation;
  }, []);

  // 로컬 변경 사항과 Firebase 동기화 기능을 연결합니다.
  const sync = useTodoSync({ ready, enqueue, refresh });

  // 로컬 변경을 저장한 뒤 목록을 갱신하고 서버 동기화를 요청합니다.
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

  // 입력창의 내용을 새 할 일로 등록합니다.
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

  // OCR에서 선택한 여러 문장을 검사한 뒤 할 일로 일괄 등록합니다.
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

  // 지정한 할 일의 완료 여부를 전환합니다.
  const toggleTodo = (id) => persistChange(() => toggleStoredTodo(id));
  // 지정한 할 일의 제목을 수정합니다.
  const editTodo = (id, nextTitle) => {
    const trimmed = nextTitle.trim();
    if (!trimmed) return Promise.reject(new Error('할 일을 입력해 주세요.'));
    return persistChange(() => editStoredTodo(id, trimmed));
  };
  // 지정한 할 일을 삭제 처리합니다.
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
