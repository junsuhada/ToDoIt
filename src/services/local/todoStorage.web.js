// 웹 환경에서 미지원 SQLite 기능 호출 시 안내 오류를 발생시키는 대체 모듈입니다.
// 웹에서 저장소 기능이 호출되면 지원하지 않는다는 오류를 반환합니다.
const unsupported = async () => {
  throw new Error('MP3 SQLite 버전은 Android 또는 iOS의 Expo Go에서 실행해 주세요. 웹 실행은 지원하지 않습니다.');
};

// 모바일 전용 저장소 함수 대신 웹에서는 공통 오류 함수를 연결합니다.
export const loadTodos = unsupported;
export const addStoredTodo = unsupported;
export const editStoredTodo = unsupported;
export const toggleStoredTodo = unsupported;
export const removeStoredTodo = unsupported;
export const loadPendingTodos = unsupported;
export const getPendingCount = unsupported;
export const acknowledgeStoredUpload = unsupported;
export const applyRemoteTodos = unsupported;
