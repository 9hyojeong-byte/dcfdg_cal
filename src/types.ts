export interface ScheduleEvent {
  id: string; // Google Sheet row index, or a unique UUID
  title: string;
  date: string; // YYYY-MM-DD (Start Date)
  endDate?: string | null; // YYYY-MM-DD (End Date)
  startTime: string | null; // HH:MM, or part like "1부" etc
  endTime: string | null; // HH:MM
  description: string | null;
  createdAt: string;
  location?: string | null; // Location (딥스, 성남, 파라, 수원, 북항, 자유일정)
  company?: string; // DB company 값. 희선캘린더에서 넘어온 일정은 'deephee' (저장 시 그대로 유지)
  attendees?: string | null; // Comma-separated or similar string of attendee names
  deepTankUsage?: string | null; // 딥탱크 이용시간: "전반부이", "후반부이" 등
  sharedMemo?: string | null; // 비밀번호 없이 누구나 쓸 수 있는 공유 메모
  sharedMemoVersion?: number; // 공유 메모 낙관적 동시성 제어용 버전 번호
}

export interface GoogleSheetConfig {
  spreadsheetId: string;
  sheetName: string;
}


// 발사대구함: 벙을 열 수 없는 사람이 "이 날 벙 열어주세요" 하고 올리는 간이 요청
export interface LaunchRequest {
  id: string;
  date: string; // YYYY-MM-DD
  location: string | null; // null = 장소 상관없음
  timeSlots: string[]; // "3부" 같은 부 이름 또는 "19:00" 같은 정각. 빈 배열 = 시간 상관없음
  message: string | null; // 한마디
  requester: string; // 요청자 닉네임
  supporters: string[]; // "저도요"를 누른 사람들 (누른 순서대로)
  createdAt: string;
}
