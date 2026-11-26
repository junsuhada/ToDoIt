const MAX_CANDIDATES = 30;
const MAX_TITLE_LENGTH = 120;

function normalizeLine(value) {
  if (typeof value !== 'string') return '';
  let text = value.normalize('NFKC').trim();
  text = text.replace(/^(?:[□☐☑✓✔•●◦▪▫\-*]+\s*)+/, '');
  text = text.replace(/^(?:\d{1,2}[.)]\s*|\(\d{1,2}\)\s*)/, '');
  text = text.replace(/^\s*\[(?:\s|x|X|v|V|✓)\]\s*/, '');
  return text.replace(/\s+/g, ' ').trim();
}

function isHeading(text) {
  return /^(?:오늘(?:의)?\s*할\s*일|할\s*일\s*목록|메모|목록|to\s*-?\s*do(?:\s*list)?|tasks?|checklist)\s*[:：]?$/i.test(text)
    || /^\d{4}[./-]\d{1,2}[./-]\d{1,2}\s*$/.test(text);
}

export function parseOcrCandidates(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return [];
  const seen = new Set();
  const items = [];
  for (const line of rawText.split(/\r?\n/)) {
    const title = normalizeLine(line);
    if (!title || isHeading(title)) continue;
    if (title.length > MAX_TITLE_LENGTH) continue;
    const key = title.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(title);
    if (items.length >= MAX_CANDIDATES) break;
  }
  return items;
}

export const OCR_LIMITS = { maxCandidates: MAX_CANDIDATES, maxTitleLength: MAX_TITLE_LENGTH };
