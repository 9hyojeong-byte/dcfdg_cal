import React from 'react';
import { Rocket, Hand } from 'lucide-react';
import { LaunchRequest } from '../types';
import { formatTimeSlots } from '../lib/launchRequest';

const formatBadgeDate = (dateStr: string) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dayNames = ['일', '월', '화', '수', '목', '금', '토'];
  return `${m}/${d} (${dayNames[new Date(y, m - 1, d).getDay()]})`;
};

// 리스트에 보이는 발사대구함 카드. 일반 벙 카드와 구분되게 빨간 점선 테두리로 그린다.
export default function LaunchRequestCard({
  request,
  onClick,
}: {
  request: LaunchRequest;
  onClick: (r: LaunchRequest) => void;
}) {
  const wantCount = 1 + request.supporters.length; // 요청자 포함

  return (
    <div
      onClick={() => onClick(request)}
      className="relative bg-red-50 rounded-2xl border-2 border-dashed border-[#EF4444] flex items-start gap-3 p-3.5 cursor-pointer hover:bg-red-100/60 transition"
    >
      <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#EF4444] border-2 border-white" />
      <div className="bg-[#EF4444] text-white border-2 border-[#1E293B] py-2 px-1.5 rounded-xl text-center shrink-0 min-w-[84px] flex flex-col items-center justify-center gap-1">
        <p className="text-[11px] font-extrabold leading-none whitespace-nowrap">{formatBadgeDate(request.date)}</p>
        <p className="text-[11px] font-black leading-none truncate max-w-[76px]">{request.location || '장소 무관'}</p>
        <p className="text-[11px] font-bold leading-none truncate max-w-[76px]">{formatTimeSlots(request.timeSlots)}</p>
      </div>
      <div className="flex-1 min-w-0 self-center">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#EF4444] text-white text-[10px] font-extrabold rounded-full border-2 border-[#1E293B]">
          <Rocket className="w-3 h-3" strokeWidth={2.5} />
          발사대구함
        </span>
        <p className="text-sm font-extrabold text-[#1E293B] leading-snug break-all mt-1">
          {request.message || `${request.requester} 님이 벙을 기다려요`}
        </p>
        <div className="mt-1.5 flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-bold text-[#64748B]">요청 · {request.requester}</span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-white text-[#B91C1C] text-[10px] font-extrabold rounded-full border-2 border-[#EF4444]">
            <Hand className="w-3 h-3" strokeWidth={2.5} />
            가고 싶어요 {wantCount}명
          </span>
        </div>
      </div>
    </div>
  );
}
