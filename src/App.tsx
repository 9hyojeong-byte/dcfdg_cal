import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Plus, CheckCircle2, ShieldAlert, X, Zap, Download, Search, RefreshCw, Megaphone, ChevronRight } from 'lucide-react';
import { ScheduleEvent, LaunchRequest } from './types';
import CalendarView from './components/CalendarView';
import EventListView from './components/EventListView';
import EventForm from './components/EventForm';
import EventDetailModal from './components/EventDetailModal';
import PasswordPromptModal from './components/PasswordPromptModal';
import NoticeModal from './components/NoticeModal';
import CreateChooserSheet from './components/CreateChooserSheet';
import LaunchRequestForm from './components/LaunchRequestForm';
import LaunchRequestDetailModal from './components/LaunchRequestDetailModal';
import {
  fetchSchedules,
  saveSingleEvent,
  addAttendee,
  removeAttendee,
  renameAttendee,
  getSchedulePasswordHash,
  getAttendeePasswordHash,
  updateSharedMemo,
  restoreBuggyDeletedSchedules,
  fetchLaunchRequests,
  createLaunchRequest,
  getLaunchRequestPasswordHash,
  closeLaunchRequest,
  addSupporter,
  removeSupporter,
  getSupporterPasswordHash,
  getLaunchRequestPeople,
} from './lib/supabaseApi';
import { getAuthorName } from './lib/authors';
import { hashPassword } from './lib/passwordHash';

// 공지사항 작성·수정 비밀번호의 SHA-256 해시
const NOTICE_ADMIN_PASSWORD_HASH = 'ddc6f282111faea1a510359f838ca7c683a97064a79c57d6d9dd169c14fc33cd';

function isEventDeleted(event: ScheduleEvent): boolean {
  if (!event.attendees) return false;
  return event.attendees.split(',').map(n => n.trim()).includes('삭제됨');
}

function isIOSDevice(): boolean {
  const ua = window.navigator.userAgent;
  if (/iPad|iPhone|iPod/.test(ua) && !(window as any).MSStream) return true;
  // iPadOS 13+ reports itself as "Macintosh" but exposes multi-touch
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
}

function isRunningStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as any).standalone === true
  );
}

export default function App() {
  const [events, setEvents] = useState<ScheduleEvent[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [currentCalendarDate, setCurrentCalendarDate] = useState<Date>(new Date());
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
  
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchVal, setSearchVal] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [isFormOpen, setIsFormOpen] = useState(false);

  // ── 발사대구함 ──
  const [launchRequests, setLaunchRequests] = useState<LaunchRequest[]>([]);
  const [isChooserOpen, setIsChooserOpen] = useState(false);
  const [isRequestFormOpen, setIsRequestFormOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<LaunchRequest | null>(null);
  // "제가 열게요"로 벙 일정 폼을 연 경우, 어떤 발사대구함에서 왔는지 기억한다.
  const [fulfillingRequest, setFulfillingRequest] = useState<LaunchRequest | null>(null);
  const [editingEvent, setEditingEvent] = useState<ScheduleEvent | null>(null);
  const [selectedEventForDetail, setSelectedEventForDetail] = useState<ScheduleEvent | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [currentSyncEmoji, setCurrentSyncEmoji] = useState('🌊');

  const [todayClickCount, setTodayClickCount] = useState(0);
  const installPromptRef = useRef<any>(null);
  const [canInstall, setCanInstall] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const initialDeepLinkChecked = useRef(false);

  const [passwordPrompt, setPasswordPrompt] = useState<{
    message: string;
    resolve: (value: string | null) => void;
  } | null>(null);

  // window.prompt()는 네이티브 팝업이라 inputMode 등을 지정할 수 없어
  // 숫자 키패드를 띄울 수 없다 — 그래서 자체 모달로 대체해 같은
  // "입력값 또는 null(취소)"을 돌려준다.
  const requestPasswordInput = (message: string): Promise<string | null> => {
    return new Promise((resolve) => {
      setPasswordPrompt({ message, resolve });
    });
  };

  const [isNoticeOpen, setIsNoticeOpen] = useState(false);

  // 공지 작성·수정 비밀번호를 확인한다. 소스에 평문을 두지 않으려고 해시로만 비교한다.
  const requestNoticeEditPermission = async (): Promise<boolean> => {
    const input = await requestPasswordInput('공지사항 관리 비밀번호를 입력해주세요.');
    if (input === null) return false;
    if ((await hashPassword(input)) === NOTICE_ADMIN_PASSWORD_HASH) return true;
    setToastMessage('비밀번호가 일치하지 않습니다.');
    return false;
  };

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const handleOpenEventDetail = (event: ScheduleEvent) => {
    setSelectedEventForDetail(event);
    const newUrl = `${window.location.origin}${window.location.pathname}?scheduleId=${event.id}`;
    window.history.replaceState({}, document.title, newUrl);
  };

  const handleCloseEventDetail = () => {
    setSelectedEventForDetail(null);
    const newUrl = `${window.location.origin}${window.location.pathname}`;
    window.history.replaceState({}, document.title, newUrl);
  };

  useEffect(() => {
    setIsStandalone(isRunningStandalone());

    const handler = (e: any) => {
      e.preventDefault();
      installPromptRef.current = e;
      setCanInstall(true);
    };
    window.addEventListener('beforeinstallprompt', handler);

    const onInstalled = () => {
      installPromptRef.current = null;
      setCanInstall(false);
      setIsStandalone(true);
    };
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (isIOSDevice()) {
      alert('홈 화면에 추가하기\n\n하단(또는 상단)의 공유 버튼을 누른 뒤 "홈 화면에 추가"를 선택해주세요.');
      return;
    }
    if (!installPromptRef.current) return;
    installPromptRef.current.prompt();
    const { outcome } = await installPromptRef.current.userChoice;
    if (outcome === 'accepted') {
      installPromptRef.current = null;
      setCanInstall(false);
    }
  };

  const showInstallButton = !isStandalone && (canInstall || isIOSDevice());

  useEffect(() => {
    if (syncStatus === 'syncing') {
      const seaEmojis = ['🌊', '🏊', '🐬', '🐳', '🐋', '🦈', '🐙', '🦑', '🐠', '🐡', '🦀', '🦞', '🦐', '🐚', '🐧', '⛵', '🏄', '🚣', '🦦', '🧜', '🦭'];
      setCurrentSyncEmoji(seaEmojis[Math.floor(Math.random() * seaEmojis.length)]);
    }
  }, [syncStatus]);


  const loadDataFromGAS = useCallback(async () => {
    setIsLoading(true);
    setSyncStatus('syncing');
    try {
      const loadedEvents = await fetchSchedules();
      setEvents(loadedEvents);
      // 발사대구함을 못 불러와도 벙 일정은 그대로 보여준다.
      fetchLaunchRequests()
        .then(setLaunchRequests)
        .catch((err) => console.error('Failed to load launch requests:', err));
      setSyncStatus('success');

      // Process deep link if not checked yet
      if (!initialDeepLinkChecked.current) {
        initialDeepLinkChecked.current = true;
        const params = new URLSearchParams(window.location.search);
        const scheduleId = params.get('scheduleId');
        if (scheduleId) {
          const activeEvents = loadedEvents.filter(e => !isEventDeleted(e));
          const matched = activeEvents.find(e => String(e.id) === String(scheduleId));
          if (matched) {
            setSelectedEventForDetail(matched);
            const targetDate = new Date(matched.date);
            if (!isNaN(targetDate.getTime())) {
              setCurrentCalendarDate(targetDate);
              setSelectedDate(matched.date);
            }
          } else {
            // Show error toast
            setToastMessage('존재하지 않거나 삭제된 일정입니다.');
            // Clean URL query parameter
            const newUrl = `${window.location.origin}${window.location.pathname}`;
            window.history.replaceState({}, document.title, newUrl);
          }
        }
      }
    } catch (err) {
      console.error('Error syncing with Google Apps Script:', err);
      setSyncStatus('error');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDataFromGAS();
  }, [loadDataFromGAS]);

  // 일정 자체(제목/날짜/장소 등)만 저장한다. 참석자는 절대 이 경로로
  // 통째로 동기화하지 않음 — 같은 일정을 두 사람이 거의 동시에 열어놓고
  // 있으면, 낡은 참석자 스냅샷이 서로의 변경을 덮어쓰는 버그가 생긴다.
  // 참석자 추가/삭제/작성자명 변경은 addAttendee/removeAttendee/
  // renameAttendee로 한 행만 건드릴 것.
  const syncSchedulesWithGoogle = async (
    changedEvent: ScheduleEvent,
    opts?: { isNew?: boolean; passwordHash?: string }
  ) => {
    setSyncStatus('syncing');
    try {
      await saveSingleEvent(changedEvent, opts);
      setSyncStatus('success');
      return true;
    } catch (err) {
      console.error('Failed to save event:', err);
      setSyncStatus('error');
      return false;
    }
  };

  // 비밀번호가 설정된 일정만 검증한다 — 비밀번호를 안 걸어둔 일정은
  // (기존 17건 포함) 그대로 누구나 수정/삭제할 수 있다.
  const verifySchedulePassword = async (scheduleId: string): Promise<boolean> => {
    let storedHash: string | null;
    try {
      storedHash = await getSchedulePasswordHash(scheduleId);
    } catch (err) {
      console.error('Failed to check schedule password:', err);
      alert('비밀번호 확인 중 오류가 발생했습니다.');
      return false;
    }
    if (!storedHash) return true;

    const input = await requestPasswordInput('이 일정의 비밀번호를 입력해주세요.');
    if (input === null) return false;
    const inputHash = await hashPassword(input.trim());
    if (inputHash !== storedHash) {
      alert('비밀번호가 일치하지 않습니다.');
      return false;
    }
    return true;
  };

  // 참석자 본인이 설정한 비밀번호가 있을 때만 검증한다 — 설정 안 했으면
  // 기존처럼 누구나(작성자 제외) 제외할 수 있다.
  const verifyAttendeePassword = async (scheduleId: string, nickname: string): Promise<boolean> => {
    let storedHash: string | null;
    try {
      storedHash = await getAttendeePasswordHash(scheduleId, nickname);
    } catch (err) {
      console.error('Failed to check attendee password:', err);
      alert('비밀번호 확인 중 오류가 발생했습니다.');
      return false;
    }
    if (!storedHash) return true;

    const input = window.prompt(`"${nickname}" 님이 설정한 비밀번호를 입력해주세요.`);
    if (input === null) return false;
    const inputHash = await hashPassword(input.trim());
    if (inputHash !== storedHash) {
      alert('비밀번호가 일치하지 않습니다.');
      return false;
    }
    return true;
  };

  const handleEditEventClick = async (ev: ScheduleEvent) => {
    const passed = await verifySchedulePassword(ev.id);
    if (!passed) return;
    setEditingEvent(ev);
    setIsFormOpen(true);
  };

  const handleSaveEvent = async (formEvent: Omit<ScheduleEvent, 'createdAt'>, password?: string) => {
    const existingEvent = events.find(e => String(e.id) === String(formEvent.id));
    const isNew = !existingEvent;
    const savedEvent: ScheduleEvent = isNew
      ? { ...formEvent, createdAt: new Date().toISOString() }
      : { ...existingEvent, ...formEvent };
    setEvents(
      isNew
        ? [...events, savedEvent]
        : events.map(e => String(e.id) === String(formEvent.id) ? savedEvent : e)
    );
    setIsFormOpen(false);
    setEditingEvent(null);

    const trimmedPassword = password?.trim();
    const passwordHash = isNew && trimmedPassword ? await hashPassword(trimmedPassword) : undefined;
    const saved = await syncSchedulesWithGoogle(savedEvent, { isNew, passwordHash });

    // 발사대구함에서 "제가 열게요"로 만든 벙이면, 요청자와 저도요 누른 사람들을
    // 참석자로 넣고 발사대구함은 내린다.
    const sourceRequest = fulfillingRequest;
    setFulfillingRequest(null);
    if (isNew && saved && sourceRequest) {
      await fulfillLaunchRequest(sourceRequest, savedEvent);
    }

    // 기존 일정을 수정한 경우, 작성자명이 바뀌었으면 그 참석자 행 하나만
    // 동기화한다 (다른 참석자는 손대지 않음).
    if (!isNew && existingEvent) {
      const oldAuthorName = getAuthorName(existingEvent.attendees);
      const newAuthorName = getAuthorName(savedEvent.attendees);
      if (oldAuthorName !== newAuthorName) {
        try {
          if (oldAuthorName && newAuthorName) {
            await renameAttendee(savedEvent.id, oldAuthorName, newAuthorName);
          } else if (oldAuthorName && !newAuthorName) {
            await removeAttendee(savedEvent.id, oldAuthorName);
          } else if (newAuthorName) {
            await addAttendee(savedEvent.id, newAuthorName);
          }
        } catch (err) {
          console.error('Failed to sync author change:', err);
          setSyncStatus('error');
        }
      }
    }
  };

  const fulfillLaunchRequest = async (request: LaunchRequest, savedEvent: ScheduleEvent) => {
    setSyncStatus('syncing');
    try {
      const people = await getLaunchRequestPeople(request.id);
      const authorName = getAuthorName(savedEvent.attendees);
      const toAdd = people.filter(p => p.nickname !== authorName);
      // 등록 순서가 곧 참석자 순서라서 한 명씩 차례로 넣는다.
      for (const p of toAdd) {
        await addAttendee(savedEvent.id, p.nickname, p.passwordHash);
      }
      const names = [authorName, ...toAdd.map(p => p.nickname)].filter(Boolean) as string[];
      setEvents(prev => prev.map(e => String(e.id) === String(savedEvent.id) ? { ...e, attendees: names.join(', ') } : e));

      await closeLaunchRequest(request.id, savedEvent.id);
      setLaunchRequests(prev => prev.filter(r => r.id !== request.id));
      setSyncStatus('success');
      setToastMessage(`🚀 발사! ${toAdd.length}명을 참석자로 넣었어요.`);
    } catch (err) {
      console.error('Failed to fulfill launch request:', err);
      setSyncStatus('error');
      setToastMessage('벙은 만들었지만 발사대구함 참석자를 옮기지 못했어요.');
    }
  };

  // ── 발사대구함 등록·저도요·삭제 ──
  const verifyHashWithPrompt = async (
    loadHash: () => Promise<string | null>,
    message: string
  ): Promise<boolean> => {
    let storedHash: string | null;
    try {
      storedHash = await loadHash();
    } catch (err) {
      console.error('Failed to check password:', err);
      alert('비밀번호 확인 중 오류가 발생했습니다.');
      return false;
    }
    if (!storedHash) return true;
    const input = await requestPasswordInput(message);
    if (input === null) return false;
    if ((await hashPassword(input.trim())) !== storedHash) {
      alert('비밀번호가 일치하지 않습니다.');
      return false;
    }
    return true;
  };

  const updateRequest = (id: string, change: (r: LaunchRequest) => LaunchRequest) => {
    setLaunchRequests(prev => prev.map(r => r.id === id ? change(r) : r));
    setSelectedRequest(prev => prev && prev.id === id ? change(prev) : prev);
  };

  const handleCreateRequest = async (request: Omit<LaunchRequest, 'supporters' | 'createdAt'>, password?: string) => {
    setIsRequestFormOpen(false);
    const newRequest: LaunchRequest = { ...request, supporters: [], createdAt: new Date().toISOString() };
    setLaunchRequests(prev => [...prev, newRequest].sort((a, b) => a.date.localeCompare(b.date)));
    setSyncStatus('syncing');
    try {
      const passwordHash = password ? await hashPassword(password) : null;
      await createLaunchRequest(request, passwordHash);
      setSyncStatus('success');
      setToastMessage('발사대구함을 올렸어요!');
    } catch (err) {
      console.error('Failed to create launch request:', err);
      setLaunchRequests(prev => prev.filter(r => r.id !== request.id));
      setSyncStatus('error');
      setToastMessage('발사대구함을 올리지 못했어요.');
    }
  };

  const handleSupportRequest = async (requestId: string, nickname: string, password?: string) => {
    updateRequest(requestId, r => ({ ...r, supporters: [...r.supporters, nickname] }));
    setSyncStatus('syncing');
    try {
      const passwordHash = password ? await hashPassword(password) : null;
      await addSupporter(requestId, nickname, passwordHash);
      setSyncStatus('success');
    } catch (err) {
      console.error('Failed to add supporter:', err);
      updateRequest(requestId, r => ({ ...r, supporters: r.supporters.filter(n => n !== nickname) }));
      setSyncStatus('error');
      setToastMessage('저도요를 등록하지 못했어요.');
    }
  };

  const handleCancelSupport = async (requestId: string, nickname: string) => {
    const passed = await verifyHashWithPrompt(
      () => getSupporterPasswordHash(requestId, nickname),
      `"${nickname}" 님이 설정한 비밀번호를 입력해주세요.`
    );
    if (!passed) return;
    updateRequest(requestId, r => ({ ...r, supporters: r.supporters.filter(n => n !== nickname) }));
    setSyncStatus('syncing');
    try {
      await removeSupporter(requestId, nickname);
      setSyncStatus('success');
    } catch (err) {
      console.error('Failed to remove supporter:', err);
      setSyncStatus('error');
    }
  };

  const handleDeleteRequest = async (request: LaunchRequest) => {
    const passed = await verifyHashWithPrompt(
      () => getLaunchRequestPasswordHash(request.id),
      '이 발사대구함의 비밀번호를 입력해주세요.'
    );
    if (!passed) return;
    if (!window.confirm('이 발사대구함을 삭제할까요?')) return;
    setSelectedRequest(null);
    setLaunchRequests(prev => prev.filter(r => r.id !== request.id));
    setSyncStatus('syncing');
    try {
      await closeLaunchRequest(request.id);
      setSyncStatus('success');
    } catch (err) {
      console.error('Failed to delete launch request:', err);
      setSyncStatus('error');
    }
  };

  const handleOpenEventFromRequest = (request: LaunchRequest) => {
    setSelectedRequest(null);
    setFulfillingRequest(request);
    setEditingEvent(null);
    setIsFormOpen(true);
  };

  const handleDeleteEvent = async (id: string) => {
    const target = events.find(e => String(e.id) === String(id));
    if (!target) return;
    const passed = await verifySchedulePassword(id);
    if (!passed) return;
    if (!window.confirm(`"${target.title}" 일정을 정말로 삭제하시겠습니까?`)) return;
    const attendeesList = target.attendees ? target.attendees.split(',').map(n => n.trim()) : [];
    if (attendeesList.includes('삭제됨')) return;
    const updatedEvent = { ...target, attendees: [...attendeesList, '삭제됨'].join(', ') };
    setEvents(events.map(e => String(e.id) === String(id) ? updatedEvent : e));

    setSyncStatus('syncing');
    try {
      await addAttendee(id, '삭제됨');
      setSyncStatus('success');
    } catch (err) {
      console.error('Failed to delete event:', err);
      setSyncStatus('error');
    }
  };

  const handleAddAttendeeToEvent = async (eventId: string, nickname: string, password?: string) => {
    const target = events.find(e => String(e.id) === String(eventId));
    if (!target) return;
    const attendeesList = target.attendees ? target.attendees.split(',').map(n => n.trim()).filter(Boolean) : [];
    const updatedEvent = { ...target, attendees: [...attendeesList, nickname].join(', ') };
    setEvents(events.map(e => String(e.id) === String(eventId) ? updatedEvent : e));
    if (selectedEventForDetail && String(selectedEventForDetail.id) === String(eventId)) setSelectedEventForDetail(updatedEvent);

    setSyncStatus('syncing');
    try {
      const trimmedPassword = password?.trim();
      const passwordHash = trimmedPassword ? await hashPassword(trimmedPassword) : undefined;
      await addAttendee(eventId, nickname, passwordHash);
      setSyncStatus('success');
    } catch (err) {
      console.error('Failed to add attendee:', err);
      setSyncStatus('error');
    }
  };

  const handleRemoveAttendeeFromEvent = async (eventId: string, nickname: string) => {
    const passed = await verifyAttendeePassword(eventId, nickname);
    if (!passed) return;

    const target = events.find(e => String(e.id) === String(eventId));
    if (!target) return;
    const attendeesList = target.attendees ? target.attendees.split(',').map(n => n.trim()).filter(Boolean) : [];
    const updatedEvent = { ...target, attendees: attendeesList.filter(n => n !== nickname).join(', ') || null };
    setEvents(events.map(e => String(e.id) === String(eventId) ? updatedEvent : e));
    if (selectedEventForDetail && String(selectedEventForDetail.id) === String(eventId)) setSelectedEventForDetail(updatedEvent);

    setSyncStatus('syncing');
    try {
      await removeAttendee(eventId, nickname);
      setSyncStatus('success');
    } catch (err) {
      console.error('Failed to remove attendee:', err);
      setSyncStatus('error');
    }
  };

  // 비밀번호 없이 누구나 쓰는 공유 메모 저장. baseVersion은 모달이 편집을
  // 시작할 때 보고 있던 버전 — 그 사이 다른 사람이 먼저 저장했으면
  // 'conflict'를 돌려주고 로컬 상태를 최신 내용으로 갱신한다(덮어쓰지 않음).
  const handleUpdateSharedMemo = async (
    eventId: string,
    newMemo: string,
    baseVersion: number
  ): Promise<'saved' | 'conflict' | 'error'> => {
    const target = events.find(e => String(e.id) === String(eventId));
    if (!target) return 'error';

    try {
      const result = await updateSharedMemo(eventId, newMemo, baseVersion);

      if (result.ok) {
        const updatedEvent = { ...target, sharedMemo: newMemo, sharedMemoVersion: result.newVersion };
        setEvents(events.map(e => String(e.id) === String(eventId) ? updatedEvent : e));
        if (selectedEventForDetail && String(selectedEventForDetail.id) === String(eventId)) setSelectedEventForDetail(updatedEvent);
        return 'saved';
      } else {
        // 충돌: 그 사이 다른 사람이 먼저 저장함 — 최신 내용으로 로컬 상태를 갱신
        // (TS가 이 분기에서 판별 유니언을 안 좁혀줘서 단언으로 우회)
        const conflict = result as { ok: false; latestMemo: string | null; latestVersion: number };
        const updatedEvent = { ...target, sharedMemo: conflict.latestMemo, sharedMemoVersion: conflict.latestVersion };
        setEvents(events.map(e => String(e.id) === String(eventId) ? updatedEvent : e));
        if (selectedEventForDetail && String(selectedEventForDetail.id) === String(eventId)) setSelectedEventForDetail(updatedEvent);
        return 'conflict';
      }
    } catch (err) {
      console.error('Failed to update shared memo:', err);
      return 'error';
    }
  };

  // 히든 기능: 캘린더의 "오늘" 버튼을 5번 연속 클릭하면, 예전 버전
  // 클라이언트가 일으키는 "버그로 삭제된 일정"(deleted_at이 채워진
  // dcfdg 일정 — 지금 코드에는 deleted_at을 세팅하는 곳이 없으므로
  // 이게 곧 버그의 증거)을 복구할지 물어본다.
  const handleRestoreBuggyDeletedSchedules = async () => {
    if (!window.confirm('버그로 삭제된 일정들을 복구할까요?')) return;
    try {
      const restoredCount = await restoreBuggyDeletedSchedules();
      if (restoredCount > 0) {
        await loadDataFromGAS();
      }
      alert(
        restoredCount > 0
          ? `${restoredCount}개의 일정을 복구했습니다.`
          : '복구할 일정이 없습니다.'
      );
    } catch (err) {
      console.error('Failed to restore buggy-deleted schedules:', err);
      alert('복구 중 오류가 발생했습니다.');
    }
  };

  const handleNavigateMonth = (offset: number) => {
    setCurrentCalendarDate(prev => {
      const next = new Date(prev);
      next.setMonth(next.getMonth() + offset);
      return next;
    });
  };

  const handleSearch = () => {
    setSearchQuery(searchVal);
    if (searchVal.trim()) {
      localStorage.setItem('lastSearchAttendee', searchVal.trim());
    }
  };

  const handleClearSearch = () => {
    setSearchVal('');
    setSearchQuery('');
  };

  // 서비스워커/캐시에 옛날 데이터가 남아있어서 새 일정이 안 보인다는
  // 문의가 있어 추가한 강력 새로고침: SW 등록 해제 + 캐시 전부 삭제 후
  // 페이지를 다시 불러와 완전히 새 상태로 시작한다.
  const [isHardRefreshing, setIsHardRefreshing] = useState(false);
  const handleHardRefresh = async () => {
    setIsHardRefreshing(true);
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
    } catch (err) {
      console.error('Failed to clear cache before hard refresh:', err);
    } finally {
      window.location.reload();
    }
  };

  // 24시간 이상 만에 다시 접속하면, 캐시가 오래됐을 수 있으니 강력
  // 새로고침을 추천하는 배너를 한 번 띄운다.
  const [showRefreshSuggestion, setShowRefreshSuggestion] = useState(false);
  useEffect(() => {
    const LAST_VISIT_KEY = 'lastVisitAt';
    const SUGGEST_THRESHOLD_MS = 24 * 60 * 60 * 1000;

    const lastVisitAt = Number(localStorage.getItem(LAST_VISIT_KEY));
    if (lastVisitAt && Date.now() - lastVisitAt > SUGGEST_THRESHOLD_MS) {
      setShowRefreshSuggestion(true);
    }
    localStorage.setItem(LAST_VISIT_KEY, String(Date.now()));
  }, []);

  const filteredEvents = events.filter(e => {
    if (isEventDeleted(e)) return false;
    if (selectedLocation && (!e.location || !e.location.trim().includes(selectedLocation))) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const atts = e.attendees ? e.attendees.toLowerCase() : '';
      if (!atts.includes(q)) return false;
    }
    return true;
  });

  // 발사대구함도 장소 필터·참석자 검색을 똑같이 따른다.
  const filteredRequests = launchRequests.filter(r => {
    if (selectedLocation && r.location !== selectedLocation) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      if (![r.requester, ...r.supporters].some(n => n.toLowerCase().includes(q))) return false;
    }
    return true;
  });
  const requestDates = new Set(filteredRequests.map(r => r.date));

  // 폼의 초기화 effect가 이 값에 걸려 있어서, 매 렌더마다 새 객체를 만들면 입력이 초기화된다.
  const eventFormPrefill = useMemo(
    () => fulfillingRequest
      ? { date: fulfillingRequest.date, location: fulfillingRequest.location, slot: fulfillingRequest.timeSlots[0] ?? null }
      : null,
    [fulfillingRequest]
  );

  return (
    <div className="min-h-screen bg-[#FFFDF5] dot-grid flex justify-center py-0 sm:py-10 relative overflow-hidden">

      {/* ── Desktop decorative shapes (hidden on mobile) ── */}
      <div className="absolute top-16 left-10 w-28 h-28 rounded-full bg-[#FBBF24] border-2 border-[#1E293B] opacity-70 hidden sm:block" />
      <div className="absolute top-16 left-10 w-28 h-28 rounded-full stripe-fill hidden sm:block" />
      <div className="absolute bottom-24 right-12 w-20 h-20 rounded-full bg-[#F472B6] border-2 border-[#1E293B] opacity-60 hidden sm:block" />
      <div className="absolute top-1/2 right-20 w-12 h-12 rotate-45 bg-[#34D399] border-2 border-[#1E293B] opacity-60 hidden sm:block" />
      <div className="absolute bottom-16 left-16 w-10 h-10 rounded-full bg-[#8B5CF6] border-2 border-[#1E293B] opacity-50 hidden sm:block" />
      <div className="absolute top-1/3 left-24 w-6 h-6 rotate-12 bg-[#38BDF8] border-2 border-[#1E293B] opacity-60 hidden sm:block" />

      {/* ── Main App Card ── */}
      <div className="w-full max-w-[448px] bg-[#FFFDF5] sm:rounded-3xl flex flex-col min-h-screen sm:min-h-[860px] overflow-hidden relative sm:border-2 sm:border-[#1E293B] sm:shadow-pop-xl">

        {/* ── Header ── */}
        <header className="relative px-5 pt-6 pb-5 shrink-0 overflow-hidden">
          {/* Background accent strip */}
          <div className="absolute inset-0 bg-[#8B5CF6]" />
          {/* Decorative circles */}
          <div className="absolute -top-6 -right-6 w-28 h-28 rounded-full bg-[#7C3AED] opacity-60" />
          <div className="absolute -bottom-4 -left-4 w-20 h-20 rounded-full bg-[#A78BFA] opacity-40" />
          <div className="absolute top-2 right-20 w-8 h-8 rounded-full bg-[#FBBF24] border-2 border-[#1E293B] opacity-80" />

          <div className="relative flex justify-between items-center">
            {/* Title block */}
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-violet-200">
                갤훈 : 발사대 학대금지
              </span>
              <h1 className="font-display text-[28px] font-extrabold tracking-tight text-white leading-none drop-shadow-sm">
                프다갤 <span className="text-[#FBBF24]">벙</span> 일정
              </h1>
            </div>

            <div className="flex items-center gap-2">
              {/* Hard Refresh Button */}
              <button
                onClick={handleHardRefresh}
                disabled={isHardRefreshing}
                className="w-8 h-8 rounded-full border-2 border-white flex items-center justify-center cursor-pointer hover:bg-white/20 transition shadow-pop-sm text-white bg-transparent disabled:opacity-60"
                title="강력 새로고침 (캐시 지우고 새로 불러오기)"
              >
                <RefreshCw className={`w-4 h-4 ${isHardRefreshing ? 'animate-spin' : ''}`} strokeWidth={2.5} />
              </button>

              {/* Search Toggle Button */}
              <button
                onClick={() => {
                  const nextSearchOpen = !isSearchOpen;
                  setIsSearchOpen(nextSearchOpen);
                  if (nextSearchOpen) {
                    const lastSearch = localStorage.getItem('lastSearchAttendee') || '';
                    setSearchVal(lastSearch);
                  } else {
                    handleClearSearch();
                  }
                }}
                className={`w-8 h-8 rounded-full border-2 border-white flex items-center justify-center cursor-pointer hover:bg-white/20 transition shadow-pop-sm text-white ${
                  isSearchOpen ? 'bg-white/30' : 'bg-transparent'
                }`}
                title="참석자 검색"
              >
                <Search className="w-4 h-4" strokeWidth={2.5} />
              </button>

              {/* 다운로드(설치) 버튼 */}
              {showInstallButton ? (
                <button
                  onClick={handleInstall}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 border-white text-[10px] font-bold bg-[#FBBF24] text-[#1E293B] shadow-pop-sm btn-candy cursor-pointer"
                >
                  <Download className="w-3 h-3" strokeWidth={2.5} />
                  <span>다운로드</span>
                </button>
              ) : (
                <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border-2 border-white/40 text-[10px] font-bold uppercase tracking-wide backdrop-blur-sm
                  ${syncStatus === 'error'
                    ? 'bg-red-500/80 text-white'
                    : syncStatus === 'syncing'
                      ? 'bg-[#FBBF24]/90 text-[#1E293B]'
                      : 'bg-white/20 text-white'}`}>
                  {syncStatus === 'error'
                    ? <ShieldAlert className="w-3 h-3" strokeWidth={2.5} />
                    : syncStatus === 'syncing'
                      ? <span className="animate-spin inline-block">⟳</span>
                      : <CheckCircle2 className="w-3 h-3" strokeWidth={2.5} />}
                  <span>
                    {syncStatus === 'syncing' ? 'Sync...' : syncStatus === 'error' ? 'Error' : 'Live'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* ── Search Input Row ── */}
          {isSearchOpen && (
            <div className="relative mt-4 flex gap-2 animate-pop-in">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={searchVal}
                  onChange={(e) => setSearchVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) handleSearch();
                  }}
                  placeholder="참석자 이름 검색..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border-2 border-[#1E293B] bg-white text-xs font-bold text-[#1E293B] shadow-pop-sm focus:outline-none focus:ring-2 focus:ring-violet-400"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 transform -translate-y-1/2" />
              </div>
              <button
                onClick={handleSearch}
                className="px-4 py-1.5 rounded-xl border-2 border-[#1E293B] bg-[#FBBF24] text-[#1E293B] text-xs font-extrabold shadow-pop-sm btn-candy cursor-pointer"
              >
                검색
              </button>
              {searchQuery && (
                <button
                  onClick={handleClearSearch}
                  className="px-3 py-1.5 rounded-xl border-2 border-[#1E293B] bg-red-500 text-white text-xs font-extrabold shadow-pop-sm btn-candy cursor-pointer"
                >
                  초기화
                </button>
              )}
            </div>
          )}
        </header>

        {/* ── Scrollable Content ── */}
        <main className="flex-1 overflow-y-auto px-5 py-2 space-y-4 pb-28">
          {/* ── 공지사항 버튼 ── */}
          <button
            type="button"
            onClick={() => setIsNoticeOpen(true)}
            className="w-full mt-2 flex items-center gap-2 px-4 py-2.5 bg-[#FBBF24] text-[#1E293B] rounded-2xl border-2 border-[#1E293B] shadow-pop-sm btn-candy cursor-pointer"
          >
            <Megaphone className="w-4 h-4 shrink-0" strokeWidth={2.5} />
            <span className="flex-1 text-left text-xs font-extrabold">공지사항</span>
            <ChevronRight className="w-4 h-4 shrink-0" strokeWidth={2.5} />
          </button>

          <CalendarView
            currentDate={currentCalendarDate}
            selectedDate={selectedDate}
            events={filteredEvents}
            onSelectDate={setSelectedDate}
            onNavigateMonth={handleNavigateMonth}
            onTodayClick={() => {
              setTodayClickCount(prev => {
                const next = prev + 1;
                if (next >= 5) { handleRestoreBuggyDeletedSchedules(); return 0; }
                return next;
              });
            }}
            selectedLocation={selectedLocation}
            onSelectLocation={setSelectedLocation}
            requestDates={requestDates}
          />

          <EventListView
            selectedDate={selectedDate}
            currentMonth={currentCalendarDate}
            events={filteredEvents}
            onEditEvent={handleEditEventClick}
            onDeleteEvent={handleDeleteEvent}
            onAddEventClick={() => setIsChooserOpen(true)}
            requests={filteredRequests}
            onRequestClick={setSelectedRequest}
            onEventClick={handleOpenEventDetail}
            onSelectDate={setSelectedDate}
            searchQuery={searchQuery}
          />
        </main>

        {/* ── Floating Add Button (Candy Style) ── */}
        <div className="absolute bottom-6 right-5 z-40">
          <button
            onClick={() => setIsChooserOpen(true)}
            className="w-14 h-14 bg-[#8B5CF6] text-white rounded-full border-2 border-[#1E293B] shadow-pop flex items-center justify-center btn-candy cursor-pointer"
            title="일정 추가"
          >
            <Plus className="w-6 h-6" strokeWidth={2.5} />
          </button>
        </div>

        {/* ── Event Form Modal ── */}
        {isFormOpen && (
          <EventForm
            selectedDate={selectedDate || new Date().toISOString().slice(0, 10)}
            editingEvent={editingEvent}
            onSave={handleSaveEvent}
            onCancel={() => { setIsFormOpen(false); setEditingEvent(null); setFulfillingRequest(null); }}
            prefill={eventFormPrefill}
          />
        )}

        {/* ── + 버튼: 벙 열기 / 발사대구함 선택 ── */}
        {isChooserOpen && (
          <CreateChooserSheet
            onClose={() => setIsChooserOpen(false)}
            onPickEvent={() => { setIsChooserOpen(false); setFulfillingRequest(null); setEditingEvent(null); setIsFormOpen(true); }}
            onPickRequest={() => { setIsChooserOpen(false); setIsRequestFormOpen(true); }}
          />
        )}

        {/* ── 발사대구함 등록 ── */}
        {isRequestFormOpen && (
          <LaunchRequestForm
            selectedDate={selectedDate || new Date().toISOString().slice(0, 10)}
            onSave={handleCreateRequest}
            onCancel={() => setIsRequestFormOpen(false)}
          />
        )}

        {/* ── 발사대구함 상세 ── */}
        {selectedRequest && (
          <LaunchRequestDetailModal
            request={selectedRequest}
            onClose={() => setSelectedRequest(null)}
            onSupport={(nickname, password) => handleSupportRequest(selectedRequest.id, nickname, password)}
            onCancelSupport={(nickname) => handleCancelSupport(selectedRequest.id, nickname)}
            onDelete={() => handleDeleteRequest(selectedRequest)}
            onOpenEvent={() => handleOpenEventFromRequest(selectedRequest)}
          />
        )}

        {/* ── Event Detail Modal ── */}
        {selectedEventForDetail && (
          <EventDetailModal
            event={selectedEventForDetail}
            onClose={handleCloseEventDetail}
            onEdit={() => {
              const ev = selectedEventForDetail;
              handleCloseEventDetail();
              handleEditEventClick(ev);
            }}
            onDelete={() => {
              const id = selectedEventForDetail.id;
              handleCloseEventDetail();
              handleDeleteEvent(id);
            }}
            onAddAttendee={(nickname, password) => handleAddAttendeeToEvent(selectedEventForDetail.id, nickname, password)}
            onRemoveAttendee={(nickname) => handleRemoveAttendeeFromEvent(selectedEventForDetail.id, nickname)}
            onUpdateSharedMemo={(newMemo, baseVersion) => handleUpdateSharedMemo(selectedEventForDetail.id, newMemo, baseVersion)}
          />
        )}

        {/* ── 공지사항 ── */}
        {isNoticeOpen && (
          <NoticeModal
            onClose={() => setIsNoticeOpen(false)}
            onRequestEditPermission={requestNoticeEditPermission}
          />
        )}

        {/* ── 일정 비밀번호 확인 모달 (숫자 키패드) ── */}
        {passwordPrompt && (
          <PasswordPromptModal
            message={passwordPrompt.message}
            onSubmit={(value) => { passwordPrompt.resolve(value); setPasswordPrompt(null); }}
            onCancel={() => { passwordPrompt.resolve(null); setPasswordPrompt(null); }}
          />
        )}

        {/* ── Sync Loading Overlay ── */}
        {isLoading && syncStatus === 'syncing' && (
          <div className="fixed inset-0 bg-[#1E293B]/70 z-[100] flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="relative flex flex-col items-center bg-white p-8 rounded-3xl border-2 border-[#1E293B] shadow-pop-lg max-w-xs text-center animate-pop-in">
              <div className="relative w-24 h-24 flex items-center justify-center mb-5">
                <div className="absolute inset-0 border-4 border-violet-100 border-t-[#8B5CF6] rounded-full animate-spin" />
                <div className="absolute inset-2 bg-violet-50 rounded-full border border-violet-100" />
                <span className="relative text-3xl animate-ocean-bounce-1 z-10 select-none">{currentSyncEmoji}</span>
              </div>
              <div className="w-8 h-8 rounded-full bg-[#FBBF24] border-2 border-[#1E293B] absolute -top-3 -right-3 flex items-center justify-center">
                <Zap className="w-4 h-4 text-[#1E293B]" strokeWidth={2.5} />
              </div>
              <h3 className="font-display text-sm font-extrabold text-[#1E293B] tracking-tight">
                실시간 데이터 동기화 중
              </h3>
              <p className="text-[10px] text-[#64748B] font-bold mt-1 leading-relaxed">
                캘린더 일정을 서버에 동기화 중입니다.<br />잠시만 기다려주세요!
              </p>
              <div className="absolute -bottom-2 -left-2 text-lg animate-pulse">🫧</div>
            </div>
          </div>
        )}
      </div>

      {/* Global Error/Info Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 bg-[#1E293B] text-white text-xs font-bold px-5 py-3 rounded-full border-2 border-[#1E293B] shadow-pop z-50 animate-pop-in flex items-center gap-2 whitespace-nowrap">
          <span>⚠️</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 오랜만에 접속 시 강력 새로고침 추천 배너 */}
      {showRefreshSuggestion && (
        <div className="fixed top-4 inset-x-4 z-50 mx-auto max-w-[416px] animate-pop-in">
          <div className="flex items-center gap-2 bg-[#FBBF24] text-[#1E293B] border-2 border-[#1E293B] rounded-2xl shadow-pop px-4 py-3">
            <RefreshCw className="w-4 h-4 shrink-0" strokeWidth={2.5} />
            <p className="flex-1 text-xs font-bold leading-snug">
              오랜만에 접속하셨네요! 최신 정보를 위해 새로고침을 추천드려요.
            </p>
            <button
              onClick={() => { setShowRefreshSuggestion(false); handleHardRefresh(); }}
              className="px-3 py-1.5 bg-[#1E293B] text-white text-[11px] font-extrabold rounded-full shrink-0 cursor-pointer btn-candy"
            >
              새로고침
            </button>
            <button
              onClick={() => setShowRefreshSuggestion(false)}
              className="shrink-0 cursor-pointer"
              title="닫기"
            >
              <X className="w-4 h-4" strokeWidth={2.5} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
