import React, { useState } from 'react';
import { X, Rocket, Calendar, MapPin, User, Lock, MessageSquare } from 'lucide-react';
import { LaunchRequest } from '../types';
import { LOCATION_COLORS } from '../lib/locationColors';
import { REQUEST_LOCATIONS, REQUEST_HOURS, getRequestSessions, sortTimeSlots } from '../lib/launchRequest';

interface LaunchRequestFormProps {
  selectedDate: string;
  onSave: (request: Omit<LaunchRequest, 'supporters' | 'createdAt'>, password?: string) => void;
  onCancel: () => void;
}

const labelClass = 'text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1';
const inputClass = 'w-full px-4 py-3 border-2 border-[#CBD5E1] bg-white rounded-xl text-sm font-semibold text-[#1E293B] input-geo transition placeholder:text-[#94A3B8]';

// 발사대구함 등록 폼. 벙 일정 폼보다 가볍게: 날짜·장소·시간(여러 개)·한마디만 받는다.
export default function LaunchRequestForm({ selectedDate, onSave, onCancel }: LaunchRequestFormProps) {
  const [requester, setRequester] = useState(
    () => localStorage.getItem('lastAttendeeName') || localStorage.getItem('lastAuthorName') || ''
  );
  const [date, setDate] = useState(selectedDate);
  const [location, setLocation] = useState<string | null>(null);
  const [timeSlots, setTimeSlots] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [password, setPassword] = useState('');

  const sessions = getRequestSessions(location);
  const slotOptions = sessions ?? REQUEST_HOURS;
  const slotLabel = (slot: string) => (sessions ? slot : `${parseInt(slot, 10)}시`);

  const handleLocationClick = (loc: string | null) => {
    if (loc === location) return;
    setLocation(loc);
    setTimeSlots([]); // 장소마다 부 체계가 달라서 시간 선택은 새로 한다
  };

  const toggleSlot = (slot: string) => {
    setTimeSlots((prev) => (prev.includes(slot) ? prev.filter((s) => s !== slot) : sortTimeSlots([...prev, slot])));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = requester.trim();
    if (!name) { alert('요청자 닉네임을 입력해주세요.'); return; }
    if (!date) { alert('날짜를 골라주세요.'); return; }
    localStorage.setItem('lastAttendeeName', name);
    onSave(
      {
        id: crypto.randomUUID(),
        date,
        location,
        timeSlots,
        message: message.trim() || null,
        requester: name,
      },
      password || undefined
    );
  };

  const chipBase = 'py-2 text-[11px] font-extrabold rounded-full border-2 transition cursor-pointer';
  const chipOff = 'bg-white text-[#64748B] border-[#CBD5E1] hover:border-[#EF4444]';

  return (
    <div className="fixed inset-0 bg-[#1E293B]/70 z-50 flex items-end sm:items-center justify-center backdrop-blur-sm">
      <div className="bg-[#FFFDF5] rounded-t-3xl sm:rounded-3xl w-full max-w-md overflow-hidden border-2 border-[#1E293B] shadow-pop-lg animate-slide-up sm:animate-pop-in">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b-2 border-[#1E293B] bg-white">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#EF4444] border-2 border-[#1E293B] flex items-center justify-center shadow-pop-sm">
              <Rocket className="w-4 h-4 text-white" strokeWidth={2.5} />
            </div>
            <h3 className="font-display font-extrabold text-[#1E293B] text-lg tracking-tight">발사대구함</h3>
          </div>
          <button
            onClick={onCancel}
            className="w-8 h-8 rounded-full border-2 border-[#1E293B] bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center transition cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-4 h-4 text-[#1E293B]" strokeWidth={2.5} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <p className="text-xs font-bold text-[#64748B] leading-relaxed bg-red-50 border-2 border-red-200 rounded-xl px-3 py-2">
            벙을 열 수 있는 분이 보고 "제가 열게요"를 누르면 벙이 만들어지고, 요청자와 저도요 누른 분들이 참석자로 들어가요.
          </p>

          <div className="space-y-1.5">
            <label className={labelClass}><User className="w-3.5 h-3.5 text-[#EF4444]" />요청자 닉네임 *</label>
            <input type="text" maxLength={10} placeholder="예: 매너티" value={requester} onChange={(e) => setRequester(e.target.value)} className={inputClass} />
          </div>

          <div className="space-y-1.5">
            <label className={labelClass}><Calendar className="w-3.5 h-3.5" />날짜 *</label>
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </div>

          <div className="space-y-1.5">
            <label className={labelClass}><MapPin className="w-3.5 h-3.5" />장소</label>
            <div className="flex gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => handleLocationClick(null)}
                className={`${chipBase} px-3.5 ${location === null ? 'bg-[#1E293B] text-white border-[#1E293B] shadow-pop-sm' : chipOff}`}
              >
                상관없음
              </button>
              {REQUEST_LOCATIONS.map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => handleLocationClick(loc)}
                  className={`${chipBase} px-3.5 ${location === loc
                    ? `${LOCATION_COLORS[loc].bg} text-white border-[#1E293B] shadow-pop-sm`
                    : chipOff}`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className={`${labelClass} justify-between`}>
              <span>{sessions ? '시간 (부 선택, 여러 개 가능)' : '시간 (정각, 여러 개 가능)'}</span>
              <span className="text-[#EF4444] normal-case tracking-normal">
                {timeSlots.length > 0 ? `${timeSlots.length}개 선택` : '상관없음'}
              </span>
            </label>
            <div className={sessions ? 'flex gap-1.5' : 'grid grid-cols-6 gap-1.5'}>
              {slotOptions.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => toggleSlot(slot)}
                  className={`${chipBase} ${sessions ? 'flex-1' : ''} ${timeSlots.includes(slot)
                    ? 'bg-[#FBBF24] text-[#1E293B] border-[#1E293B] shadow-pop-sm'
                    : 'bg-white text-[#64748B] border-[#CBD5E1] hover:border-[#FBBF24]'}`}
                >
                  {slotLabel(slot)}
                </button>
              ))}
            </div>
            {timeSlots.length > 0 && (
              <button type="button" onClick={() => setTimeSlots([])} className="text-[10px] font-bold text-[#64748B] hover:underline cursor-pointer">
                선택 해제 (시간 상관없음)
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <label className={labelClass}><MessageSquare className="w-3.5 h-3.5" />한마디</label>
            <textarea
              rows={2}
              maxLength={200}
              placeholder="예: 딥탱크 연습하고 싶어요"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className={`${inputClass} resize-none`}
            />
          </div>

          <div className="space-y-1.5">
            <label className={labelClass}><Lock className="w-3.5 h-3.5 text-[#EF4444]" />비밀번호 (선택, 나중에 삭제 시 필요)</label>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={20}
              placeholder="설정 안 하면 누구나 삭제 가능 (숫자)"
              value={password}
              onChange={(e) => setPassword(e.target.value.replace(/[^0-9]/g, ''))}
              className={inputClass}
            />
          </div>

          <button
            type="submit"
            className="w-full py-3.5 bg-[#EF4444] text-white font-extrabold text-sm rounded-full border-2 border-[#1E293B] shadow-pop btn-candy cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Rocket className="w-4 h-4" strokeWidth={2.5} />
            발사대 구하기
          </button>
        </form>
      </div>
    </div>
  );
}
