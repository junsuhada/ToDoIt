// Firestore의 할 일 컬렉션을 조회·구독하고 로컬 변경을 서버에 반영합니다.
import { collection, deleteDoc, doc, getDocsFromServer, onSnapshot, setDoc } from 'firebase/firestore';
import { getFirebaseClient } from './client';

// 동기화 공간(spaceId)에 해당하는 Firestore 할 일 컬렉션 참조를 반환합니다.
function todoCollection() {
  const { firestore, spaceId } = getFirebaseClient();
  return collection(firestore, 'mp3_spaces', spaceId, 'todos');
}

// Firestore 조회 결과를 앱에서 사용하는 할 일 객체 배열로 변환합니다.
function parseSnapshot(snapshot) {
  return snapshot.docs.map((item) => {
    const data = item.data();
    return {
      id: item.id,
      title: data.title,
      completed: data.completed,
      updatedAt: data.updatedAt,
    };
  });
}

// 서버의 할 일 변경을 실시간 구독하고 결과를 콜백으로 전달합니다.
export function watchServerTodos(onData, onError) {
  return onSnapshot(
    todoCollection(),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
      onData(parseSnapshot(snapshot));
    },
    onError
  );
}

// Firestore 서버에서 현재 할 일 목록을 직접 조회합니다.
export async function fetchServerTodos() {
  const snapshot = await getDocsFromServer(todoCollection());
  return parseSnapshot(snapshot);
}

// 할 일의 삭제 여부에 따라 서버 문서를 삭제하거나 저장합니다.
export async function uploadTodo(todo) {
  const ref = doc(todoCollection(), todo.id);
  if (todo.deleted) {
    await deleteDoc(ref);
  } else {
    await setDoc(ref, {
      title: todo.title,
      completed: todo.completed,
      updatedAt: todo.updatedAt,
    });
  }
}
