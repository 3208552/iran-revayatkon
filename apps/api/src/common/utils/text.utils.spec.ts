import {
  createHeuristicSummary,
  extractKeywords,
  normalizePersianText,
  similarityScore,
} from './text.utils';

describe('text utils', () => {
  it('normalizes Persian characters consistently', () => {
    expect(normalizePersianText('يك روايت درباره پشتيباني')).toBe(
      'یک روایت درباره پشتیبانی',
    );
  });

  it('extracts keywords from a narrative', () => {
    const keywords = extractKeywords(
      'مردم شهر برای پشتیبانی جبهه آذوقه و لباس ارسال کردند و پشتیبانی مردمی ادامه داشت.',
    );

    expect(keywords).toContain('پشتیبانی');
  });

  it('creates a non-zero similarity score for related texts', () => {
    const score = similarityScore(
      'روایت رزمنده از جبهه و عملیات در شهر',
      'خاطره عملیات جبهه و پشتیبانی شهر توسط رزمنده',
    );

    expect(score).toBeGreaterThan(0);
  });

  it('builds a concise summary', () => {
    expect(
      createHeuristicSummary('روایت اول. روایت دوم. روایت سوم. روایت چهارم.'),
    ).toContain('روایت اول');
  });
});
