import { ScheduleEvent, LaunchRequest } from '../types';
import { supabase } from './supabaseClient';
import { getAuthorName } from './authors';

const SCHEDULES_TABLE = 'schedules';
const ATTENDEES_TABLE = 'schedule_attendees';

// 이 앱은 공용 schedules/schedule_attendees 테이블을 여러 업체가 나눠 쓰는 구조이므로,
// 항상 이 코드로만 읽고 쓴다.
const COMPANY_CODE = 'dcfdg';

// 희선캘린더(deephee_cal)에서 "프다갤에도 올리기"로 등록한 일정은 이 표식 참석자가 붙는다.
// 그런 희선 일정도 이 캘린더에 함께 보여준다. 희선 쪽 appConfig.ts의 값과 같아야 한다.
const CROSS_POST_COMPANY = 'deephee';
const CROSS_POST_ATTENDEE = '깍뚜기벙';

interface ScheduleRow {
  id: string;
  title: string;
  description: string | null;
  start_date: string;
  end_date: string | null;
  start_time: string | null;
  end_time: string | null;
  location: string;
  company: string;
  deep_tank_usage: string | null;
  created_at: string;
  shared_memo: string | null;
  shared_memo_version: number;
  schedule_attendees?: { nickname: string }[] | null;
}

function rowToEvent(row: ScheduleRow): ScheduleEvent {
  const nicknames = (row.schedule_attendees ?? []).map((a) => a.nickname);
  return {
    id: row.id,
    title: row.title,
    date: row.start_date,
    endDate: row.end_date,
    startTime: row.start_time,
    endTime: row.end_time,
    description: row.description,
    createdAt: row.created_at,
    location: row.location,
    company: row.company,
    attendees: nicknames.length > 0 ? nicknames.join(', ') : null,
    deepTankUsage: row.deep_tank_usage,
    sharedMemo: row.shared_memo,
    sharedMemoVersion: row.shared_memo_version,
  };
}

function eventToRow(event: ScheduleEvent) {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    start_date: event.date,
    end_date: event.endDate ?? null,
    start_time: event.startTime,
    end_time: event.endTime,
    location: event.location || '자유일정',
    // 희선에서 넘어온 일정을 여기서 수정해도 원래 company를 유지해야 희선 캘린더에서 사라지지 않는다.
    company: event.company || COMPANY_CODE,
    deep_tank_usage: event.deepTankUsage ?? null,
    created_at: event.createdAt || new Date().toISOString(),
  };
}

function selectActiveSchedules() {
  return supabase
    .from(SCHEDULES_TABLE)
    .select(`*, ${ATTENDEES_TABLE}(nickname)`)
    .is('deleted_at', null)
    .order('start_date', { ascending: true })
    // schedule_attendees는 등록 순서(=작성자 판별 기준)대로 명시적으로 정렬해서 가져와야 한다.
    // ORDER BY 없이 조회하면 첫 번째 참석자(=작성자)가 뒤바뀔 수 있다.
    .order('created_at', { referencedTable: ATTENDEES_TABLE, ascending: true });
}

/**
 * Fetches all active schedule events for this company (dcfdg) from Supabase,
 * joined with their attendee nicknames, plus 희선캘린더 schedules cross-posted
 * with the CROSS_POST_ATTENDEE marker.
 */
export async function fetchSchedules(): Promise<ScheduleEvent[]> {
  const { data, error } = await selectActiveSchedules().eq('company', COMPANY_CODE);
  if (error) {
    throw new Error(`Supabase에서 일정을 가져오지 못했습니다: ${error.message}`);
  }
  const rows = (data as unknown as ScheduleRow[] | null) ?? [];

  // 표식 참석자가 붙은 일정 id를 먼저 찾고, 그중 희선 일정만 가져온다.
  const { data: markerRows, error: markerError } = await supabase
    .from(ATTENDEES_TABLE)
    .select('schedule_id')
    .eq('nickname', CROSS_POST_ATTENDEE);
  if (markerError) {
    throw new Error(`Supabase에서 프다갤 공유 일정을 가져오지 못했습니다: ${markerError.message}`);
  }
  const crossPostIds = [...new Set(((markerRows as { schedule_id: string }[] | null) ?? []).map((r) => r.schedule_id))];
  if (crossPostIds.length > 0) {
    const { data: crossData, error: crossError } = await selectActiveSchedules()
      .eq('company', CROSS_POST_COMPANY)
      .in('id', crossPostIds);
    if (crossError) {
      throw new Error(`Supabase에서 프다갤 공유 일정을 가져오지 못했습니다: ${crossError.message}`);
    }
    rows.push(...((crossData as unknown as ScheduleRow[] | null) ?? []));
    rows.sort((a, b) => a.start_date.localeCompare(b.start_date));
  }

  return rows.map(rowToEvent);
}

/**
 * Upserts a single schedule event's own fields (title/date/location/...).
 *
 * 이 함수는 절대 schedule_attendees를 통째로 지웠다 다시 쓰지 않는다 — 같은
 * 일정을 두 사람이 거의 동시에 열어놓고 있으면, 한쪽이 들고 있는 낡은
 * 참석자 스냅샷이 다른 쪽이 방금 추가/삭제한 참석자를 덮어써버리기 때문이다.
 * 참석자 추가/삭제/이름변경은 반드시 addAttendee / removeAttendee /
 * renameAttendee로 "한 행만" 건드릴 것.
 *
 * opts.isNew는 방금 새로 만든 일정일 때만 true로 준다 — 이 경우엔 아직
 * 아무도 참석자를 건드릴 수 없었으므로(경합 대상이 없음) 작성자 1명을
 * 최초 참석자로 삽입해도 안전하다.
 */
export async function saveSingleEvent(
  event: ScheduleEvent,
  opts?: { isNew?: boolean; passwordHash?: string | null }
): Promise<void> {
  const row = eventToRow(event);
  const { error: upsertError } = await supabase
    .from(SCHEDULES_TABLE)
    .upsert(row, { onConflict: 'id' });
  if (upsertError) {
    throw new Error(`Supabase 동기화에 실패했습니다: ${upsertError.message}`);
  }

  if (opts?.isNew) {
    if (opts.passwordHash) {
      const { error: passwordError } = await supabase
        .from(SCHEDULES_TABLE)
        .update({ password_hash: opts.passwordHash })
        .eq('id', event.id);
      if (passwordError) {
        throw new Error(`비밀번호 설정에 실패했습니다: ${passwordError.message}`);
      }
    }

    const authorName = getAuthorName(event.attendees);
    if (authorName) {
      const { error: insertAuthorError } = await supabase
        .from(ATTENDEES_TABLE)
        .insert({ schedule_id: event.id, nickname: authorName });
      if (insertAuthorError) {
        throw new Error(`참석자 등록에 실패했습니다: ${insertAuthorError.message}`);
      }
    }
  }
}

/**
 * 이 일정을 수정/삭제하기 전에 비밀번호가 걸려있는지 확인할 때 쓴다.
 * 비밀번호를 설정하지 않은 일정은 null을 반환한다(=누구나 수정/삭제 가능).
 */
export async function getSchedulePasswordHash(scheduleId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from(SCHEDULES_TABLE)
    .select('password_hash')
    .eq('id', scheduleId)
    .single();
  if (error) {
    throw new Error(`비밀번호 확인에 실패했습니다: ${error.message}`);
  }
  return (data as { password_hash: string | null } | null)?.password_hash ?? null;
}

/**
 * 이 참석자를 제외하기 전에 비밀번호가 걸려있는지 확인할 때 쓴다.
 * 비밀번호를 설정하지 않은 참석자는 null을 반환한다(=누구나 제외 가능).
 */
export async function getAttendeePasswordHash(
  scheduleId: string,
  nickname: string
): Promise<string | null> {
  const { data, error } = await supabase
    .from(ATTENDEES_TABLE)
    .select('password_hash')
    .eq('schedule_id', scheduleId)
    .eq('nickname', nickname)
    .maybeSingle();
  if (error) {
    throw new Error(`비밀번호 확인에 실패했습니다: ${error.message}`);
  }
  return (data as { password_hash: string | null } | null)?.password_hash ?? null;
}

/** 참석자 한 명을 추가한다. 같은 일정의 다른 참석자는 절대 건드리지 않는다. */
export async function addAttendee(
  scheduleId: string,
  nickname: string,
  passwordHash?: string | null
): Promise<void> {
  const { error } = await supabase
    .from(ATTENDEES_TABLE)
    .insert({ schedule_id: scheduleId, nickname, password_hash: passwordHash ?? null });
  if (error) {
    throw new Error(`참석자 등록에 실패했습니다: ${error.message}`);
  }
}

/** 참석자 한 명을 제외한다. 같은 일정의 다른 참석자는 절대 건드리지 않는다. */
export async function removeAttendee(scheduleId: string, nickname: string): Promise<void> {
  const { error } = await supabase
    .from(ATTENDEES_TABLE)
    .delete()
    .eq('schedule_id', scheduleId)
    .eq('nickname', nickname);
  if (error) {
    throw new Error(`참석자 삭제에 실패했습니다: ${error.message}`);
  }
}

export type UpdateSharedMemoResult =
  | { ok: true; newVersion: number }
  | { ok: false; latestMemo: string | null; latestVersion: number };

/**
 * 비밀번호 없이 누구나 쓸 수 있는 "공유 메모"를 저장한다.
 *
 * 낙관적 동시성 제어(optimistic concurrency control): baseVersion은
 * 이 사용자가 편집을 시작할 때 보고 있던 버전 번호다. 그 사이 다른
 * 사람이 먼저 저장해서 DB의 버전이 이미 올라가 있으면, WHERE 조건에
 * 걸려 이 UPDATE는 0건 적용된다 — 그걸 감지해서 "충돌"로 처리하고,
 * 최신 메모/버전을 다시 가져와 돌려준다. 절대 그냥 덮어쓰지 않는다.
 */
export async function updateSharedMemo(
  scheduleId: string,
  newMemo: string,
  baseVersion: number
): Promise<UpdateSharedMemoResult> {
  const { data, error } = await supabase
    .from(SCHEDULES_TABLE)
    .update({ shared_memo: newMemo, shared_memo_version: baseVersion + 1 })
    .eq('id', scheduleId)
    .eq('shared_memo_version', baseVersion)
    .select('shared_memo_version')
    .maybeSingle();

  if (error) {
    throw new Error(`공유 메모 저장에 실패했습니다: ${error.message}`);
  }

  if (!data) {
    // 조건에 걸린 행이 없다 = 그 사이 다른 사람이 먼저 저장해서 버전이 이미 바뀜
    const { data: latest, error: fetchError } = await supabase
      .from(SCHEDULES_TABLE)
      .select('shared_memo, shared_memo_version')
      .eq('id', scheduleId)
      .single();
    if (fetchError) {
      throw new Error(`최신 메모를 가져오지 못했습니다: ${fetchError.message}`);
    }
    const latestRow = latest as { shared_memo: string | null; shared_memo_version: number };
    return { ok: false, latestMemo: latestRow.shared_memo, latestVersion: latestRow.shared_memo_version };
  }

  return { ok: true, newVersion: (data as { shared_memo_version: number }).shared_memo_version };
}

/** 작성자/리더 이름 변경: 그 행 하나만 이름을 바꾼다. 나머지 참석자는 그대로 둔다. */
export async function renameAttendee(
  scheduleId: string,
  oldNickname: string,
  newNickname: string
): Promise<void> {
  const { error } = await supabase
    .from(ATTENDEES_TABLE)
    .update({ nickname: newNickname })
    .eq('schedule_id', scheduleId)
    .eq('nickname', oldNickname);
  if (error) {
    throw new Error(`작성자 이름 변경에 실패했습니다: ${error.message}`);
  }
}

/**
 * "버그로 삭제된" 일정을 복구한다 (숨김 기능: LIVE 배지 5회 클릭).
 *
 * 현재 앱 코드에는 deleted_at을 세팅하는 곳이 단 한 군데도 없다 — 진짜
 * 삭제는 참석자 목록에 "삭제됨" 태그를 추가하는 방식만 쓴다. 그래서
 * dcfdg 소속 일정에 deleted_at이 채워져 있다는 것 자체가, 예전 버전
 * 클라이언트(전체 배열 동기화 시 스냅샷에 없는 일정을 통째로
 * soft-delete하던 옛날 코드)가 아직도 어딘가에서 돌고 있다는 증거다.
 * 그 일정들만 정확히 골라서 deleted_at을 다시 null로 되돌린다.
 */
export async function restoreBuggyDeletedSchedules(): Promise<number> {
  const { data, error } = await supabase
    .from(SCHEDULES_TABLE)
    .update({ deleted_at: null })
    .eq('company', COMPANY_CODE)
    .not('deleted_at', 'is', null)
    .select('id');
  if (error) {
    throw new Error(`버그로 삭제된 일정 복구에 실패했습니다: ${error.message}`);
  }
  return (data ?? []).length;
}

// ── 공지사항 ──
// 희선캘린더와 같은 app_notices 테이블을 쓴다. 업체(company)마다 한 행이고,
// 이 앱은 company = 'dcfdg' 행만 읽고 쓴다.
const NOTICES_TABLE = 'app_notices';

export interface AppNotice {
  content: string;
  updatedAt: string | null;
}

export async function fetchNotice(): Promise<AppNotice> {
  const { data, error } = await supabase
    .from(NOTICES_TABLE)
    .select('content, updated_at')
    .eq('company', COMPANY_CODE)
    .maybeSingle();
  if (error) throw error;
  return { content: data?.content ?? '', updatedAt: data?.updated_at ?? null };
}

export async function saveNotice(content: string): Promise<AppNotice> {
  const updatedAt = new Date().toISOString();
  const { error } = await supabase
    .from(NOTICES_TABLE)
    .upsert({ company: COMPANY_CODE, content, updated_at: updatedAt }, { onConflict: 'company' });
  if (error) throw error;
  return { content, updatedAt };
}

// ── 발사대구함 (벙 열어주세요 요청) ──
// launch_requests: 요청 한 건, launch_request_supporters: 요청에 "저도요"를 누른 사람.
// 요청은 지우지 않고 deleted_at을 채워 숨긴다 (성사되면 fulfilled_schedule_id도 남긴다).
const REQUESTS_TABLE = 'launch_requests';
const SUPPORTERS_TABLE = 'launch_request_supporters';

interface LaunchRequestRow {
  id: string;
  request_date: string;
  location: string | null;
  time_slots: string[] | null;
  message: string | null;
  requester: string;
  created_at: string;
  launch_request_supporters?: { nickname: string }[] | null;
}

function rowToLaunchRequest(row: LaunchRequestRow): LaunchRequest {
  return {
    id: row.id,
    date: row.request_date,
    location: row.location,
    timeSlots: row.time_slots ?? [],
    message: row.message,
    requester: row.requester,
    supporters: (row.launch_request_supporters ?? []).map((s) => s.nickname),
    createdAt: row.created_at,
  };
}

export async function fetchLaunchRequests(): Promise<LaunchRequest[]> {
  const { data, error } = await supabase
    .from(REQUESTS_TABLE)
    .select(`id, request_date, location, time_slots, message, requester, created_at, ${SUPPORTERS_TABLE}(nickname)`)
    .eq('company', COMPANY_CODE)
    .is('deleted_at', null)
    .order('request_date', { ascending: true })
    .order('created_at', { referencedTable: SUPPORTERS_TABLE, ascending: true });
  if (error) {
    throw new Error(`발사대구함을 불러오지 못했습니다: ${error.message}`);
  }
  return ((data as unknown as LaunchRequestRow[] | null) ?? []).map(rowToLaunchRequest);
}

export async function createLaunchRequest(
  request: Omit<LaunchRequest, 'supporters' | 'createdAt'>,
  passwordHash?: string | null
): Promise<void> {
  const { error } = await supabase.from(REQUESTS_TABLE).insert({
    id: request.id,
    company: COMPANY_CODE,
    request_date: request.date,
    location: request.location,
    time_slots: request.timeSlots,
    message: request.message,
    requester: request.requester,
    password_hash: passwordHash ?? null,
  });
  if (error) {
    throw new Error(`발사대구함 등록에 실패했습니다: ${error.message}`);
  }
}

export async function getLaunchRequestPasswordHash(requestId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from(REQUESTS_TABLE)
    .select('password_hash')
    .eq('id', requestId)
    .single();
  if (error) {
    throw new Error(`비밀번호 확인에 실패했습니다: ${error.message}`);
  }
  return (data as { password_hash: string | null } | null)?.password_hash ?? null;
}

/** 발사대구함을 목록에서 내린다. fulfilledScheduleId가 있으면 그 벙으로 성사된 것으로 기록한다. */
export async function closeLaunchRequest(requestId: string, fulfilledScheduleId?: string): Promise<void> {
  const { error } = await supabase
    .from(REQUESTS_TABLE)
    .update({ deleted_at: new Date().toISOString(), fulfilled_schedule_id: fulfilledScheduleId ?? null })
    .eq('id', requestId);
  if (error) {
    throw new Error(`발사대구함 정리에 실패했습니다: ${error.message}`);
  }
}

export async function addSupporter(requestId: string, nickname: string, passwordHash?: string | null): Promise<void> {
  const { error } = await supabase
    .from(SUPPORTERS_TABLE)
    .insert({ request_id: requestId, nickname, password_hash: passwordHash ?? null });
  if (error) {
    throw new Error(`저도요 등록에 실패했습니다: ${error.message}`);
  }
}

export async function removeSupporter(requestId: string, nickname: string): Promise<void> {
  const { error } = await supabase
    .from(SUPPORTERS_TABLE)
    .delete()
    .eq('request_id', requestId)
    .eq('nickname', nickname);
  if (error) {
    throw new Error(`저도요 취소에 실패했습니다: ${error.message}`);
  }
}

export async function getSupporterPasswordHash(requestId: string, nickname: string): Promise<string | null> {
  const { data, error } = await supabase
    .from(SUPPORTERS_TABLE)
    .select('password_hash')
    .eq('request_id', requestId)
    .eq('nickname', nickname)
    .maybeSingle();
  if (error) {
    throw new Error(`비밀번호 확인에 실패했습니다: ${error.message}`);
  }
  return (data as { password_hash: string | null } | null)?.password_hash ?? null;
}

/**
 * 벙이 열릴 때 참석자로 옮길 사람들: 요청자 먼저, 그다음 저도요 누른 순서대로.
 * 각자 걸어둔 비밀번호도 같이 가져와서 참석자 비밀번호로 그대로 옮긴다
 * (그래야 본인이 나중에 참석 취소할 수 있다).
 */
export async function getLaunchRequestPeople(
  requestId: string
): Promise<{ nickname: string; passwordHash: string | null }[]> {
  const { data: req, error: reqError } = await supabase
    .from(REQUESTS_TABLE)
    .select('requester, password_hash')
    .eq('id', requestId)
    .single();
  if (reqError) {
    throw new Error(`발사대구함 정보를 가져오지 못했습니다: ${reqError.message}`);
  }
  const { data: sups, error: supError } = await supabase
    .from(SUPPORTERS_TABLE)
    .select('nickname, password_hash')
    .eq('request_id', requestId)
    .order('created_at', { ascending: true });
  if (supError) {
    throw new Error(`저도요 명단을 가져오지 못했습니다: ${supError.message}`);
  }
  const requestRow = req as { requester: string; password_hash: string | null };
  const people = [{ nickname: requestRow.requester, passwordHash: requestRow.password_hash }];
  for (const s of (sups as { nickname: string; password_hash: string | null }[] | null) ?? []) {
    if (!people.some((p) => p.nickname === s.nickname)) {
      people.push({ nickname: s.nickname, passwordHash: s.password_hash });
    }
  }
  return people;
}
