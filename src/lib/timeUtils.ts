/**
 * Formats a time string cleanly. Handles raw 24h formats ("15:00"), sessions ("1부"),
 * and ugly Google Sheets serial dates (e.g. "1899-12-30T06:32:08.000Z").
 */
export function formatTime(timeStr: string | null | undefined): string {
  if (!timeStr) return '';

  const trimmed = timeStr.trim();
  if (!trimmed) return '';

  // If it's a known session like "1부", "2부", "3부", "4부", "5부", return as-is
  const sessions = ['1부', '2부', '3부', '4부', '5부'];
  if (sessions.includes(trimmed)) {
    return trimmed;
  }

  // If it's a standard clean HH:MM or HH:MM:SS format
  const simpleTimeRegex = /^([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?$/;
  if (simpleTimeRegex.test(trimmed)) {
    const match = trimmed.match(simpleTimeRegex);
    if (match) {
      const h = match[1].padStart(2, '0');
      const m = match[2];
      return `${h}:${m}`;
    }
  }

  // If it's an ISO date string or contains the 1899 base date from Google Sheets
  if (trimmed.includes('1899-12-30') || /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(trimmed)) {
    try {
      const date = new Date(trimmed);
      if (!isNaN(date.getTime())) {
        const h = String(date.getHours()).padStart(2, '0');
        const m = String(date.getMinutes()).padStart(2, '0');
        return `${h}:${m}`;
      }
    } catch (e) {
      console.error("Failed to parse ISO time string:", trimmed, e);
    }
  }

  // Fallback: search for any "HH:MM" pattern in the string
  const timePatternMatch = trimmed.match(/(\d{1,2}):(\d{2})/);
  if (timePatternMatch) {
    const h = timePatternMatch[1].padStart(2, '0');
    const m = timePatternMatch[2];
    return `${h}:${m}`;
  }

  return trimmed;
}

/**
 * Normalizes an hour string like "12시" or "12" or "12:00" into just "12시" for the dropdown selector
 */
export function normalizeToHourLabel(timeStr: string | null | undefined): string {
  const formatted = formatTime(timeStr);
  if (!formatted) return '12시';

  if (formatted.includes(':')) {
    const parts = formatted.split(':');
    const h = parseInt(parts[0], 10);
    if (!isNaN(h) && h >= 0 && h < 24) {
      return `${h}시`;
    }
  }

  const numericMatch = formatted.match(/^(\d+)시?$/);
  if (numericMatch) {
    return `${numericMatch[1]}시`;
  }

  return '12시';
}

/**
 * Returns today's date string in local timezone as YYYY-MM-DD
 */
export function getTodayDateStr(): string {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Checks if the given YYYY-MM-DD date string is before today
 */
export function isPastDate(dateStr: string): boolean {
  if (!dateStr) return false;
  const todayStr = getTodayDateStr();
  return dateStr < todayStr;
}

/**
 * 부 단위로 운영하는 장소별 각 부의 실제 시간대 (라분캘린더 기준).
 * 일정에는 "1부" 같은 부 이름만 저장하고, 시간대는 벙주 메모 자동 입력 등에 쓴다.
 */
export const LOCATION_SESSION_TIMES: Record<string, Record<string, string>> = {
  '딥스': { '1부': '8:00~11:00', '2부': '11:00~14:00', '3부': '14:00~17:00', '4부': '17:00~20:00', '5부': '20:00~23:00' },
  '파라': { '1부': '8:00~11:00', '2부': '11:00~14:00', '3부': '14:00~17:00', '4부': '17:00~20:00', '5부': '20:00~23:00' },
  '북항': { '1부': '12:10~14:40', '2부': '15:10~17:40', '3부': '18:10~20:40' },
};
