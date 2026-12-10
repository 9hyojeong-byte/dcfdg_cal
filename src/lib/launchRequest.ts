import { LaunchRequest } from '../types';
import { LOCATION_SESSION_TIMES, isPastDate } from './timeUtils';

// 발사대구함에서 고를 수 있는 장소. null = 상관없음. 자유일정은 "벙 열어주세요"와 맞지 않아 뺐다.
export const REQUEST_LOCATIONS = ['딥스', '파라', '성남', '수원', '북항'] as const;

// 부가 없는 장소(또는 장소 상관없음)에서 고를 수 있는 정각 시간
export const REQUEST_HOURS = Array.from({ length: 18 }, (_, i) => `${String(i + 6).padStart(2, '0')}:00`);

/** 이 장소에서 고를 수 있는 부 목록. 부가 없는 장소면 null (정각 시간으로 고른다). */
export function getRequestSessions(location: string | null): string[] | null {
  if (!location) return null;
  const times = LOCATION_SESSION_TIMES[location];
  return times ? Object.keys(times) : null;
}

/** 고른 부·시간을 화면용으로 줄인다: "3·4부", "19·20시", 비어 있으면 "시간 상관없음" */
export function formatTimeSlots(slots: string[]): string {
  if (slots.length === 0) return '시간 상관없음';
  if (slots.every((s) => s.endsWith('부'))) {
    return `${slots.map((s) => s.replace('부', '')).join('·')}부`;
  }
  return `${slots.map((s) => String(parseInt(s, 10))).join('·')}시`;
}

/** 부는 번호 순, 시간은 이른 순으로 정렬 */
export function sortTimeSlots(slots: string[]): string[] {
  return [...slots].sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
}

export function isActiveRequest(request: LaunchRequest): boolean {
  return !isPastDate(request.date);
}
