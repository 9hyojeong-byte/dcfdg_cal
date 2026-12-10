import React from 'react';
import { Flag, Rocket, X } from 'lucide-react';

interface CreateChooserSheetProps {
  onPickEvent: () => void;
  onPickRequest: () => void;
  onClose: () => void;
}

// + 버튼을 누르면 뜨는 선택 시트: 내가 벙을 열지, 발사대구함을 올릴지 고른다.
export default function CreateChooserSheet({ onPickEvent, onPickRequest, onClose }: CreateChooserSheetProps) {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-[#1E293B]/70 z-50 flex items-end sm:items-center justify-center backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-[#FFFDF5] rounded-t-3xl sm:rounded-3xl w-full max-w-md border-2 border-[#1E293B] shadow-pop-lg p-5 space-y-3 animate-slide-up sm:animate-pop-in"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-display font-extrabold text-[#1E293B] text-lg tracking-tight">무엇을 올릴까요?</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full border-2 border-[#1E293B] bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center transition cursor-pointer"
            aria-label="닫기"
          >
            <X className="w-4 h-4 text-[#1E293B]" strokeWidth={2.5} />
          </button>
        </div>

        <button
          onClick={onPickEvent}
          className="w-full flex items-center gap-3 bg-white border-2 border-[#1E293B] rounded-2xl p-4 shadow-pop-sm btn-candy cursor-pointer text-left"
        >
          <span className="w-11 h-11 rounded-full bg-[#8B5CF6] border-2 border-[#1E293B] flex items-center justify-center shrink-0">
            <Flag className="w-5 h-5 text-white" strokeWidth={2.5} />
          </span>
          <span>
            <span className="block text-sm font-extrabold text-[#1E293B]">벙 열기</span>
            <span className="block text-xs font-medium text-[#64748B]">이 날 내가 벙을 열게요</span>
          </span>
        </button>

        <button
          onClick={onPickRequest}
          className="w-full flex items-center gap-3 bg-white border-2 border-[#1E293B] rounded-2xl p-4 shadow-pop-sm btn-candy cursor-pointer text-left"
        >
          <span className="w-11 h-11 rounded-full bg-[#EF4444] border-2 border-[#1E293B] flex items-center justify-center shrink-0">
            <Rocket className="w-5 h-5 text-white" strokeWidth={2.5} />
          </span>
          <span>
            <span className="block text-sm font-extrabold text-[#1E293B]">발사대구함</span>
            <span className="block text-xs font-medium text-[#64748B]">이 날 누가 벙 열어주세요</span>
          </span>
        </button>
      </div>
    </div>
  );
}
