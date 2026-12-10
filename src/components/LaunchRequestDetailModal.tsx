import React, { useState } from 'react';
import { X, Rocket, Calendar, Clock, MapPin, Hand, Trash2, Sparkles } from 'lucide-react';
import { LaunchRequest } from '../types';
import { formatTimeSlots, getRequestSessions } from '../lib/launchRequest';
import { LOCATION_SESSION_TIMES } from '../lib/timeUtils';

interface LaunchRequestDetailModalProps {
  request: LaunchRequest;
  onClose: () => void;
  onSupport: (nickname: string, password?: string) => void;
  onCancelSupport: (nickname: string) => void;
  onDelete: () => void;
  onOpenEvent: () => void;
}

function formatKoreanDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
  return `${m}월 ${d}일 (${dayNames[new Date(y, m - 1, d).getDay()]})`;
}

// 발사대구함 상세: 누가 원하는지 보고, "저도요"를 누르거나, 벙을 열 사람이 "제가 열게요"를 누른다.
export default function LaunchRequestDetailModal({
  request,
  onClose,
  onSupport,
  onCancelSupport,
  onDelete,
  onOpenEvent,
}: LaunchRequestDetailModalProps) {
  const [name, setName] = useState(() => localStorage.getItem('lastAttendeeName') || '');
  const [password, setPassword] = useState(() => localStorage.getItem('lastAttendeePassword') || '');

  const everyone = [request.requester, ...request.supporters];

  const handleSupport = () => {
    const trimmed = name.trim();
    if (!trimmed) { alert('닉네임을 입력해주세요.'); return; }
    if (everyone.includes(trimmed)) { alert('이미 가고 싶다고 한 분이에요.'); return; }
    localStorage.setItem('lastAttendeeName', trimmed);
    if (password.trim()) localStorage.setItem('lastAttendeePassword', password.trim());
    onSupport(trimmed, password.trim() || undefined);
  };

  // 부를 골랐으면 실제 시간대도 같이 보여준다 (예: 3부 14:00~17:00)
  const sessions = getRequestSessions(request.location);
  const slotDetails = sessions && request.location
    ? request.timeSlots.map((s) => `${s} ${LOCATION_SESSION_TIMES[request.location!]?.[s] ?? ''}`.trim())
    : [];

  return (
    <div className="fixed inset-0 bg-[#1E293B]/70 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
      <div className="bg-[#FFFDF5] rounded-t-3xl sm:rounded-3xl w-full max-w-md overflow-hidden border-2 border-[#1E293B] shadow-pop-lg flex flex-col max-h-[92vh] animate-slide-up sm:animate-pop-in">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b-2 border-[#1E293B] bg-white shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 border-[#1E293B] bg-[#EF4444] text-white text-[11px] font-extrabold shadow-pop-sm">
            <Rocket className="w-3.5 h-3.5" strokeWidth={2.5} />
            발사대구함
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={onDelete}
              className="w-8 h-8 rounded-full border-2 border-[#1E293B] bg-[#F1F5F9] hover:bg-pink-50 flex items-center justify-center transition cursor-pointer"
              title="발사대구함 삭제"
              aria-label="발사대구함 삭제"
            >
              <Trash2 className="w-4 h-4 text-[#1E293B]" strokeWidth={2.5} />
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full border-2 border-[#1E293B] bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center transition cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-4 h-4 text-[#1E293B]" strokeWidth={2.5} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="space-y-2">
            <h2 className="font-display text-lg font-extrabold text-[#1E293B] leading-snug break-all">
              {request.message || `${request.requester} 님이 벙을 기다려요`}
            </h2>
            <div className="flex flex-wrap gap-1.5">
              <span className="flex items-center gap-1.5 bg-[#F1F5F9] px-3 py-1.5 rounded-full border border-[#E2E8F0] text-xs font-bold text-[#64748B]">
                <Calendar className="w-3.5 h-3.5 text-[#94A3B8]" strokeWidth={2} />
                {formatKoreanDate(request.date)}
              </span>
              <span className="flex items-center gap-1.5 bg-[#F1F5F9] px-3 py-1.5 rounded-full border border-[#E2E8F0] text-xs font-bold text-[#64748B]">
                <MapPin className="w-3.5 h-3.5 text-[#94A3B8]" strokeWidth={2} />
                {request.location || '장소 상관없음'}
              </span>
              <span className="flex items-center gap-1.5 bg-[#F1F5F9] px-3 py-1.5 rounded-full border border-[#E2E8F0] text-xs font-bold text-[#64748B]">
                <Clock className="w-3.5 h-3.5 text-[#94A3B8]" strokeWidth={2} />
                {formatTimeSlots(request.timeSlots)}
              </span>
            </div>
            {slotDetails.length > 0 && (
              <p className="text-[11px] font-bold text-[#94A3B8] px-1">{slotDetails.join(' / ')}</p>
            )}
          </div>

          {/* 가고 싶은 사람 */}
          <div className="space-y-2">
            <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
              <Hand className="w-3.5 h-3.5 text-[#EF4444]" />가고 싶은 사람 {everyone.length}명
            </label>
            <div className="flex flex-wrap gap-1.5 bg-white p-3 rounded-xl border-2 border-[#E2E8F0]">
              <span className="px-3 py-1.5 border-2 rounded-full text-xs font-extrabold bg-red-50 border-[#EF4444] text-red-700">
                🙋 {request.requester} (요청자)
              </span>
              {request.supporters.map((n) => (
                <button
                  key={n}
                  onClick={() => { if (window.confirm(`"${n}" 님의 저도요를 취소할까요?`)) onCancelSupport(n); }}
                  className="flex items-center gap-1 px-3 py-1.5 border-2 rounded-full text-xs font-extrabold transition group cursor-pointer bg-white border-[#FCA5A5] text-red-700 hover:bg-pink-50"
                  title="저도요 취소"
                >
                  <span>{n}</span>
                  <X className="w-3 h-3 opacity-60 group-hover:opacity-100" strokeWidth={2.5} />
                </button>
              ))}
            </div>
          </div>

          {/* 저도요 */}
          <div className="space-y-2 bg-white p-4 rounded-xl border-2 border-[#E2E8F0]">
            <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#EF4444]" />저도요! (벙이 열리면 참석자로 들어가요)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={10}
                placeholder="이름 입력 (예: 길동)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); handleSupport(); } }}
                className="flex-1 min-w-0 px-3 py-2.5 border-2 border-[#CBD5E1] bg-white rounded-full text-xs font-bold text-[#1E293B] input-geo transition placeholder:text-[#94A3B8]"
              />
              <button
                type="button"
                onClick={handleSupport}
                className="px-4 py-2.5 bg-white text-[#B91C1C] font-extrabold text-xs rounded-full border-2 border-[#1E293B] shadow-pop-sm btn-candy cursor-pointer whitespace-nowrap"
              >
                🙋 저도요
              </button>
            </div>
            <input
              type="password"
              maxLength={20}
              placeholder="비밀번호 (선택, 나중에 본인 취소 시 필요)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2.5 border-2 border-[#CBD5E1] bg-white rounded-full text-xs font-bold text-[#1E293B] input-geo transition placeholder:text-[#94A3B8]"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-5 border-t-2 border-[#1E293B] bg-white shrink-0 space-y-2">
          <button
            onClick={onOpenEvent}
            className="w-full py-3 bg-[#8B5CF6] text-white font-extrabold text-sm rounded-full border-2 border-[#1E293B] shadow-pop btn-candy cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Rocket className="w-4 h-4" strokeWidth={2.5} />
            제가 열게요
          </button>
          <p className="text-[10px] font-bold text-[#94A3B8] text-center">
            벙을 만들면 이 발사대구함은 사라지고, 가고 싶은 {everyone.length}명이 참석자로 들어가요.
          </p>
        </div>
      </div>
    </div>
  );
}
