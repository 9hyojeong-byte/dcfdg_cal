import React, { useEffect, useState } from 'react';
import { X, Megaphone, Pencil } from 'lucide-react';
import { fetchNotice, saveNotice, AppNotice } from '../lib/supabaseApi';
import { linkifyText } from '../lib/linkify';

interface NoticeModalProps {
  onClose: () => void;
  // 공지 작성·수정 전에 관리 비밀번호를 확인한다. 통과하면 true.
  onRequestEditPermission: () => Promise<boolean>;
}

function formatUpdatedAt(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} 수정`;
}

// 공지사항 팝업. 누구나 읽을 수 있고, 관리 비밀번호를 입력해야 작성·수정할 수 있다.
export default function NoticeModal({ onClose, onRequestEditPermission }: NoticeModalProps) {
  const [notice, setNotice] = useState<AppNotice | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchNotice()
      .then((n) => { if (!cancelled) setNotice(n); })
      .catch((err) => { console.error('공지 불러오기 실패:', err); if (!cancelled) setLoadError(true); });
    return () => { cancelled = true; };
  }, []);

  const startEdit = async () => {
    const allowed = await onRequestEditPermission();
    if (!allowed) return;
    setDraft(notice?.content ?? '');
    setSaveError(false);
    setIsEditing(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveError(false);
    try {
      const saved = await saveNotice(draft.trim());
      setNotice(saved);
      setIsEditing(false);
    } catch (err) {
      console.error('공지 저장 실패:', err);
      setSaveError(true);
    } finally {
      setIsSaving(false);
    }
  };

  const isLoading = !notice && !loadError;
  const content = notice?.content ?? '';

  return (
    <div
      className="fixed inset-0 bg-[#1E293B]/70 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm"
      onClick={() => { if (!isEditing) onClose(); }}
    >
      <div
        className="bg-[#FFFDF5] rounded-t-3xl sm:rounded-3xl w-full max-w-md border-2 border-[#1E293B] shadow-pop-lg flex flex-col max-h-[90vh] animate-pop-in overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-[#FBBF24] border-b-2 border-[#1E293B] shrink-0">
          <span className="flex items-center gap-1.5 font-display text-base font-extrabold text-[#1E293B]">
            <Megaphone className="w-4 h-4" strokeWidth={2.5} />
            공지사항
          </span>
          <div className="flex items-center gap-2">
            {!isEditing && notice && (
              <button
                onClick={startEdit}
                type="button"
                className="flex items-center gap-1 px-3 h-8 rounded-full bg-white border-2 border-[#1E293B] shadow-pop-sm text-[11px] font-extrabold text-[#1E293B] btn-candy cursor-pointer"
                title={content ? '공지 수정' : '공지 작성'}
              >
                <Pencil className="w-3 h-3" strokeWidth={2.5} />
                {content ? '수정' : '작성'}
              </button>
            )}
            <button
              onClick={onClose}
              type="button"
              className="w-8 h-8 rounded-full bg-white border-2 border-[#1E293B] shadow-pop-sm flex items-center justify-center btn-candy cursor-pointer"
              aria-label="닫기"
            >
              <X className="w-4 h-4 text-[#1E293B]" strokeWidth={2.5} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          {isEditing ? (
            <div className="space-y-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={12}
                autoFocus
                placeholder="공지사항을 적어주세요. 줄바꿈과 이모지가 그대로 보여요."
                className="w-full px-4 py-3 border-2 border-[#CBD5E1] bg-white rounded-xl text-sm font-medium leading-relaxed text-[#1E293B] input-geo transition placeholder:text-[#94A3B8] resize-none"
              />
              {saveError && (
                <p className="text-xs font-bold text-red-500 px-1">저장하지 못했어요. 잠시 후 다시 시도해주세요.</p>
              )}
            </div>
          ) : isLoading ? (
            <p className="text-xs font-bold text-[#64748B] py-10 text-center">불러오는 중…</p>
          ) : loadError ? (
            <p className="text-xs font-bold text-red-500 py-10 text-center">공지를 불러오지 못했어요.</p>
          ) : content ? (
            <div className="space-y-2">
              <div className="bg-white rounded-2xl border-2 border-[#1E293B] px-4 py-3 text-sm font-medium leading-relaxed text-[#1E293B] whitespace-pre-wrap break-words">
                {linkifyText(content)}
              </div>
              {notice?.updatedAt && (
                <p className="text-[10px] font-bold text-[#94A3B8] text-right px-1">{formatUpdatedAt(notice.updatedAt)}</p>
              )}
            </div>
          ) : (
            <p className="text-xs font-bold text-[#64748B] py-10 text-center">아직 등록된 공지가 없어요.</p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 pb-5 pt-1 shrink-0">
          {isEditing ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                disabled={isSaving}
                className="flex-1 py-3 bg-white text-[#1E293B] font-bold text-xs rounded-full border-2 border-[#1E293B] shadow-pop-sm btn-candy cursor-pointer disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex-1 py-3 bg-[#8B5CF6] text-white font-extrabold text-xs rounded-full border-2 border-[#1E293B] shadow-pop-sm hover:bg-[#7C3AED] btn-candy cursor-pointer disabled:opacity-50"
              >
                {isSaving ? '저장 중…' : '저장'}
              </button>
            </div>
          ) : (
            <button
              onClick={onClose}
              className="w-full py-3 bg-[#8B5CF6] text-white font-extrabold text-xs rounded-full border-2 border-[#1E293B] shadow-pop-sm hover:bg-[#7C3AED] btn-candy cursor-pointer"
            >
              확인
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
