// 네트워크 상태를 감시하고 SQLite와 Firebase 사이의 업로드·수신·동기화 상태를 관리합니다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import {
  acknowledgeStoredUpload, applyRemoteTodos, getPendingCount, loadPendingTodos,
} from '@/services/local/todoStorage';
import { ensureAnonymousSignIn } from '@/services/firebase/client';
import { fetchServerTodos, uploadTodo, watchServerTodos } from '@/services/firebase/todoSync';

// 네트워크 연결 및 인터넷 접근 가능 여부를 판단합니다.
function networkAvailable(state) {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

// 홈 화면에 동기화 상태와 수동 동기화 기능을 제공하는 커스텀 훅입니다.
export default function useTodoSync({ ready, enqueue, refresh }) {
  const [online, setOnline] = useState(true);
  const [syncStatus, setSyncStatus] = useState('connecting');
  const [syncError, setSyncError] = useState('');
  const [pendingCount, setPendingCount] = useState(0);
  const activeRef = useRef(false);
  const onlineRef = useRef(true);
  const unsubscribeRef = useRef(null);
  const connectRef = useRef(null);
  const flushingRef = useRef(null);
  const flushAgainRef = useRef(false);

  // 서버에 아직 반영되지 않은 로컬 변경 건수를 갱신합니다.
  const updatePending = useCallback(async () => {
    const count = await getPendingCount();
    if (activeRef.current) setPendingCount(count);
    return count;
  }, []);

  // 동기화 오류 메시지와 오류 상태를 기록합니다.
  const showError = useCallback((error) => {
    if (!activeRef.current) return;
    setSyncError(error?.message || 'Firebase 동기화에 실패했습니다.');
    setSyncStatus('error');
  }, []);

  // Firebase 실시간 변경 구독을 해제합니다.
  const stopListener = useCallback(() => {
    unsubscribeRef.current?.();
    unsubscribeRef.current = null;
  }, []);

  // 익명 로그인 후 Firebase 실시간 구독을 시작하고 서버 변경을 로컬에 반영합니다.
  const connect = useCallback(async () => {
    if (!ready || !activeRef.current || !onlineRef.current) return;
    if (unsubscribeRef.current) return;
    if (connectRef.current) return connectRef.current;

    setSyncStatus('connecting');
    const connecting = (async () => {
      await ensureAnonymousSignIn();
      if (!activeRef.current || !onlineRef.current) return;
      unsubscribeRef.current = watchServerTodos(
        (remoteTodos) => {
          if (!activeRef.current || !onlineRef.current) return;
          void enqueue(async () => {
            await applyRemoteTodos(remoteTodos);
            await refresh();
            return updatePending();
          }).then((count) => {
            if (!activeRef.current || !onlineRef.current) return;
            setSyncError('');
            setSyncStatus(count > 0 ? 'uploading' : 'synced');
          }).catch(showError);
        },
        (error) => {
          stopListener();
          showError(error);
        }
      );
    })();
    connectRef.current = connecting;
    try {
      await connecting;
    } catch (error) {
      showError(error);
      throw error;
    } finally {
      connectRef.current = null;
    }
  }, [ready, enqueue, refresh, updatePending, showError, stopListener]);

  // 미동기화 로컬 데이터를 Firebase에 업로드하고 업로드 완료를 기록합니다.
  const flushPending = useCallback(async () => {
    if (!activeRef.current || !onlineRef.current) return;
    if (flushingRef.current) {
      flushAgainRef.current = true;
      return flushingRef.current;
    }

    const run = (async () => {
      do {
        flushAgainRef.current = false;
        const pending = await enqueue(loadPendingTodos);
        if (pending.length === 0) break;
        if (activeRef.current) setSyncStatus('uploading');

        for (const todo of pending) {
          if (!activeRef.current || !onlineRef.current) return;
          await uploadTodo(todo);
          await enqueue(async () => {
            await acknowledgeStoredUpload(todo);
            await updatePending();
          });
        }
      } while (flushAgainRef.current && activeRef.current && onlineRef.current);

      const count = await enqueue(updatePending);
      if (activeRef.current && onlineRef.current) {
        setSyncError('');
        setSyncStatus(count ? 'uploading' : 'synced');
      }
    })();

    flushingRef.current = run;
    let completed = false;
    try {
      await run;
      completed = true;
    } catch (error) {
      showError(error);
      throw error;
    } finally {
      flushingRef.current = null;
      if (completed && flushAgainRef.current && activeRef.current && onlineRef.current) {
        void flushPending().catch(showError);
      }
    }
  }, [enqueue, updatePending, showError]);

  // 서버 연결을 확보한 뒤 미동기화 항목 업로드를 요청합니다.
  const requestUpload = useCallback(() => {
    if (!activeRef.current || !onlineRef.current) return;
    void connect().then(() => flushPending()).catch(showError);
  }, [connect, flushPending, showError]);

  // 할 일이 로컬에서 변경되면 미동기화 건수를 갱신하고 업로드를 요청합니다.
  const onLocalChange = useCallback(() => {
    void enqueue(updatePending).catch(showError);
    requestUpload();
  }, [enqueue, updatePending, showError, requestUpload]);

  // 수동 새로고침 시 업로드와 서버 데이터 재조회·반영을 실행합니다.
  const syncNow = useCallback(async () => {
    if (!onlineRef.current) {
      setSyncStatus('offline');
      return;
    }
    try {
      await connect();
      await flushPending();
      const remoteTodos = await fetchServerTodos();
      const count = await enqueue(async () => {
        await applyRemoteTodos(remoteTodos);
        await refresh();
        return updatePending();
      });
      if (activeRef.current && onlineRef.current) {
        setSyncStatus(count > 0 ? 'uploading' : 'synced');
        setSyncError('');
      }
    } catch (error) {
      showError(error);
      throw error;
    }
  }, [connect, flushPending, enqueue, refresh, updatePending, showError]);

  // 네트워크 변화와 앱 활성화를 감시하고 필요할 때 동기화를 재시도합니다.
  useEffect(() => {
    if (!ready) return;
    activeRef.current = true;
    let disposed = false;

    // 온라인·오프라인 전환에 따라 동기화 연결과 상태를 조정합니다.
    const onNetwork = (state) => {
      if (disposed) return;
      const available = networkAvailable(state);
      const wasOnline = onlineRef.current;
      onlineRef.current = available;
      setOnline(available);
      if (!available) {
        stopListener();
        setSyncStatus('offline');
      } else if (!wasOnline || !unsubscribeRef.current) {
        requestUpload();
      }
    };

    void enqueue(updatePending).catch(showError);
    const unsubscribeNetwork = NetInfo.addEventListener(onNetwork);
    void NetInfo.fetch().then(onNetwork).catch(showError);
    const appListener = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !disposed && onlineRef.current) {
        void syncNow().catch(showError);
      }
    });

    return () => {
      disposed = true;
      activeRef.current = false;
      stopListener();
      unsubscribeNetwork();
      appListener.remove();
    };
  }, [ready, enqueue, updatePending, stopListener, requestUpload, syncNow, showError]);

  return { online, syncStatus, syncError, pendingCount, syncNow, onLocalChange };
}
