import React, { useState, useEffect } from 'react';
import { X, Calendar, Clock, AlignLeft, Check, MapPin, User, Waves, Lock } from 'lucide-react';
import { ScheduleEvent } from '../types';
import { formatTime, normalizeToHourLabel, LOCATION_SESSION_TIMES } from '../lib/timeUtils';
import { LOCATION_COLORS } from '../lib/locationColors';
import { getAttendeesList, getAuthorName } from '../lib/authors';

interface EventFormProps {
  selectedDate: string;
  editingEvent: ScheduleEvent | null;
  onSave: (event: Omit<ScheduleEvent, 'createdAt'>, password?: string) => void;
  onCancel: () => void;
  // 발사대구함에서 "제가 열게요"로 열었을 때 미리 채울 값 (요청한 날짜·장소·첫 번째 부/시간)
  prefill?: { date: string; location: string | null; slot: string | null } | null;
}

const LOCATIONS = ['딥스', '성남', '파라', '수원', '북항', '자유일정'] as const;
type LocationType = typeof LOCATIONS[number];
const SESSIONS = ['1부', '2부', '3부', '4부', '5부'] as const;
const BUKHANG_SESSIONS = Object.keys(LOCATION_SESSION_TIMES['북항']);

// 정각 대신 "부"를 골라 시간을 정하는 장소
function usesSessions(loc: string): boolean {
  return loc === '딥스' || loc === '파라' || loc === '북항';
}

function getSessions(loc: string): readonly string[] {
  return loc === '북항' ? BUKHANG_SESSIONS : SESSIONS;
}
const HOURS = Array.from({ length: 24 }, (_, i) => `${i}시`);

const DEEP_TANK_MEMO: Record<string, string> = {
  '전반부이': '30분 빠른입장',
  '후반부이': '30분 늦은입장',
};

// 장소별 입장료 (평일 / 주말). 여기 없는 장소는 입장료를 넣지 않는다.
const ENTRY_FEES: Record<string, { weekday: string; weekend: string }> = {
  '딥스': { weekday: '48,000원', weekend: '66,000원' },
  '파라': { weekday: '47,000원', weekend: '67,000원' },
};

// YYYY-MM-DD 날짜가 토·일요일인지 (공휴일은 따로 판단하지 않는다)
function isWeekendDate(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return false;
  const day = new Date(y, m - 1, d).getDay();
  return day === 0 || day === 6;
}

// 벙주 메모 자동 문구: "부 시간대, 부이 입장 안내, 입장료"
// (예: "8:00~11:00, 30분 빠른입장, 입장료 48,000원")
function buildAutoMemo(loc: string, sess: string, deepTank: string | null, allDay: boolean, weekend: boolean): string {
  const parts: string[] = [];
  if (!allDay) {
    const range = LOCATION_SESSION_TIMES[loc]?.[sess];
    if (range) parts.push(range);
  }
  if ((loc === '딥스' || loc === '파라') && deepTank && DEEP_TANK_MEMO[deepTank]) {
    parts.push(DEEP_TANK_MEMO[deepTank]);
  }
  const fee = ENTRY_FEES[loc];
  if (fee) parts.push(`입장료 ${weekend ? fee.weekend : fee.weekday}`);
  return parts.join(', ');
}

// 앱이 자동으로 넣을 수 있는 메모 문구 전체. 메모가 이 중 하나면 직접 쓴 게 아니라고 보고 갈아끼운다.
const AUTO_MEMOS = new Set<string>(Object.values(DEEP_TANK_MEMO));
for (const loc of new Set([...Object.keys(LOCATION_SESSION_TIMES), ...Object.keys(ENTRY_FEES)])) {
  for (const sess of Object.keys(LOCATION_SESSION_TIMES[loc] ?? { '1부': '' })) {
    for (const deepTank of [null, ...Object.keys(DEEP_TANK_MEMO)]) {
      for (const allDay of [false, true]) {
        for (const weekend of [false, true]) {
          AUTO_MEMOS.add(buildAutoMemo(loc, sess, deepTank, allDay, weekend));
        }
      }
    }
  }
}

function buildAutoTitle(
  authorName: string,
  loc: string,
  sess: string,
  hr: string,
  deepTank: string | null,
  allDay: boolean
): string {
  const parts: string[] = [];
  const trimmedAuthor = authorName.trim();
  if (trimmedAuthor) {
    parts.push(trimmedAuthor);
  }
  parts.push(loc);

  const timeStr = allDay ? '하루종일' : (usesSessions(loc) ? sess : hr);
  parts.push(timeStr);

  if (!allDay && (loc === '딥스' || loc === '파라') && deepTank) {
    if (deepTank === '전반부이' || deepTank === '전반') {
      parts.push('전반');
      parts.push('빠입');
    } else if (deepTank === '후반부이' || deepTank === '후반') {
      parts.push('후반');
      parts.push('늦입');
    }
  }

  return parts.join('/');
}

export default function EventForm({ selectedDate, editingEvent, onSave, onCancel, prefill }: EventFormProps) {
  const [author, setAuthor] = useState('');
  const [title, setTitle] = useState('');
  const [isTitleUserModified, setIsTitleUserModified] = useState(false);
  const [date, setDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [location, setLocation] = useState<LocationType>('딥스');
  const [isAllDay, setIsAllDay] = useState(false);
  const [session, setSession] = useState('1부');
  const [hour, setHour] = useState('12시');
  const [deepTankUsage, setDeepTankUsage] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [password, setPassword] = useState('');

  useEffect(() => {
    // 저장되었던 작성자 또는 마지막 참석자 이름 가져오기
    const savedName = localStorage.getItem('lastAuthorName') || localStorage.getItem('lastAttendeeName') || '';

    if (editingEvent) {
      setTitle(editingEvent.title);
      setIsTitleUserModified(true); // 기존 수정 건은 유저 수정 상태로 유지
      setDate(editingEvent.date);
      setEndDate(editingEvent.endDate || editingEvent.date);
      setDescription(editingEvent.description || '');
      setDeepTankUsage(editingEvent.deepTankUsage || null);

      const realAuthorName = getAuthorName(editingEvent.attendees);
      setAuthor(realAuthorName || savedName);

      let detLocation: LocationType = '딥스';
      if (editingEvent.location && LOCATIONS.includes(editingEvent.location as any)) {
        detLocation = editingEvent.location as LocationType;
      } else {
        const fullText = `${editingEvent.title} ${editingEvent.description || ''}`;
        if (fullText.includes('성남')) detLocation = '성남';
        else if (fullText.includes('파라')) detLocation = '파라';
        else if (fullText.includes('수원')) detLocation = '수원';
        else if (fullText.includes('북항')) detLocation = '북항';
        else if (fullText.includes('자유일정')) detLocation = '자유일정';
      }
      setLocation(detLocation);

      // '자유일정'은 특정 시각이 의미 없는 타입이라, 저장된 시각 데이터가
      // 남아있어도 무시하고 항상 하루 종일로 로드한다.
      const isDayAll = detLocation === '자유일정' || !editingEvent.startTime;
      setIsAllDay(isDayAll);
      if (!isDayAll && editingEvent.startTime) {
        const raw = editingEvent.startTime;
        if (usesSessions(detLocation)) {
          setSession(getSessions(detLocation).includes(raw) ? raw : '1부');
        } else {
          setHour(normalizeToHourLabel(raw));
        }
      } else {
        setSession('1부');
        setHour('12시');
      }
    } else {
      // 발사대구함에서 열었으면 요청한 날짜·장소·첫 번째 부(또는 시간)로 시작한다.
      const initDate = prefill?.date || selectedDate;
      const initLocation: LocationType =
        prefill?.location && LOCATIONS.includes(prefill.location as any) ? (prefill.location as LocationType) : '딥스';
      const slot = prefill?.slot ?? null;
      const initSession = slot && usesSessions(initLocation) && getSessions(initLocation).includes(slot) ? slot : '1부';
      const initHour = slot && !usesSessions(initLocation) && slot.includes(':') ? normalizeToHourLabel(slot) : '12시';

      setDate(initDate); setEndDate(initDate); setLocation(initLocation);
      setIsAllDay(false); setSession(initSession); setHour(initHour); setDeepTankUsage(null);
      setDescription(buildAutoMemo(initLocation, initSession, null, false, isWeekendDate(initDate)));
      setPassword('');
      setAuthor(savedName);
      setIsTitleUserModified(false);

      // 새 일정 초기 자동 제목 설정
      const initialAuthor = savedName.trim() || '';
      const initialTitle = buildAutoTitle(initialAuthor, initLocation, initSession, initHour, null, false);
      setTitle(initialTitle);
    }
  }, [editingEvent, selectedDate, prefill]);

  // 부·부이·장소·하루종일 선택이 바뀌면 벙주 메모를 자동 문구로 다시 채운다.
  // 메모가 비어 있거나 이전 자동 문구 그대로일 때만 바꾸고, 직접 쓴 메모는 건드리지 않는다.
  const applyAutoMemo = (loc: string, sess: string, deepTank: string | null, allDay: boolean, dateStr: string = date) => {
    if (description.trim() && !AUTO_MEMOS.has(description)) return;
    setDescription(buildAutoMemo(loc, sess, deepTank, allDay, isWeekendDate(dateStr)));
  };

  const handleDeepTankClick = (option: string) => {
    const next = deepTankUsage === option ? null : option;
    setDeepTankUsage(next);
    applyAutoMemo(location, session, next, isAllDay);
  };

  const handleSessionClick = (sess: string) => {
    setSession(sess);
    applyAutoMemo(location, sess, deepTankUsage, isAllDay);
  };

  // 작성자/장소/시간/딥탱크 이용시간 변경 시 제목 자동 연결 ("작성자명/장소/시간/전반/빠입")
  useEffect(() => {
    if (!editingEvent && !isTitleUserModified) {
      const autoTitle = buildAutoTitle(author, location, session, hour, deepTankUsage, isAllDay);
      setTitle(autoTitle);
    }
  }, [author, location, session, hour, deepTankUsage, isAllDay, isTitleUserModified, editingEvent]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) { alert('일정 제목과 날짜는 필수입니다.'); return; }
    if (endDate && endDate < date) {
      alert('종료 날짜는 시작 날짜보다 빠를 수 없습니다.');
      return;
    }

    const trimmedAuthor = author.trim();
    if (trimmedAuthor) {
      localStorage.setItem('lastAuthorName', trimmedAuthor);
      localStorage.setItem('lastAttendeeName', trimmedAuthor);
    }

    let combinedAttendees: string | null = null;
    if (editingEvent && editingEvent.attendees) {
      const existingList = getAttendeesList(editingEvent.attendees);
      const realAuthorName = getAuthorName(editingEvent.attendees);
      // 배열의 첫 번째 자리를 무조건 제거하는 대신, 실제 작성자 이름과 일치하는
      // 항목을 찾아서 제거한다 (참석자 순서가 어긋나 있어도 작성자 정보가
      // 다른 사람 이름으로 덮어써지지 않도록).
      const rest = existingList.filter(s => s !== realAuthorName && s !== trimmedAuthor);
      combinedAttendees = trimmedAuthor ? [trimmedAuthor, ...rest].join(', ') : (rest.join(', ') || null);
    } else {
      combinedAttendees = trimmedAuthor || null;
    }

    let finalStartTime: string | null = null;
    if (!isAllDay) {
      if (usesSessions(location)) {
        finalStartTime = session;
      } else {
        const hNum = parseInt(hour.replace('시', ''), 10);
        finalStartTime = `${String(hNum).padStart(2, '0')}:00`;
      }
    }

    onSave(
      {
        ...editingEvent,
        id: editingEvent?.id || crypto.randomUUID(),
        title: title.trim(),
        date,
        endDate: endDate && endDate !== date ? endDate : null,
        startTime: finalStartTime,
        endTime: editingEvent ? editingEvent.endTime : null,
        deepTankUsage: (location === '딥스' || location === '파라') ? (deepTankUsage || null) : null,
        description: description.trim() || null,
        location,
        attendees: combinedAttendees,
      },
      editingEvent ? undefined : password
    );
  };

  return (
    <div className="fixed inset-0 bg-[#1E293B]/70 z-50 flex items-end sm:items-center justify-center backdrop-blur-sm">
      <div className="bg-[#FFFDF5] rounded-t-3xl sm:rounded-3xl w-full max-w-md overflow-hidden border-2 border-[#1E293B] shadow-pop-lg animate-slide-up sm:animate-pop-in">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b-2 border-[#1E293B] bg-white">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#8B5CF6] border-2 border-[#1E293B] flex items-center justify-center shadow-pop-sm">
              <Calendar className="w-4 h-4 text-white" strokeWidth={2.5} />
            </div>
            <h3 className="font-display font-extrabold text-[#1E293B] text-lg tracking-tight">
              {editingEvent ? '일정 수정' : '새 일정 추가'}
            </h3>
          </div>
          <button
            onClick={onCancel}
            className="w-8 h-8 rounded-full border-2 border-[#1E293B] bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4 text-[#1E293B]" strokeWidth={2.5} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">

          {/* 1. Author */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
              <User className="w-3.5 h-3.5 text-[#8B5CF6]" />작성자명 (첫 참석자로 자동 등록됩니다)
            </label>
            <input
              type="text"
              placeholder="예: 홍길동"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              className="w-full px-4 py-3 border-2 border-[#CBD5E1] bg-white rounded-xl text-sm font-semibold text-[#1E293B] input-geo transition placeholder:text-[#94A3B8]"
              autoFocus
            />
          </div>

          {/* 비밀번호 (선택) - 새 일정을 만들 때만 설정 가능. 설정해두면
              나중에 이 일정을 수정/삭제할 때 이 비밀번호를 입력해야 함. */}
          {!editingEvent && (
            <div className="space-y-1.5">
              <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-[#8B5CF6]" />비밀번호 (선택, 나중에 수정/삭제 시 필요)
              </label>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={20}
                placeholder="설정 안 하면 누구나 수정/삭제 가능 (숫자)"
                value={password}
                onChange={(e) => setPassword(e.target.value.replace(/[^0-9]/g, ''))}
                className="w-full px-4 py-3 border-2 border-[#CBD5E1] bg-white rounded-xl text-sm font-semibold text-[#1E293B] input-geo transition placeholder:text-[#94A3B8]"
              />
            </div>
          )}

          {/* 2. Date Selection */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {location === '자유일정' ? '시작 날짜 *' : '날짜 *'}
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  applyAutoMemo(location, session, deepTankUsage, isAllDay, e.target.value);
                  if (location !== '자유일정' || !endDate || endDate < e.target.value) {
                    setEndDate(e.target.value);
                  }
                }}
                className="w-full px-4 py-3 border-2 border-[#CBD5E1] bg-white rounded-xl text-sm font-semibold text-[#1E293B] input-geo transition"
              />
            </div>

            {location === '자유일정' && (
              <div className="space-y-1.5 animate-fade-in">
                <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />종료 날짜 *
                </label>
                <input
                  type="date"
                  required
                  value={endDate || date}
                  onChange={(e) => setEndDate(e.target.value)}
                  min={date}
                  className="w-full px-4 py-3 border-2 border-[#CBD5E1] bg-white rounded-xl text-sm font-semibold text-[#1E293B] input-geo transition"
                />
              </div>
            )}
          </div>

          {/* 3. Location */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />장소 *
            </label>
            <div className="flex gap-1.5 flex-wrap">
              {LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => {
                    const isEnteringFreeSchedule = loc === '자유일정' && location !== '자유일정';
                    const isLeavingFreeSchedule = loc !== '자유일정' && location === '자유일정';

                    setLocation(loc);
                    if (usesSessions(loc)) {
                      setSession('1부');
                    }
                    if (loc !== '딥스' && loc !== '파라') {
                      setHour('12시');
                      setDeepTankUsage(null); // 딥탱크가 없는 장소를 고르면 딥탱크 사용시간 초기화
                    }
                    // 자동으로 넣은 메모는 장소가 바뀌면 새 장소·1부 기준으로 다시 채운다.
                    if (loc !== location) {
                      const nextAllDay = isEnteringFreeSchedule ? true : isLeavingFreeSchedule ? false : isAllDay;
                      const nextDeepTank = loc === '딥스' || loc === '파라' ? deepTankUsage : null;
                      applyAutoMemo(loc, usesSessions(loc) ? '1부' : session, nextDeepTank, nextAllDay);
                    }
                    if (loc !== '자유일정') {
                      setEndDate(date);
                    }

                    // '자유일정'은 특정 시각이 의미 없는 타입이라 항상 하루 종일로 고정,
                    // 다른 타입으로 되돌아가면 다시 시각을 고를 수 있도록 되돌린다.
                    if (isEnteringFreeSchedule) {
                      setIsAllDay(true);
                    } else if (isLeavingFreeSchedule) {
                      setIsAllDay(false);
                    }
                  }}
                  className={`px-3.5 py-2 text-[11px] font-extrabold rounded-full border-2 transition cursor-pointer
                    ${location === loc
                      ? `${LOCATION_COLORS[loc].bg} text-white border-[#1E293B] shadow-pop-sm`
                      : `bg-white text-[#64748B] border-[#CBD5E1] ${LOCATION_COLORS[loc].hoverBorder} ${LOCATION_COLORS[loc].hoverText}`}`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Time Selection */}
          {!isAllDay && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                {usesSessions(location) ? (
                  <>
                    <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest">
                      시간 (부 선택) *
                    </label>
                    <div className="flex gap-1.5">
                      {getSessions(location).map((sess) => (
                        <button
                          key={sess}
                          type="button"
                          onClick={() => handleSessionClick(sess)}
                          className={`flex-1 py-2.5 text-xs font-extrabold rounded-full border-2 transition cursor-pointer
                            ${session === sess
                              ? 'bg-[#FBBF24] text-[#1E293B] border-[#1E293B] shadow-pop-sm'
                              : 'bg-white text-[#64748B] border-[#CBD5E1] hover:border-[#FBBF24]'}`}
                        >
                          {sess}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest">
                      시간 (정각 단위) *
                    </label>
                    <select
                      value={hour}
                      onChange={(e) => setHour(e.target.value)}
                      className="w-full px-4 py-3 border-2 border-[#CBD5E1] bg-white rounded-xl text-sm font-semibold text-[#1E293B] input-geo transition appearance-none cursor-pointer"
                    >
                      {HOURS.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </>
                )}
              </div>

              {/* 딥탱크 이용시간 (전반부이 / 후반부이) - 딥스 또는 파라 일때만 표시 */}
              {(location === '딥스' || location === '파라') && (
                <div className="space-y-1.5 bg-sky-50/60 p-3 rounded-2xl border-2 border-sky-200 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-extrabold text-sky-900 uppercase tracking-widest flex items-center gap-1">
                      <Waves className="w-3.5 h-3.5 text-[#38BDF8]" strokeWidth={2.5} />
                      딥탱크 이용시간
                    </label>
                    {deepTankUsage && (
                      <button
                        type="button"
                        onClick={() => handleDeepTankClick(deepTankUsage)}
                        className="text-[10px] font-bold text-sky-700 hover:underline cursor-pointer"
                      >
                        선택 해제
                      </button>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {['전반부이', '후반부이'].map((option) => (
                      <button
                        key={option}
                        type="button"
                        onClick={() => handleDeepTankClick(option)}
                        className={`flex-1 py-2 text-xs font-extrabold rounded-xl border-2 transition cursor-pointer flex items-center justify-center gap-1
                          ${deepTankUsage === option
                            ? 'bg-[#38BDF8] text-[#1E293B] border-[#1E293B] shadow-pop-sm font-black'
                            : 'bg-white text-[#64748B] border-[#CBD5E1] hover:border-[#38BDF8]'}`}
                      >
                        <span>{option}</span>
                        {deepTankUsage === option && <Check className="w-3.5 h-3.5 text-[#1E293B]" strokeWidth={3} />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* All Day Toggle (자유일정은 항상 하루 종일이라 토글 자체를 숨김) */}
          {location !== '자유일정' && (
            <div className="flex items-center justify-between py-3 px-4 bg-white rounded-xl border-2 border-[#E2E8F0]">
              <span className="text-xs font-bold text-[#1E293B] flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#64748B]" strokeWidth={2} />
                하루 종일 진행
              </span>
              <button
                type="button"
                onClick={() => {
                  const nextAllDay = !isAllDay;
                  setIsAllDay(nextAllDay);
                  applyAutoMemo(location, session, deepTankUsage, nextAllDay);
                }}
                className={`w-12 h-6 rounded-full border-2 border-[#1E293B] relative flex items-center transition-colors cursor-pointer
                  ${isAllDay ? 'bg-[#8B5CF6]' : 'bg-[#E2E8F0]'}`}
              >
                <span className={`w-4 h-4 rounded-full bg-white border border-[#1E293B] shadow-sm transition-transform absolute
                  ${isAllDay ? 'translate-x-6' : 'translate-x-1'}`} />
              </button>
            </div>
          )}

          {/* 5. Title */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest">
                일정 제목 *
              </label>
              {isTitleUserModified && !editingEvent && (
                <button
                  type="button"
                  onClick={() => setIsTitleUserModified(false)}
                  className="text-[10px] font-bold text-[#8B5CF6] hover:underline cursor-pointer"
                >
                  자동 제목으로 초기화
                </button>
              )}
            </div>
            <input
              type="text"
              required
              placeholder="예: 범고래/수원/3시 또는 범고래/딥스/1부/전반/빠입"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setIsTitleUserModified(true);
              }}
              className="w-full px-4 py-3 border-2 border-[#CBD5E1] bg-white rounded-xl text-sm font-semibold text-[#1E293B] input-geo transition placeholder:text-[#94A3B8]"
            />
          </div>

          {/* 6. Description */}
          <div className="space-y-1.5">
            <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
              <AlignLeft className="w-3.5 h-3.5" />벙주 메모
            </label>
            <textarea
              placeholder="추가 메모를 입력하세요"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="w-full px-4 py-3 border-2 border-[#CBD5E1] bg-white rounded-xl text-sm font-semibold text-[#1E293B] input-geo transition resize-none placeholder:text-[#94A3B8]"
            />
          </div>

          {/* 7. Action Buttons */}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-3 bg-white border-2 border-[#1E293B] text-[#1E293B] font-bold text-sm rounded-full shadow-pop-sm btn-candy cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              className="flex-1 py-3 bg-[#8B5CF6] border-2 border-[#1E293B] text-white font-bold text-sm rounded-full shadow-pop btn-candy cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" strokeWidth={2.5} />
              저장하기
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
