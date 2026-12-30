import { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { MONTHS_BG, formatBgDate, getTodayIso } from '../types/campaign';

interface BgDateInputProps {
  value: string; // ISO YYYY-MM-DD or ''
  onChange: (isoDate: string) => void;
  placeholder?: string;
  min?: string; // ISO YYYY-MM-DD
  allowClear?: boolean;
  ariaLabel?: string;
  className?: string;
}

const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];

function parseBgToIso(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (!match) return null;
  const d = Number(match[1]);
  const m = Number(match[2]);
  const y = Number(match[3]);
  if (y < 2020 || y > 2040 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const test = new Date(Date.UTC(y, m - 1, d));
  if (
    test.getUTCFullYear() !== y ||
    test.getUTCMonth() !== m - 1 ||
    test.getUTCDate() !== d
  ) {
    return null;
  }
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function BgDateInput({
  value,
  onChange,
  placeholder = 'дд.мм.гггг',
  min,
  allowClear = true,
  ariaLabel,
  className = '',
}: BgDateInputProps) {
  const [text, setText] = useState<string>(() => (value ? formatBgDate(value) : ''));
  const [open, setOpen] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const initialParts = useMemo(() => {
    const source = value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : getTodayIso();
    const [y, m] = source.split('-').map(Number);
    return { year: y, month: m };
  }, [value]);

  const [viewYear, setViewYear] = useState<number>(initialParts.year);
  const [viewMonth, setViewMonth] = useState<number>(initialParts.month);

  useEffect(() => {
    setText(value ? formatBgDate(value) : '');
    setInvalid(false);
  }, [value]);

  useEffect(() => {
    if (open) {
      setViewYear(initialParts.year);
      setViewMonth(initialParts.month);
    }
  }, [open, initialParts.year, initialParts.month]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextRaw = e.target.value;
    setText(nextRaw);
    setInvalid(false);
    if (!nextRaw.trim()) {
      if (allowClear) onChange('');
      return;
    }
    const parsed = parseBgToIso(nextRaw);
    if (parsed !== null && parsed.length === 10) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    if (!text.trim()) {
      if (allowClear) {
        onChange('');
        setInvalid(false);
      } else {
        setText(value ? formatBgDate(value) : '');
      }
      return;
    }
    const parsed = parseBgToIso(text);
    if (parsed === null) {
      setInvalid(true);
    } else {
      setInvalid(false);
      onChange(parsed);
      setText(parsed ? formatBgDate(parsed) : '');
    }
  };

  const handleSelectIso = (iso: string) => {
    onChange(iso);
    setText(formatBgDate(iso));
    setInvalid(false);
    setOpen(false);
  };

  const prevMonth = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const gridDays = useMemo(() => {
    const first = new Date(viewYear, viewMonth - 1, 1);
    const offset = (first.getDay() + 6) % 7; // Monday first
    const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
    const cells: ({ iso: string; day: number } | null)[] = [];
    for (let i = 0; i < offset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        iso: `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const todayIso = getTodayIso();

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <input
          type="text"
          inputMode="numeric"
          aria-label={ariaLabel}
          value={text}
          onChange={handleInputChange}
          onBlur={handleBlur}
          placeholder={placeholder}
          maxLength={10}
          className={`w-full font-mono tabular-nums text-xs bg-[#FAF8F4] border rounded-lg pl-3 pr-14 py-2 text-[#132238] placeholder:text-[#8E96A4] focus:outline-none transition-colors ${
            invalid
              ? 'border-[#B4343B] focus:border-[#B4343B]'
              : 'border-[#E5DFD3] focus:border-[#B8924A]'
          }`}
        />

        <div className="absolute right-1.5 flex items-center gap-0.5">
          {allowClear && text && (
            <button
              type="button"
              onClick={() => {
                setText('');
                setInvalid(false);
                onChange('');
              }}
              aria-label="Изчисти датата"
              className="p-1 text-[#7A8494] hover:text-[#132238] rounded transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label="Отвори календар"
            className="p-1 text-[#5A6577] hover:text-[#132238] hover:bg-[#EFEAE0] rounded transition-colors cursor-pointer"
          >
            <Calendar className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {invalid && (
        <p className="text-[12px] text-[#B4343B] mt-1">Използвайте формат дд.мм.гггг</p>
      )}

      {open && (
        <div className="absolute left-0 mt-1.5 z-50 w-72 bg-white border border-[#E5DFD3] rounded-xl shadow-xl p-3">
          {/* Month / Year header */}
          <div className="flex items-center justify-between gap-1 mb-2.5">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Предишен месец"
              className="p-1 text-[#132238] hover:bg-[#FAF8F4] rounded-md cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1">
              <select
                aria-label="Месец"
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="text-xs font-semibold text-[#132238] bg-transparent cursor-pointer focus:outline-none"
              >
                {MONTHS_BG.map((m) => (
                  <option key={m.number} value={m.number}>
                    {m.name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Година"
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="font-mono tabular-nums text-xs font-semibold text-[#132238] bg-transparent cursor-pointer focus:outline-none"
              >
                {[2025, 2026, 2027, 2028, 2029, 2030].map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={nextMonth}
              aria-label="Следващ месец"
              className="p-1 text-[#132238] hover:bg-[#FAF8F4] rounded-md cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Weekday row */}
          <div className="grid grid-cols-7 mb-1">
            {WEEKDAYS_SHORT.map((wd) => (
              <div
                key={wd}
                className="text-center text-[12px] font-semibold text-[#7A8494] py-1"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {gridDays.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} />;
              const isSelected = value === cell.iso;
              const isToday = cell.iso === todayIso;
              const isBeforeMin = Boolean(min && cell.iso < min);

              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={isBeforeMin}
                  onClick={() => handleSelectIso(cell.iso)}
                  className={`h-7 w-7 mx-auto rounded-md font-mono tabular-nums text-xs transition-colors flex items-center justify-center ${
                    isSelected
                      ? 'bg-[#132238] text-white font-semibold'
                      : isToday
                        ? 'bg-[#FAF3E0] text-[#8F6D2E] font-semibold border border-[#DFC68E]'
                        : isBeforeMin
                          ? 'text-[#CBD2DC] cursor-not-allowed'
                          : 'text-[#132238] hover:bg-[#FAF8F4] cursor-pointer'
                  }`}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>

          {/* Footer shortcuts */}
          <div className="mt-2.5 pt-2 border-t border-[#EFEAE0] flex items-center justify-between text-[12px]">
            <button
              type="button"
              onClick={() => handleSelectIso(todayIso)}
              className="font-medium text-[#8F6D2E] hover:text-[#132238] cursor-pointer"
            >
              Днес ({formatBgDate(todayIso)})
            </button>
            {allowClear && (
              <button
                type="button"
                onClick={() => {
                  onChange('');
                  setText('');
                  setOpen(false);
                }}
                className="text-[#5A6577] hover:text-[#132238] cursor-pointer"
              >
                Изчисти
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
