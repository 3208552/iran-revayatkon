const PERSIAN_DIGIT_MAP: Record<string, string> = {
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

const jalaliDateFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

const jalaliDateTimeFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const persianNumberFormatter = new Intl.NumberFormat('fa-IR');

function isValidDate(date: Date) {
  return !Number.isNaN(date.getTime());
}

function pad(value: number) {
  return String(value).padStart(2, '0');
}

function div(a: number, b: number) {
  return Math.floor(a / b);
}

function jalaliToGregorian(year: number, month: number, day: number) {
  let jy = year - 979;
  const jm = month - 1;
  const jd = day - 1;

  let jDayNo =
    365 * jy +
    div(jy, 33) * 8 +
    div((jy % 33) + 3, 4);

  for (let index = 0; index < jm; index += 1) {
    jDayNo += index < 6 ? 31 : 30;
  }

  jDayNo += jd;

  let gDayNo = jDayNo + 79;
  let gy = 1600 + 400 * div(gDayNo, 146097);
  gDayNo %= 146097;

  let leap = true;
  if (gDayNo >= 36525) {
    gDayNo -= 1;
    gy += 100 * div(gDayNo, 36524);
    gDayNo %= 36524;

    if (gDayNo >= 365) {
      gDayNo += 1;
    } else {
      leap = false;
    }
  }

  gy += 4 * div(gDayNo, 1461);
  gDayNo %= 1461;

  if (gDayNo >= 366) {
    leap = false;
    gDayNo -= 1;
    gy += div(gDayNo, 365);
    gDayNo %= 365;
  }

  const daysInMonth = [
    31,
    leap ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  let gm = 0;
  while (gm < daysInMonth.length && gDayNo >= daysInMonth[gm]) {
    gDayNo -= daysInMonth[gm];
    gm += 1;
  }

  return {
    year: gy,
    month: gm + 1,
    day: gDayNo + 1,
  };
}

export function normalizePersianDigits(value: string) {
  return value.replace(/[۰-۹]/g, (digit) => PERSIAN_DIGIT_MAP[digit] ?? digit);
}

export function toPersianNumber(value: number | string) {
  const numericValue = typeof value === 'number' ? value : Number(value);
  if (!Number.isNaN(numericValue) && String(value).trim() !== '') {
    return persianNumberFormatter.format(numericValue);
  }

  return String(value).replace(/\d/g, (digit) =>
    persianNumberFormatter.format(Number(digit)),
  );
}

export function formatJalaliDate(value?: string | Date | null) {
  if (!value) {
    return 'ثبت نشده';
  }

  const date = value instanceof Date ? value : new Date(value);
  if (!isValidDate(date)) {
    return String(value);
  }

  return jalaliDateFormatter.format(date);
}

export function formatJalaliDateTime(value?: string | Date | null) {
  if (!value) {
    return 'ثبت نشده';
  }

  const date = value instanceof Date ? value : new Date(value);
  if (!isValidDate(date)) {
    return String(value);
  }

  return jalaliDateTimeFormatter.format(date);
}

export function jalaliInputToIso(
  input: string,
  boundary: 'start' | 'end' = 'start',
) {
  const normalized = normalizePersianDigits(input.trim())
    .replace(/\./g, '/')
    .replace(/-/g, '/');

  if (!normalized) {
    return null;
  }

  const [yearValue, monthValue, dayValue] = normalized
    .split('/')
    .map((part) => Number(part.trim()));

  if (
    !Number.isInteger(yearValue) ||
    !Number.isInteger(monthValue) ||
    !Number.isInteger(dayValue) ||
    monthValue < 1 ||
    monthValue > 12 ||
    dayValue < 1 ||
    dayValue > 31
  ) {
    return null;
  }

  const gregorian = jalaliToGregorian(yearValue, monthValue, dayValue);
  const candidate = new Date(
    Date.UTC(
      gregorian.year,
      gregorian.month - 1,
      gregorian.day,
      boundary === 'start' ? 0 : 23,
      boundary === 'start' ? 0 : 59,
      boundary === 'start' ? 0 : 59,
      boundary === 'start' ? 0 : 999,
    ),
  );

  if (!isValidDate(candidate)) {
    return null;
  }

  const verificationParts = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  })
    .format(candidate)
    .split('/')
    .map(normalizePersianDigits);

  const expected = [yearValue, monthValue, dayValue].map((part) => String(part));
  if (
    verificationParts.length === 3 &&
    verificationParts.join('-') !== expected.join('-')
  ) {
    return null;
  }

  return candidate.toISOString();
}

export function formatDateRangeLabel(from?: string | null, to?: string | null) {
  if (!from && !to) {
    return 'همه تاریخ‌ها';
  }

  if (from && to) {
    return `${formatJalaliDate(from)} تا ${formatJalaliDate(to)}`;
  }

  if (from) {
    return `از ${formatJalaliDate(from)}`;
  }

  return `تا ${formatJalaliDate(to)}`;
}

export function formatJalaliCompact(value?: string | null) {
  if (!value) {
    return 'ثبت نشده';
  }

  const date = new Date(value);
  if (!isValidDate(date)) {
    return String(value);
  }

  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((part) => part.type === 'year')?.value ?? '';
  const month = parts.find((part) => part.type === 'month')?.value ?? '';
  const day = parts.find((part) => part.type === 'day')?.value ?? '';

  return [year, month, day].filter(Boolean).join('/');
}

export function formatGregorianDateInput(value?: string | null) {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (!isValidDate(date)) {
    return '';
  }

  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}
