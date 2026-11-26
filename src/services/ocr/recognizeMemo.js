import { parseOcrCandidates } from '@/utils/ocrCandidates.mjs';

export async function recognizeMemo(uri, detector = 'korean') {
  if (typeof uri !== 'string' || !uri.trim()) {
    throw new Error('인식할 사진을 불러오지 못했습니다. 다시 촬영하거나 선택해 주세요.');
  }

  let TextRecognition;
  let TextRecognitionScript;
  try {
    const module = require('@react-native-ml-kit/text-recognition');
    TextRecognition = module.default;
    TextRecognitionScript = module.TextRecognitionScript;
  } catch (error) {
    throw new Error('온디바이스 OCR 모듈을 불러올 수 없습니다. 새 APK를 설치해 주세요.');
  }

  if (typeof TextRecognition?.recognize !== 'function' || !TextRecognitionScript) {
    throw new Error('OCR 네이티브 모듈이 연결되지 않았습니다. APK를 다시 빌드해 주세요.');
  }

  const script = detector === 'latin'
    ? TextRecognitionScript.LATIN
    : TextRecognitionScript.KOREAN;

  const startedAt = Date.now();
  let result;
  try {
    result = await TextRecognition.recognize(uri, script);
  } catch (error) {
    throw new Error(`텍스트 인식 실패: ${error?.message || '알 수 없는 오류'}`);
  }

  const elapsedMs = Math.max(0, Date.now() - startedAt);
  const lines = (Array.isArray(result?.blocks) ? result.blocks : []).flatMap((block) => {
    if (Array.isArray(block?.lines) && block.lines.length > 0) {
      return block.lines.map((line) => line?.text).filter((text) => typeof text === 'string' && text.trim());
    }
    return typeof block?.text === 'string' ? [block.text] : [];
  });
  const recognizedText = lines.length > 0 ? lines.join('\n') : (result?.text || '');

  return {
    candidates: parseOcrCandidates(recognizedText),
    elapsedMs,
  };
}
