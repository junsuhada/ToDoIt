// SQLite DB 연결을 재사용하고 CRUD·동기화 저장소 함수에 접근하는 창구입니다.
import * as SQLite from 'expo-sqlite';
import {
  initializeTodoTable, selectTodos, insertTodo as insertRow,
  updateTodoTitle as updateTitle, toggleTodoCompleted as toggleRow,
  deleteTodo as deleteRow,
} from './todoRepository.mjs';
import {
  selectPendingTodos, countPendingTodos, acknowledgeUpload, mergeServerSnapshot,
} from './todoSyncRepository.mjs';

export const TODO_DATABASE_NAME = 'todo-it-mp2.db';
let databasePromise = null;

// SQLite 데이터베이스를 열고 테이블을 초기화한 연결을 재사용합니다.
async function getDatabase() {
  if (databasePromise === null) {
    databasePromise = (async () => {
      const db = await SQLite.openDatabaseAsync(TODO_DATABASE_NAME);
      await initializeTodoTable(db);
      return db;
    })().catch((error) => {
      databasePromise = null;
      throw error;
    });
  }
  return databasePromise;
}

// 저장된 할 일 목록을 조회합니다.
export async function loadTodos() {
  return selectTodos(await getDatabase());
}

// 새 할 일 하나를 SQLite에 저장합니다.
export async function addStoredTodo(todo) {
  return insertRow(await getDatabase(), todo);
}

// 여러 할 일을 단일 트랜잭션으로 일괄 저장합니다.
export async function addStoredTodos(todos) {
  const db = await getDatabase();
  return db.withExclusiveTransactionAsync(async (tx) => {
    for (const todo of todos) await insertRow(tx, todo);
  });
}

// 지정한 할 일의 제목을 수정합니다.
export async function editStoredTodo(id, title) {
  return updateTitle(await getDatabase(), id, title);
}

// 지정한 할 일의 완료 상태를 변경합니다.
export async function toggleStoredTodo(id) {
  return toggleRow(await getDatabase(), id);
}

// 지정한 할 일을 삭제 상태로 변경합니다.
export async function removeStoredTodo(id) {
  return deleteRow(await getDatabase(), id);
}

// Firebase에 업로드할 미동기화 할 일 목록을 조회합니다.
export async function loadPendingTodos() {
  return selectPendingTodos(await getDatabase());
}

// 미동기화 할 일의 개수를 조회합니다.
export async function getPendingCount() {
  return countPendingTodos(await getDatabase());
}

// Firebase 업로드 완료를 SQLite에 반영합니다.
export async function acknowledgeStoredUpload(todo) {
  return acknowledgeUpload(await getDatabase(), todo);
}

// Firebase에서 내려온 할 일 목록을 SQLite와 병합합니다.
export async function applyRemoteTodos(remoteTodos) {
  return mergeServerSnapshot(await getDatabase(), remoteTodos);
}
