// SQLite 할 일 테이블을 생성·관리하고 일반 할 일 CRUD SQL을 실행합니다.
// 할 일 테이블을 생성하고 기존 테이블에 누락된 동기화 컬럼을 추가합니다.
export async function initializeTodoTable(db) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL CHECK (length(trim(title)) > 0),
      completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
      updatedAt INTEGER NOT NULL DEFAULT 0,
      dirty INTEGER NOT NULL DEFAULT 1,
      deleted INTEGER NOT NULL DEFAULT 0
    );
  `);

  const columns = await db.getAllAsync('PRAGMA table_info(todos)');
  const names = new Set(columns.map((column) => column.name));
  if (!names.has('updatedAt')) {
    await db.execAsync('ALTER TABLE todos ADD COLUMN updatedAt INTEGER NOT NULL DEFAULT 0');
  }
  if (!names.has('dirty')) {
    await db.execAsync('ALTER TABLE todos ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1');
  }
  if (!names.has('deleted')) {
    await db.execAsync('ALTER TABLE todos ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0');
  }
  await db.runAsync('UPDATE todos SET updatedAt = ? WHERE updatedAt = 0', Date.now());
}

// 삭제되지 않은 할 일 목록을 SQLite에서 조회합니다.
export async function selectTodos(db) {
  const rows = await db.getAllAsync(
    'SELECT id, title, completed FROM todos WHERE deleted = 0 ORDER BY rowid DESC'
  );
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    completed: row.completed === 1,
  }));
}

// 새 할 일을 SQLite에 추가하고 미동기화 상태로 표시합니다.
export async function insertTodo(db, todo) {
  await db.runAsync(
    'INSERT INTO todos (id, title, completed, updatedAt, dirty, deleted) VALUES (?, ?, ?, ?, 1, 0)',
    todo.id, todo.title, todo.completed ? 1 : 0, Date.now()
  );
}

// 할 일 제목을 수정하고 서버 업로드가 필요한 상태로 표시합니다.
export async function updateTodoTitle(db, id, title) {
  await db.runAsync(
    'UPDATE todos SET title = ?, updatedAt = MAX(updatedAt + 1, ?), dirty = 1 WHERE id = ? AND deleted = 0',
    title, Date.now(), id
  );
}

// 할 일의 완료 여부를 전환하고 미동기화 상태로 표시합니다.
export async function toggleTodoCompleted(db, id) {
  await db.runAsync(
    'UPDATE todos SET completed = 1 - completed, updatedAt = MAX(updatedAt + 1, ?), dirty = 1 WHERE id = ? AND deleted = 0',
    Date.now(), id
  );
}

// 서버 동기화를 위해 할 일을 즉시 지우지 않고 삭제 상태로 표시합니다.
export async function deleteTodo(db, id) {
  await db.runAsync(
    'UPDATE todos SET deleted = 1, updatedAt = MAX(updatedAt + 1, ?), dirty = 1 WHERE id = ?',
    Date.now(), id
  );
}
