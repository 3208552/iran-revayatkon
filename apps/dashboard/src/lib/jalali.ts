import {
  jalaaliMonthLength,
  toGregorian,
  toJalaali,
} from 'jalaali-js';

export type JalaliParts = {
  jy: number;
  jm: number;
  jd: number;
};

export const PERSIAN_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
] as const;

export const PERSIAN_WEEKDAY_LABELS = [
  'ش',
  'ی',
  'د',
  'س',
  'چ',
  'پ',
  'ج',
] as const;

export function toPersianDigits(value: number | string) {
  return String(value).replace(/\d/g, (digit) =>
    Number(digit).toLocaleString('fa-IR'),
  );
}

export function gregorianToJalaliParts(value: string | Date): JalaliParts {
  const date = typeof value === 'string' ? new Date(`${value}T12:00:00`) : value;
  const { jy, jm, jd } = toJalaali(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate(),
  );
  return { jy, jm, jd };
}

export function jalaliToGregorianIso(parts: JalaliParts) {
  const { gy, gm, gd } = toGregorian(parts.jy, parts.jm, parts.jd);
  return `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export function formatJalaliSlash(parts: JalaliParts) {
  return `${toPersianDigits(parts.jy)}/${toPersianDigits(String(parts.jm).padStart(2, '0'))}/${toPersianDigits(String(parts.jd).padStart(2, '0'))}`;
}

export function formatJalaliLong(parts: JalaliParts) {
  return `${toPersianDigits(parts.jd)} ${PERSIAN_MONTH_NAMES[parts.jm - 1]} ${toPersianDigits(parts.jy)}`;
}

export function getJalaliMonthLength(jy: number, jm: number) {
  return jalaaliMonthLength(jy, jm);
}

export function getMonthStartOffset(jy: number, jm: number) {
  const firstDayIso = jalaliToGregorianIso({ jy, jm, jd: 1 });
  const day = new Date(`${firstDayIso}T12:00:00`).getDay();
  return (day + 1) % 7;
}

export function addJalaliMonth(parts: Pick<JalaliParts, 'jy' | 'jm'>, delta: number) {
  const monthIndex = parts.jy * 12 + (parts.jm - 1) + delta;
  const jy = Math.floor(monthIndex / 12);
  const jm = (monthIndex % 12) + 1;
  return { jy, jm };
}

export function isGregorianDateInRange(
  date: string,
  minDate: string,
  maxDate: string,
) {
  return date >= minDate && date <= maxDate;
}
