import React, { useState, useEffect } from 'react';
import { X, Calendar, Clock, MapPin, AlignLeft, Users, UserPlus, Sparkles, Link, Waves, MessageSquare, Settings, Edit2, Trash2 } from 'lucide-react';
import { ScheduleEvent } from '../types';
import { formatTime, LOCATION_SESSION_TIMES } from '../lib/timeUtils';
import { getAttendeesList, getAuthorName, getDisplayAttendeesList } from '../lib/authors';
import { linkifyText } from '../lib/linkify';

interface EventDetailModalProps {
  event: ScheduleEvent;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddAttendee: (nickname: string, password?: string) => void;
  onRemoveAttendee: (nickname: string) => void;
  onUpdateSharedMemo: (newMemo: string, baseVersion: number) => Promise<'saved' | 'conflict' | 'error'>;
}

export default function EventDetailModal({ event, onClose, onEdit, onDelete, onAddAttendee, onRemoveAttendee, onUpdateSharedMemo }: EventDetailModalProps) {
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savedMyName, setSavedMyName] = useState('');
  const [savedMyPassword, setSavedMyPassword] = useState('');
  const [showToast, setShowToast] = useState(false);
  const [isEditingMemo, setIsEditingMemo] = useState(false);
  const [memoDraft, setMemoDraft] = useState('');
  const [memoBaseVersion, setMemoBaseVersion] = useState(0);
  const [isSavingMemo, setIsSavingMemo] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleCopyLink = async () => {
    const formattedDate = event.endDate
      ? `${formatKoreanDate(event.date)} ~ ${formatKoreanDate(event.endDate)}`
      : formatKoreanDate(event.date);
    const timeText = event.startTime
      ? `${formatTime(event.startTime)}${event.endTime ? ` ~ ${formatTime(event.endTime)}` : ''}`
      : '하루종일';
    const deepTankText = event.deepTankUsage ? `, 딥탱크: ${event.deepTankUsage}` : '';
    const locationText = event.location || '일반';
    const url = `${window.location.origin}${window.location.pathname}?scheduleId=${event.id}`;
    
    const attendeesList = getAttendeesList(event.attendees);
    const attendeesText = attendeesList.length > 0
      ? `${attendeesList.join(', ')} (${attendeesList.length}명)`
      : '없음';

    const textToCopy = `📅 [프다갤 벙 일정]
• 제목: ${event.title}
• 일시: ${formattedDate} (${timeText}${deepTankText})
• 장소: ${locationText}
• 벙주 메모: ${event.description || '-'}
• 참석자: ${attendeesText}
🔗 링크: ${url}`;

    try {
      await navigator.clipboard.writeText(textToCopy);
      setShowToast(true);
      setTimeout(() => setShowToast(false), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
      alert('링크 복사에 실패했습니다.');
    }
  };

  useEffect(() => {
    const cachedName = localStorage.getItem('lastAttendeeName') || '';
    const cachedPassword = localStorage.getItem('lastAttendeePassword') || '';
    setSavedMyName(cachedName);
    setSavedMyPassword(cachedPassword);
    if (cachedName) setNewName(cachedName);
    if (cachedPassword) setNewPassword(cachedPassword);
  }, []);

  const attendees = getAttendeesList(event.attendees);
  const authorName = getAuthorName(event.attendees);
  const displayAttendees = getDisplayAttendeesList(event.attendees);

  const handleAddAttendee = (name: string, password: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (attendees.includes(trimmed)) { alert('이미 등록된 참석자입니다.'); return; }
    const trimmedPassword = password.trim();
    localStorage.setItem('lastAttendeeName', trimmed);
    if (trimmedPassword) localStorage.setItem('lastAttendeePassword', trimmedPassword);
    setSavedMyName(trimmed);
    setSavedMyPassword(trimmedPassword);
    onAddAttendee(trimmed, trimmedPassword || undefined);
    setNewName('');
  };

  const handleRemoveAttendee = (name: string) => {
    if (name === authorName) return; // 작성자는 참석자 목록에서 제외할 수 없음
    if (!window.confirm(`"${name}" 님을 참석자에서 제외하시겠습니까?`)) return;
    onRemoveAttendee(name);
  };

  const handleMenuEdit = () => {
    setIsMenuOpen(false);
    onEdit();
  };

  const handleMenuDelete = () => {
    setIsMenuOpen(false);
    onDelete();
  };

  const handleStartEditMemo = () => {
    setMemoDraft(event.sharedMemo || '');
    setMemoBaseVersion(event.sharedMemoVersion ?? 0);
    setIsEditingMemo(true);
  };

  const handleSaveMemo = async () => {
    setIsSavingMemo(true);
    const result = await onUpdateSharedMemo(memoDraft, memoBaseVersion);
    setIsSavingMemo(false);
    setIsEditingMemo(false);
    if (result === 'conflict') {
      alert('다른 분이 방금 먼저 저장했어요. 최신 내용으로 다시 불러왔습니다. 필요하면 다시 수정해주세요.');
    } else if (result === 'error') {
      alert('메모 저장 중 오류가 발생했습니다.');
    }
  };

  const formatKoreanDate = (dateStr: string) => {
    try {
      const parts = dateStr.split('-');
      if (parts.length !== 3) return dateStr;
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const date = new Date(year, month, day);
      const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
      const dayOfWeek = dayNames[date.getDay()];
      return `${month + 1}월 ${day}일 (${dayOfWeek})`;
    } catch { return dateStr; }
  };

  // Rotating color for location badge
  const locationColors: Record<string, string> = {
    '딥스':   'bg-[#8B5CF6] text-white',
    '파라':   'bg-[#F472B6] text-white',
    '성남':   'bg-[#FBBF24] text-[#1E293B]',
    '수원':   'bg-[#34D399] text-[#1E293B]',
    '북항':   'bg-[#0891B2] text-white',
    '자유일정':'bg-[#38BDF8] text-[#1E293B]',
  };
  const locColor = locationColors[event.location || ''] || 'bg-[#E2E8F0] text-[#1E293B]';

  return (
    <div className="fixed inset-0 bg-[#1E293B]/70 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm">
      <div className="bg-[#FFFDF5] rounded-t-3xl sm:rounded-3xl w-full max-w-md overflow-hidden border-2 border-[#1E293B] shadow-pop-lg flex flex-col max-h-[92vh] animate-slide-up sm:animate-pop-in relative">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b-2 border-[#1E293B] bg-white shrink-0">
          <div className="flex items-center gap-2">
            <span className={`px-3 py-1.5 rounded-full border-2 border-[#1E293B] text-[10px] font-extrabold uppercase tracking-wider shadow-pop-sm ${locColor}`}>
              {event.location || '일반'}
            </span>
            <span className="text-xs font-bold text-[#94A3B8]">일정 상세</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setIsMenuOpen(true)}
              type="button"
              className="w-8 h-8 rounded-full border-2 border-[#1E293B] bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center transition cursor-pointer"
              title="일정 관리"
            >
              <Settings className="w-4 h-4 text-[#1E293B]" strokeWidth={2.5} />
            </button>
            <button
              onClick={handleCopyLink}
              type="button"
              className="w-8 h-8 rounded-full border-2 border-[#1E293B] bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center transition cursor-pointer"
              title="링크 복사"
            >
              <Link className="w-4 h-4 text-[#1E293B]" strokeWidth={2.5} />
            </button>
            <button
              onClick={onClose}
              type="button"
              className="w-8 h-8 rounded-full border-2 border-[#1E293B] bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4 text-[#1E293B]" strokeWidth={2.5} />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">

          {/* Title Card */}
          <div className="bg-white rounded-2xl border-2 border-[#1E293B] shadow-pop p-4 space-y-3">
            <h2 className="font-display text-xl font-extrabold text-[#1E293B] leading-snug break-all">
              {event.title}
            </h2>
            <div className="flex flex-wrap gap-2">
              <div className="flex items-center gap-1.5 bg-[#F1F5F9] px-3 py-1.5 rounded-full border border-[#E2E8F0] text-xs font-bold text-[#64748B]">
                <Calendar className="w-3.5 h-3.5 text-[#94A3B8]" strokeWidth={2} />
                <span>{formatKoreanDate(event.date)}{event.endDate ? ` ~ ${formatKoreanDate(event.endDate)}` : ''}</span>
              </div>
              <div className="flex items-center gap-1.5 bg-[#F1F5F9] px-3 py-1.5 rounded-full border border-[#E2E8F0] text-xs font-bold text-[#64748B]">
                <Clock className="w-3.5 h-3.5 text-[#94A3B8]" strokeWidth={2} />
                <span>
                  {event.startTime
                    ? `${formatTime(event.startTime)}${event.endTime ? ` ~ ${formatTime(event.endTime)}` : ''}${event.location === '북항' && LOCATION_SESSION_TIMES['북항'][event.startTime] ? ` (${LOCATION_SESSION_TIMES['북항'][event.startTime]})` : ''}`
                    : '하루종일'}
                </span>
              </div>
              {event.deepTankUsage && (
                <div className="flex items-center gap-1.5 bg-sky-50 px-3 py-1.5 rounded-full border border-sky-200 text-xs font-extrabold text-sky-800">
                  <Waves className="w-3.5 h-3.5 text-[#38BDF8]" strokeWidth={2.5} />
                  <span>딥탱크 {event.deepTankUsage}</span>
                </div>
              )}
              {event.location && (
                <div className="flex items-center gap-1.5 bg-violet-50 px-3 py-1.5 rounded-full border border-violet-100 text-xs font-bold text-violet-700">
                  <MapPin className="w-3.5 h-3.5 text-violet-400" strokeWidth={2} />
                  <span>{event.location}</span>
                </div>
              )}
            </div>
          </div>

          {/* Description */}
          {event.description && (
            <div className="space-y-1.5">
              <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
                <AlignLeft className="w-3.5 h-3.5" />벙주 메모
              </label>
              <div className="bg-white p-4 rounded-xl border-2 border-[#E2E8F0] text-sm font-medium text-[#475569] leading-relaxed break-all whitespace-pre-line">
                {linkifyText(event.description)}
              </div>
            </div>
          )}

          {/* Shared Memo - 비밀번호 없이 누구나 쓰는 메모 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
                <MessageSquare className="w-3.5 h-3.5" />공유 메모 (누구나 작성 가능)
              </label>
              {!isEditingMemo && (
                <button
                  type="button"
                  onClick={handleStartEditMemo}
                  className="text-[10px] font-bold text-[#8B5CF6] hover:underline cursor-pointer"
                >
                  {event.sharedMemo ? '수정' : '작성하기'}
                </button>
              )}
            </div>

            {isEditingMemo ? (
              <div className="space-y-2">
                <textarea
                  value={memoDraft}
                  onChange={(e) => setMemoDraft(e.target.value)}
                  rows={4}
                  placeholder="다 같이 볼 수 있는 메모를 자유롭게 남겨보세요"
                  className="w-full px-4 py-3 border-2 border-[#CBD5E1] bg-white rounded-xl text-sm font-semibold text-[#1E293B] input-geo transition resize-none placeholder:text-[#94A3B8]"
                  autoFocus
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingMemo(false)}
                    className="flex-1 py-2 bg-white border-2 border-[#1E293B] text-[#1E293B] font-bold text-xs rounded-full shadow-pop-sm btn-candy cursor-pointer"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveMemo}
                    disabled={isSavingMemo}
                    className="flex-1 py-2 bg-[#8B5CF6] border-2 border-[#1E293B] text-white font-bold text-xs rounded-full shadow-pop-sm btn-candy cursor-pointer disabled:opacity-60"
                  >
                    {isSavingMemo ? '저장 중...' : '저장'}
                  </button>
                </div>
              </div>
            ) : event.sharedMemo ? (
              <div className="bg-white p-4 rounded-xl border-2 border-[#E2E8F0] text-sm font-medium text-[#475569] leading-relaxed break-all whitespace-pre-line">
                {linkifyText(event.sharedMemo)}
              </div>
            ) : (
              <div className="text-center py-5 bg-white rounded-xl border-2 border-dashed border-[#CBD5E1]">
                <p className="text-xs font-bold text-[#94A3B8]">아직 작성된 공유 메모가 없어요.</p>
              </div>
            )}
          </div>

          {/* Attendees */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />참석자 현황
              </label>
              <span className="px-2 py-0.5 bg-[#8B5CF6] text-white text-[10px] font-extrabold rounded-full border-2 border-[#1E293B] shadow-pop-sm">
                {attendees.length}명
              </span>
            </div>

            {attendees.length === 0 ? (
              <div className="text-center py-6 bg-white rounded-xl border-2 border-dashed border-[#CBD5E1]">
                <p className="text-xs font-bold text-[#94A3B8]">아직 등록된 참석자가 없어요.</p>
                <p className="text-[10px] text-[#CBD5E1] mt-0.5">가장 먼저 참석 등록을 해보세요!</p>
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 bg-white p-3 rounded-xl border-2 border-[#E2E8F0] min-h-12">
                {displayAttendees.map((name) => {
                  const isAuthor = name === authorName;
                  if (isAuthor) {
                    return (
                      <span
                        key={name}
                        className="flex items-center gap-1 px-3 py-1.5 border-2 rounded-full text-xs font-extrabold bg-amber-50 border-[#FBBF24] text-amber-900"
                        title="작성자는 참석자 목록에서 제외할 수 없어요"
                      >
                        <span>👑 {name} (작성자)</span>
                      </span>
                    );
                  }
                  return (
                    <button
                      key={name}
                      onClick={() => handleRemoveAttendee(name)}
                      className="flex items-center gap-1 px-3 py-1.5 border-2 rounded-full text-xs font-extrabold transition group cursor-pointer bg-violet-50 border-[#8B5CF6] text-violet-700 hover:bg-pink-50 hover:border-[#F472B6] hover:text-pink-700"
                      title="참석 취소"
                    >
                      <span>{name}</span>
                      <X className="w-3 h-3 opacity-60 group-hover:opacity-100 transition" strokeWidth={2.5} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Add Attendee */}
          <div className="space-y-2 bg-white p-4 rounded-xl border-2 border-[#E2E8F0]">
            <label className="text-[10px] font-extrabold text-[#64748B] uppercase tracking-widest flex items-center gap-1">
              <UserPlus className="w-3.5 h-3.5 text-[#8B5CF6]" />참석자 등록
            </label>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={10}
                placeholder="이름 입력 (예: 길동)"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); handleAddAttendee(newName, newPassword); }}}
                className="flex-1 px-3 py-2.5 border-2 border-[#CBD5E1] bg-white rounded-full text-xs font-bold text-[#1E293B] input-geo transition placeholder:text-[#94A3B8]"
              />
              <button
                type="button"
                onClick={() => handleAddAttendee(newName, newPassword)}
                className="px-4 py-2.5 bg-[#8B5CF6] text-white font-extrabold text-xs rounded-full border-2 border-[#1E293B] shadow-pop-sm btn-candy cursor-pointer"
              >
                등록
              </button>
            </div>

            <input
              type="password"
              maxLength={20}
              placeholder="비밀번호 (선택, 나중에 본인 참석 취소 시 필요)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); handleAddAttendee(newName, newPassword); }}}
              className="w-full px-3 py-2.5 border-2 border-[#CBD5E1] bg-white rounded-full text-xs font-bold text-[#1E293B] input-geo transition placeholder:text-[#94A3B8]"
            />

            {savedMyName && !attendees.includes(savedMyName) && (
              <button
                type="button"
                onClick={() => handleAddAttendee(savedMyName, savedMyPassword)}
                className="text-[10px] font-bold text-[#8B5CF6] hover:text-violet-800 flex items-center gap-1 transition cursor-pointer"
              >
                <Sparkles className="w-3 h-3" strokeWidth={2.5} />
                <span>'{savedMyName}'으로 바로 참석</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-5 border-t-2 border-[#1E293B] bg-white shrink-0">
          <button
            onClick={onClose}
            className="w-full py-3 bg-[#1E293B] text-white font-extrabold text-sm rounded-full border-2 border-[#1E293B] shadow-pop btn-candy cursor-pointer"
          >
            확인 및 닫기
          </button>
        </div>

        {/* 일정 관리 메뉴 (수정/삭제) */}
        {isMenuOpen && (
          <div
            onClick={() => setIsMenuOpen(false)}
            className="absolute inset-0 bg-[#1E293B]/70 z-[60] flex items-center justify-center p-4 backdrop-blur-sm animate-pop-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-[#FFFDF5] rounded-3xl w-full max-w-[280px] border-2 border-[#1E293B] shadow-pop-lg flex flex-col p-5 space-y-4"
            >
              <div className="text-center space-y-1">
                <span className="text-[10px] font-extrabold text-[#8B5CF6] bg-violet-50 border border-violet-200 px-2 py-0.5 rounded-full inline-block">
                  일정 관리
                </span>
                <h4 className="font-display text-sm font-extrabold text-[#1E293B] truncate max-w-full pt-1.5 px-1">
                  {event.title}
                </h4>
              </div>
              <div className="flex flex-col gap-2">
                <button
                  onClick={handleMenuEdit}
                  className="w-full py-2.5 bg-[#8B5CF6] text-white font-extrabold text-xs rounded-full border-2 border-[#1E293B] shadow-pop-sm hover:bg-[#7C3AED] transition btn-candy flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5 text-white" strokeWidth={2.5} />
                  <span>수정하기</span>
                </button>
                <button
                  onClick={handleMenuDelete}
                  className="w-full py-2.5 bg-[#F472B6] text-[#1E293B] font-extrabold text-xs rounded-full border-2 border-[#1E293B] shadow-pop-sm hover:bg-[#F05DA7] transition btn-candy flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 text-[#1E293B]" strokeWidth={2.5} />
                  <span>삭제하기</span>
                </button>
                <button
                  onClick={() => setIsMenuOpen(false)}
                  className="w-full py-2 bg-white text-[#1E293B] font-bold text-xs rounded-full border-2 border-[#1E293B] shadow-pop-sm hover:bg-[#F1F5F9] transition btn-candy cursor-pointer"
                >
                  닫기
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Copy Link Toast Notification */}
        {showToast && (
          <div className="absolute bottom-20 left-1/2 transform -translate-x-1/2 bg-[#1E293B] text-white text-xs font-bold px-4 py-2.5 rounded-full border-2 border-[#1E293B] shadow-pop z-[60] animate-pop-in flex items-center gap-1.5 whitespace-nowrap">
            <span>일정 링크가 복사되었습니다!</span>
            <span>🔗</span>
          </div>
        )}
      </div>
    </div>
  );
}
