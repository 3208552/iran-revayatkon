const PERSIAN_STOP_WORDS = new Set([
  'و',
  'در',
  'به',
  'از',
  'که',
  'با',
  'را',
  'این',
  'آن',
  'برای',
  'یک',
  'شد',
  'بود',
  'است',
  'می',
  'های',
  'هم',
  'تا',
  'اگر',
  'اما',
  'یا',
]);

export function normalizePersianText(text?: string | null): string {
  return (text ?? '')
    .replace(/[ي]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function countWords(text?: string | null): number {
  return normalizePersianText(text)
    .split(' ')
    .map((part) => part.trim())
    .filter(Boolean).length;
}

export function extractKeywords(text: string, count = 6): string[] {
  const terms = normalizePersianText(text)
    .split(' ')
    .filter((term) => term.length > 2 && !PERSIAN_STOP_WORDS.has(term));

  const frequency = new Map<string, number>();
  terms.forEach((term) => {
    frequency.set(term, (frequency.get(term) ?? 0) + 1);
  });

  return [...frequency.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([term]) => term);
}

export function similarityScore(
  baseText: string,
  comparisonText: string,
): number {
  const a = new Set(extractKeywords(baseText, 16));
  const b = new Set(extractKeywords(comparisonText, 16));

  if (!a.size || !b.size) {
    return 0;
  }

  let intersection = 0;
  a.forEach((term) => {
    if (b.has(term)) {
      intersection += 1;
    }
  });

  const union = new Set([...a, ...b]).size;
  return Number((intersection / union).toFixed(2));
}

export function createHeuristicSummary(text: string): string {
  const sentences = text
    .split(/[\n.!؟]+/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  return sentences.slice(0, 3).join('، ').slice(0, 420);
}

export function guessCategory(text: string): string {
  const normalized = normalizePersianText(text);
  if (/زن|مادر|خواهر|همسر/.test(normalized)) {
    return 'نقش زنان';
  }
  if (/شهر|محله|کوچه|خانه/.test(normalized)) {
    return 'شهرها';
  }
  if (/ایست|بازرسی|گشت|نگهبانی/.test(normalized)) {
    return 'ایست بازرسی';
  }
  if (/جبهه|خط|عملیات|رزم/.test(normalized)) {
    return 'جبهه';
  }
  if (/کمک|تدارک|پشتیبانی|ارسال|مردمی/.test(normalized)) {
    return 'پشتیبانی مردمی';
  }
  return 'خاطرات شخصی';
}

export function createTitle(text: string, city?: string | null): string {
  const summary = createHeuristicSummary(text);
  const lead = summary.split('،')[0]?.trim() || 'روایت مردمی';
  return city ? `${lead} | ${city}`.slice(0, 120) : lead.slice(0, 120);
}

export function scoreNarrativeQuality(
  text: string,
  answersCount: number,
): number {
  const normalized = normalizePersianText(text);
  const lengthScore = Math.min(normalized.length / 18, 40);
  const detailScore = Math.min(answersCount * 10, 35);
  const keywordScore = Math.min(extractKeywords(text, 10).length * 3, 25);
  return Math.min(100, Math.round(lengthScore + detailScore + keywordScore));
}
