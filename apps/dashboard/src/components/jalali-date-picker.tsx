import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addJalaliMonth,
  formatJalaliLong,
  getJalaliMonthLength,
  getMonthStartOffset,
  gregorianToJalaliParts,
  isGregorianDateInRange,
  jalaliToGregorianIso,
  PERSIAN_MONTH_NAMES,
  PERSIAN_WEEKDAY_LABELS,
  toPersianDigits,
} from '../lib/jalali';

type JalaliDatePickerProps = {
  value: string;
  minDate: string;
  maxDate: string;
  onChange: (payload: { gregorian: string; label: string }) => void;
};

export function JalaliDatePicker({
  value,
  minDate,
  maxDate,
  onChange,
}: JalaliDatePickerProps) {
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const initialParts = useMemo(
    () => gregorianToJalaliParts(value || maxDate),
    [maxDate, value],
  );
  const [isOpen, setIsOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState({
    jy: initialParts.jy,
    jm: initialParts.jm,
  });

  useEffect(() => {
    setViewMonth({
      jy: initialParts.jy,
      jm: initialParts.jm,
    });
  }, [initialParts.jm, initialParts.jy]);

  useEffect(() => {
    function closePopover() {
      setIsOpen(false);
    }

    function handlePointerOutside(event: MouseEvent | TouchEvent | PointerEvent) {
      if (!pickerRef.current?.contains(event.target as Node)) {
        closePopover();
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        closePopover();
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handlePointerOutside);
      document.addEventListener('touchstart', handlePointerOutside, {
        passive: true,
      });
      document.addEventListener('keydown', handleEscape);
    }

    return () => {
      document.removeEventListener('mousedown', handlePointerOutside);
      document.removeEventListener('touchstart', handlePointerOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen]);

  const monthDays = getJalaliMonthLength(viewMonth.jy, viewMonth.jm);
  const startOffset = getMonthStartOffset(viewMonth.jy, viewMonth.jm);
  const days = Array.from({ length: startOffset + monthDays }, (_, index) => {
    if (index < startOffset) {
      return null;
    }

    const day = index - startOffset + 1;
    const gregorian = jalaliToGregorianIso({
      jy: viewMonth.jy,
      jm: viewMonth.jm,
      jd: day,
    });

    return {
      day,
      gregorian,
      disabled: !isGregorianDateInRange(gregorian, minDate, maxDate),
    };
  });

  const previousMonth = addJalaliMonth(viewMonth, -1);
  const nextMonth = addJalaliMonth(viewMonth, 1);
  const canGoPrevious = isGregorianDateInRange(
    jalaliToGregorianIso({
      jy: previousMonth.jy,
      jm: previousMonth.jm,
      jd: getJalaliMonthLength(previousMonth.jy, previousMonth.jm),
    }),
    minDate,
    maxDate,
  );
  const canGoNext = isGregorianDateInRange(
    jalaliToGregorianIso({
      jy: nextMonth.jy,
      jm: nextMonth.jm,
      jd: 1,
    }),
    minDate,
    maxDate,
  );

  const selectedLabel = value
    ? formatJalaliLong(gregorianToJalaliParts(value))
    : 'تاریخ روایت را انتخاب کنید';

  return (
    <div className="jalali-picker" ref={pickerRef}>
      <button
        aria-expanded={isOpen}
        className="jalali-trigger"
        onClick={() => setIsOpen((current) => !current)}
        type="button"
      >
        <span>{selectedLabel}</span>
        <strong>{toPersianDigits('▾')}</strong>
      </button>

      {isOpen ? (
        <div className="jalali-popover">
          <div className="jalali-head">
            <button
              className="ghost-button mini-button"
              disabled={!canGoNext}
              onClick={() => setViewMonth(nextMonth)}
              type="button"
            >
              ‹
            </button>
            <strong>
              {PERSIAN_MONTH_NAMES[viewMonth.jm - 1]} {toPersianDigits(viewMonth.jy)}
            </strong>
            <button
              className="ghost-button mini-button"
              disabled={!canGoPrevious}
              onClick={() => setViewMonth(previousMonth)}
              type="button"
            >
              ›
            </button>
          </div>

          <div className="jalali-weekdays">
            {PERSIAN_WEEKDAY_LABELS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>

          <div className="jalali-grid">
            {days.map((item, index) =>
              item ? (
                <button
                  key={`${item.gregorian}-${index}`}
                  className={`jalali-day${item.gregorian === value ? ' is-selected' : ''}`}
                  disabled={item.disabled}
                  onClick={() => {
                    onChange({
                      gregorian: item.gregorian,
                      label: formatJalaliLong(
                        gregorianToJalaliParts(item.gregorian),
                      ),
                    });
                    setIsOpen(false);
                  }}
                  type="button"
                >
                  {toPersianDigits(item.day)}
                </button>
              ) : (
                <span key={`empty-${index}`} className="jalali-day empty" />
              ),
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
