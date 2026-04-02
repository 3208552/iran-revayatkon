import {
  BookOpen,
  Camera,
  CheckCircle2,
  FileAudio,
  FileText,
  Image as ImageIcon,
  LoaderCircle,
  Mic,
  Phone,
  Plus,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { JalaliDatePicker } from '../components/jalali-date-picker';
import { DEFAULT_MINI_APP_FORM } from '../constants/mini-app-form';
import { api, resolveAssetUrl } from '../lib/api';
import {
  buildExternalBrowserUrl,
  getBaleWebApp,
  initializeBaleMiniApp,
  openInBaleExternalBrowser,
  requestBalePhoneNumber,
} from '../lib/bale-miniapp';
import { toPersianDigits } from '../lib/jalali';
import type {
  IranProvinceWithCities,
  MiniAppBootstrapResponse,
  MiniAppFormConfig,
  MiniAppGuide,
} from '../types';

const MAX_VIDEO_SIZE_BYTES = 120 * 1024 * 1024;
const MIN_TEXT_WORDS = 5;
const MIN_VIDEO_DURATION_SECONDS = 5;

type MediaKind = 'audio' | 'image' | 'video';
type MediaSource = 'uploaded' | 'recorded';
type PickerKind = 'audio' | 'image' | 'video';
type UploadStatus = 'queued' | 'uploading' | 'uploaded' | 'error';

type MediaItem = {
  id: string;
  file: File;
  previewUrl: string;
  kind: MediaKind;
  source: MediaSource;
  caption: string;
  durationSeconds: number | null;
  previewFailed?: boolean;
  uploadStatus: UploadStatus;
  uploadProgress: number;
  uploadError: string | null;
  serverMediaId: string | null;
};

type FeedbackState = {
  tone: 'error' | 'success' | 'info';
  title: string;
  items: string[];
  action?: 'retry-audio-permission';
};

type SubmissionSuccessState = {
  id: string;
  trackingCode: string;
};

type DraftSessionState = {
  draftId: string;
  accessToken: string;
};

type FormState = {
  narratorName: string;
  eventDateText: string;
  eventDateGregorian: string;
  province: string;
  city: string;
  narrativeDomain: string;
  narrativeDomainOther: string;
  textNarrative: string;
  phoneNumber: string;
};

function createClientId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function toEnglishDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const persianIndex = '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit);
    if (persianIndex >= 0) {
      return String(persianIndex);
    }

    return String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit));
  });
}

function normalizePhone(value: string) {
  let normalized = toEnglishDigits(value).replace(/[^\d+]/g, '');

  if (normalized.startsWith('+98')) {
    normalized = `0${normalized.slice(3)}`;
  } else if (normalized.startsWith('0098')) {
    normalized = `0${normalized.slice(4)}`;
  } else if (normalized.startsWith('98')) {
    normalized = `0${normalized.slice(2)}`;
  } else if (normalized.startsWith('9') && normalized.length === 10) {
    normalized = `0${normalized}`;
  }

  return normalized.replace(/\D/g, '').slice(0, 11);
}

function countWords(value: string) {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function stripNarrativePrefix(value: string) {
  return value.replace(/^\s*روایت\s+/u, '').trim();
}

function formatFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) {
    return `${toPersianDigits((bytes / (1024 * 1024)).toFixed(1))} مگابایت`;
  }

  if (bytes >= 1024) {
    return `${toPersianDigits((bytes / 1024).toFixed(1))} کیلوبایت`;
  }

  return `${toPersianDigits(bytes)} بایت`;
}

function formatDuration(seconds: number | null) {
  if (seconds == null || Number.isNaN(seconds)) {
    return 'نامشخص';
  }

  const rounded = Math.max(1, Math.round(seconds));
  const minutes = Math.floor(rounded / 60);
  const remainingSeconds = rounded % 60;

  if (minutes <= 0) {
    return `${toPersianDigits(remainingSeconds)} ثانیه`;
  }

  return `${toPersianDigits(minutes)}:${toPersianDigits(
    String(remainingSeconds).padStart(2, '0'),
  )}`;
}

async function getMediaDuration(file: File, elementTag: 'audio' | 'video') {
  return new Promise<number | null>((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const mediaElement = document.createElement(elementTag);
    mediaElement.preload = 'metadata';
    mediaElement.src = objectUrl;

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      mediaElement.removeAttribute('src');
      mediaElement.load();
    };

    mediaElement.onloadedmetadata = () => {
      const duration = Number.isFinite(mediaElement.duration)
        ? mediaElement.duration
        : null;
      cleanup();
      resolve(duration);
    };

    mediaElement.onerror = () => {
      cleanup();
      resolve(null);
    };
  });
}

function parseApiErrors(error: unknown) {
  const fallback = ['ثبت روایت با خطا روبه‌رو شد. لطفاً دوباره تلاش کنید.'];

  if (typeof error !== 'object' || error === null) {
    return fallback;
  }

  const errorWithResponse = error as {
    response?: {
      data?: {
        message?: string | string[];
      };
    };
    message?: string;
    code?: string;
  };

  if (errorWithResponse.code === 'ERR_NETWORK') {
    return [
      'ارتباط با سرور برقرار نشد. اتصال اینترنت یا دسترسی شما به سامانه را بررسی کنید.',
      'فایل‌های انتخاب‌شده حفظ شده‌اند و می‌توانید دوباره ثبت روایت را تکرار کنید.',
    ];
  }

  if (errorWithResponse.code === 'ECONNABORTED') {
    return [
      'زمان انتظار برای پاسخ سرور بیش از حد طولانی شد.',
      'لطفاً دوباره تلاش کنید. فایل‌های شما همچنان در فرم باقی مانده‌اند.',
    ];
  }

  const message = errorWithResponse.response?.data?.message;
  if (Array.isArray(message)) {
    return message.map((item) => String(item));
  }

  if (typeof message === 'string' && message.trim()) {
    return [message];
  }

  if (typeof errorWithResponse.message === 'string' && errorWithResponse.message.trim()) {
    return [errorWithResponse.message];
  }

  return fallback;
}

function stopMediaStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

function blurField(target: HTMLSelectElement | null) {
  if (!target) {
    return;
  }

  window.setTimeout(() => {
    target.blur();
  }, 0);
}

async function getMicrophonePermissionState() {
  if (!navigator.permissions?.query) {
    return null;
  }

  try {
    const status = await navigator.permissions.query({
      name: 'microphone' as PermissionName,
    });
    return status.state;
  } catch {
    return null;
  }
}

export function SubmitStoryPage() {
  const [bootstrap, setBootstrap] = useState<MiniAppBootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [activeGuide, setActiveGuide] = useState<MiniAppGuide | null>(null);
  const [pickerKind, setPickerKind] = useState<PickerKind | null>(null);
  const [selectionNotice, setSelectionNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitProgress, setSubmitProgress] = useState(0);
  const [submitMessage, setSubmitMessage] = useState('');
  const [submitResult, setSubmitResult] = useState<SubmissionSuccessState | null>(null);
  const [draftSession, setDraftSession] = useState<DraftSessionState | null>(null);
  const [recording, setRecording] = useState(false);
  const [requestingAudioPermission, setRequestingAudioPermission] = useState(false);
  const [formState, setFormState] = useState<FormState>({
    narratorName: '',
    eventDateText: '',
    eventDateGregorian: '',
    province: '',
    city: '',
    narrativeDomain: '',
    narrativeDomainOther: '',
    textNarrative: '',
    phoneNumber: '',
  });
  const [audioItems, setAudioItems] = useState<MediaItem[]>([]);
  const [imageItems, setImageItems] = useState<MediaItem[]>([]);
  const [videoItems, setVideoItems] = useState<MediaItem[]>([]);

  const audioUploadInputRef = useRef<HTMLInputElement | null>(null);
  const audioCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const imageGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const imageCameraInputRef = useRef<HTMLInputElement | null>(null);
  const videoGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const videoCameraInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaChunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef<number>(0);
  const baleInitDataRef = useRef('');
  const draftSessionPromiseRef = useRef<Promise<DraftSessionState> | null>(null);
  const browserHandoffStartedRef = useRef(false);
  const [isBaleMiniApp, setIsBaleMiniApp] = useState(false);
  const [externalBrowserUrl, setExternalBrowserUrl] = useState<string | null>(null);

  useEffect(() => {
    const baleApp = initializeBaleMiniApp();
    baleInitDataRef.current = baleApp?.initData ?? '';
    setIsBaleMiniApp(Boolean(baleApp));

    const load = async () => {
      setLoading(true);
      try {
        if (baleApp?.initData) {
          try {
            await api.post('/v1/mini-app/session', {
              baleInitData: baleApp.initData,
            });
          } catch {
            // Session refresh is best-effort here; the form itself should still open.
          }
        }
        const response = await api.get<MiniAppBootstrapResponse>('/v1/mini-app/bootstrap');
        setBootstrap(response.data);
      } catch {
        setFeedback({
          tone: 'error',
          title: 'بارگذاری فرم انجام نشد',
          items: ['دریافت اطلاعات فرم با مشکل روبه‌رو شد. صفحه را دوباره باز کنید.'],
        });
      } finally {
        setLoading(false);
      }
    };

    void load();

    return () => {
      stopMediaStream(mediaStreamRef.current);
      [...audioItems, ...imageItems, ...videoItems].forEach((item) =>
        URL.revokeObjectURL(item.previewUrl),
      );
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectionNotice) {
      return;
    }

    const timer = window.setTimeout(() => {
      setSelectionNotice('');
    }, 3200);

    return () => window.clearTimeout(timer);
  }, [selectionNotice]);

  useEffect(() => {
    if (!bootstrap || !isBaleMiniApp) {
      return;
    }

    const launchMode = bootstrap.launcher?.launchMode ?? 'auto';
    if (launchMode !== 'browser') {
      return;
    }

    const nextUrl = buildExternalBrowserUrl();
    if (nextUrl === window.location.href) {
      return;
    }

    setExternalBrowserUrl(nextUrl);

    if (browserHandoffStartedRef.current) {
      return;
    }

    browserHandoffStartedRef.current = true;
    window.setTimeout(() => {
      openInBaleExternalBrowser(nextUrl);
    }, 180);
  }, [bootstrap, isBaleMiniApp]);

  const formContent: MiniAppFormConfig = bootstrap?.form ?? DEFAULT_MINI_APP_FORM;
  const banner = bootstrap?.banner;
  const guides = bootstrap?.guides ?? [];
  const minEventDate = bootstrap?.minEventDate.gregorian ?? '2026-02-20';
  const maxEventDate =
    bootstrap?.maxEventDate.gregorian ?? new Date().toISOString().slice(0, 10);
  const provinces = bootstrap?.locations?.provinces ?? [];
  const guideMap = useMemo(
    () => new Map(guides.map((guide) => [guide.key, guide])),
    [guides],
  );
  const domainOptions = useMemo(() => {
    const source = bootstrap?.narrativeDomains ?? [];
    return Array.from(new Set(source.map((item) => stripNarrativePrefix(item))));
  }, [bootstrap?.narrativeDomains]);
  const cities = useMemo(() => {
    if (!formState.province) {
      return [];
    }

    return (
      provinces.find((province) => province.name === formState.province)?.cities ?? []
    );
  }, [formState.province, provinces]);

  const totalContentCount =
    audioItems.length +
    imageItems.length +
    videoItems.length +
    (formState.textNarrative.trim() ? 1 : 0);
  const narrativeWordCount = countWords(formState.textNarrative);
  const mediaItems = [...audioItems, ...imageItems, ...videoItems];
  const uploadingItemsCount = mediaItems.filter(
    (item) => item.uploadStatus === 'queued' || item.uploadStatus === 'uploading',
  ).length;
  const failedUploadsCount = mediaItems.filter(
    (item) => item.uploadStatus === 'error',
  ).length;

  function openNativeAudioCapture() {
    setPickerKind(null);
    setFeedback(null);
    setSelectionNotice('ضبط‌کننده گوشی باز شد.');
    audioCaptureInputRef.current?.click();
  }

  function updateForm<K extends keyof FormState>(key: K, value: FormState[K]) {
    setFormState((current) => ({
      ...current,
      [key]: value,
    }));
  }

  function updateMediaItems(
    kind: MediaKind,
    updater: (items: MediaItem[]) => MediaItem[],
  ) {
    if (kind === 'audio') {
      setAudioItems(updater);
      return;
    }

    if (kind === 'image') {
      setImageItems(updater);
      return;
    }

    setVideoItems(updater);
  }

  function updateMediaItem(
    kind: MediaKind,
    targetId: string,
    updater: (item: MediaItem) => MediaItem,
  ) {
    updateMediaItems(kind, (items) =>
      items.map((item) => (item.id === targetId ? updater(item) : item)),
    );
  }

  async function ensureDraftSession() {
    if (draftSession) {
      return draftSession;
    }

    if (draftSessionPromiseRef.current) {
      return draftSessionPromiseRef.current;
    }

    draftSessionPromiseRef.current = (async () => {
      const response = await api.post<{
        draftId: string;
        accessToken: string;
      }>('/v1/mini-app/drafts/session', {
        baleInitData: baleInitDataRef.current || undefined,
      });

      const nextSession = {
        draftId: response.data.draftId,
        accessToken: response.data.accessToken,
      };
      setDraftSession(nextSession);
      return nextSession;
    })();

    try {
      return await draftSessionPromiseRef.current;
    } finally {
      draftSessionPromiseRef.current = null;
    }
  }

  async function uploadMediaItem(item: MediaItem) {
    updateMediaItem(item.kind, item.id, (current) => ({
      ...current,
      uploadStatus: 'uploading',
      uploadProgress: Math.max(current.uploadProgress, 1),
      uploadError: null,
    }));

    try {
      const session = await ensureDraftSession();
      const payload = new FormData();
      payload.append('file', item.file, item.file.name);
      payload.append('kind', item.kind);
      payload.append('source', item.source);
      if (item.durationSeconds != null) {
        payload.append('durationSeconds', String(item.durationSeconds));
      }

      const response = await api.post<{
        mediaId: string;
      }>(`/v1/mini-app/drafts/${session.draftId}/media`, payload, {
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress(progressEvent) {
          if (!progressEvent.total) {
            return;
          }

          const nextProgress = Math.max(
            1,
            Math.min(
              100,
              Math.round((progressEvent.loaded / progressEvent.total) * 100),
            ),
          );
          updateMediaItem(item.kind, item.id, (current) => ({
            ...current,
            uploadStatus: 'uploading',
            uploadProgress: nextProgress,
            uploadError: null,
          }));
        },
      });

      updateMediaItem(item.kind, item.id, (current) => ({
        ...current,
        uploadStatus: 'uploaded',
        uploadProgress: 100,
        uploadError: null,
        serverMediaId: response.data.mediaId,
      }));
    } catch (error) {
      updateMediaItem(item.kind, item.id, (current) => ({
        ...current,
        uploadStatus: 'error',
        uploadProgress: 0,
        uploadError: parseApiErrors(error)[0] ?? 'بارگذاری فایل انجام نشد.',
      }));
    }
  }

  function queueMediaUploads(items: MediaItem[]) {
    items.forEach((item) => {
      void uploadMediaItem(item);
    });
  }

  function retryMediaUpload(item: MediaItem) {
    if (item.uploadStatus === 'uploading') {
      return;
    }

    void uploadMediaItem(item);
  }

  async function revokeAndRemove(item: MediaItem) {
    URL.revokeObjectURL(item.previewUrl);

    updateMediaItems(item.kind, (items) =>
      items.filter((currentItem) => currentItem.id !== item.id),
    );

    if (!item.serverMediaId || !draftSession) {
      return;
    }

    try {
      await api.delete(
        `/v1/mini-app/drafts/${draftSession.draftId}/media/${item.serverMediaId}`,
        {
          headers: {
            Authorization: `Bearer ${draftSession.accessToken}`,
          },
        },
      );
    } catch {
      setFeedback({
        tone: 'info',
        title: 'حذف فایل از پیش‌نویس کامل نشد',
        items: ['فایل از فرم حذف شد، اما حذف آن از سرور کامل نشد. در ثبت نهایی دوباره همگام‌سازی می‌شود.'],
      });
    }
  }

  function markVideoPreviewFailed(targetId: string) {
    setVideoItems((current) =>
      current.map((item) =>
        item.id === targetId ? { ...item, previewFailed: true } : item,
      ),
    );
  }

  function setSuccessNotice(message: string) {
    setSelectionNotice(message);
  }

  function appendAudioItems(files: MediaItem[]) {
    if (!files.length) {
      return;
    }

    setAudioItems((current) => [...current, ...files]);
    setSuccessNotice(`${toPersianDigits(files.length)} فایل صوتی برای بارگذاری آماده شد.`);
    queueMediaUploads(files);
  }

  function appendImageItems(files: MediaItem[]) {
    if (!files.length) {
      return;
    }

    setImageItems((current) => [...current, ...files]);
    setSuccessNotice(`${toPersianDigits(files.length)} تصویر برای بارگذاری آماده شد.`);
    queueMediaUploads(files);
  }

  function appendVideoItems(files: MediaItem[]) {
    if (!files.length) {
      return;
    }

    setVideoItems((current) => [...current, ...files]);
    setSuccessNotice(`${toPersianDigits(files.length)} ویدئو برای بارگذاری آماده شد.`);
    queueMediaUploads(files);
  }

  async function addAudioFiles(fileList: FileList | null, source: MediaSource) {
    if (!fileList?.length) {
      return;
    }

    const items = await Promise.all(
      Array.from(fileList).map(async (file) => ({
        id: createClientId(),
        file,
        previewUrl: URL.createObjectURL(file),
        kind: 'audio' as const,
        source,
        caption: '',
        durationSeconds: await getMediaDuration(file, 'audio'),
        previewFailed: false,
        uploadStatus: 'queued' as const,
        uploadProgress: 0,
        uploadError: null,
        serverMediaId: null,
      })),
    );

    appendAudioItems(items);
  }

  async function addImageFiles(
    fileList: FileList | null,
    source: MediaSource = 'uploaded',
  ) {
    if (!fileList?.length) {
      return;
    }

    const items = Array.from(fileList).map((file) => ({
      id: createClientId(),
      file,
      previewUrl: URL.createObjectURL(file),
      kind: 'image' as const,
      source,
      caption: '',
      durationSeconds: null,
      previewFailed: false,
      uploadStatus: 'queued' as const,
      uploadProgress: 0,
      uploadError: null,
      serverMediaId: null,
    }));

    appendImageItems(items);
  }

  async function addVideoFiles(
    fileList: FileList | null,
    source: MediaSource = 'uploaded',
  ) {
    if (!fileList?.length) {
      return;
    }

    const errors: string[] = [];
    const validItems: MediaItem[] = [];

    for (const file of Array.from(fileList)) {
      if (file.size > MAX_VIDEO_SIZE_BYTES) {
        errors.push(`حجم ویدئوی «${file.name}» بیشتر از ۱۲۰ مگابایت است.`);
        continue;
      }

      const durationSeconds = await getMediaDuration(file, 'video');
      if (durationSeconds != null && durationSeconds <= MIN_VIDEO_DURATION_SECONDS) {
        errors.push(`ویدئوی «${file.name}» باید بیشتر از ۵ ثانیه باشد.`);
        continue;
      }

      validItems.push({
        id: createClientId(),
        file,
        previewUrl: URL.createObjectURL(file),
        kind: 'video',
        source,
        caption: '',
        durationSeconds,
        previewFailed: false,
        uploadStatus: 'queued',
        uploadProgress: 0,
        uploadError: null,
        serverMediaId: null,
      });
    }

    if (errors.length) {
      setFeedback({
        tone: 'error',
        title: 'بعضی ویدئوها پذیرفته نشدند',
        items: errors,
      });
    }

    appendVideoItems(validItems);
  }

  async function startAudioRecording() {
    if (recording || requestingAudioPermission) {
      return;
    }

    const hasBaleMiniApp = isBaleMiniApp || Boolean(getBaleWebApp());
    const canUseNativeAudioCapture = /android|iphone|ipad/i.test(
      navigator.userAgent,
    );

    if (hasBaleMiniApp && canUseNativeAudioCapture) {
      openNativeAudioCapture();
      return;
    }

    if (
      !window.isSecureContext ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setFeedback({
        tone: 'error',
        title: 'ضبط داخلی فعال نیست',
        items: [
          'برای ضبط مستقیم صدا باید فرم از آدرس امن https باز شود و مرورگر دسترسی میکروفن را پشتیبانی کند.',
        ],
      });
      return;
    }

    setFeedback(null);
    setRequestingAudioPermission(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stopMediaStream(mediaStreamRef.current);
      mediaStreamRef.current = stream;
      mediaChunksRef.current = [];
      recordingStartedAtRef.current = Date.now();

      const preferredMimeTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
      ];
      const supportedMimeType = preferredMimeTypes.find((item) =>
        MediaRecorder.isTypeSupported(item),
      );

      const recorder = supportedMimeType
        ? new MediaRecorder(stream, { mimeType: supportedMimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          mediaChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        setRecording(false);
        stopMediaStream(mediaStreamRef.current);
        setFeedback({
          tone: 'error',
          title: 'ضبط صدا انجام نشد',
          items: ['در شروع ضبط صدا مشکلی پیش آمد. دوباره تلاش کنید.'],
        });
      };

      recorder.onstop = () => {
        stopMediaStream(mediaStreamRef.current);
        mediaStreamRef.current = null;
        setRecording(false);

        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(mediaChunksRef.current, { type: mimeType });
        if (!blob.size) {
          return;
        }

        const extension = mimeType.includes('ogg')
          ? 'ogg'
          : mimeType.includes('mp4')
            ? 'm4a'
            : 'webm';
        const recordedFile = new File(
          [blob],
          `recorded-audio-${Date.now()}.${extension}`,
          { type: mimeType },
        );
        const previewUrl = URL.createObjectURL(recordedFile);
        const estimatedDuration = Math.max(
          1,
          Math.round((Date.now() - recordingStartedAtRef.current) / 1000),
        );

        appendAudioItems([
          {
            id: createClientId(),
            file: recordedFile,
            previewUrl,
            kind: 'audio',
            source: 'recorded',
            caption: '',
            durationSeconds: estimatedDuration,
            previewFailed: false,
            uploadStatus: 'queued',
            uploadProgress: 0,
            uploadError: null,
            serverMediaId: null,
          },
        ]);
      };

      mediaRecorderRef.current = recorder;
      setPickerKind(null);
      setFeedback(null);
      recorder.start();
      setRecording(true);
      setSelectionNotice('ضبط صدا شروع شد.');
    } catch {
      const permissionState = await getMicrophonePermissionState();

      if (canUseNativeAudioCapture) {
        openNativeAudioCapture();
        return;
      }

      setFeedback({
        tone: 'error',
        title: 'مجوز میکروفن دریافت نشد',
        items:
          permissionState === 'denied'
            ? [
                'دسترسی میکروفن برای این صفحه یا برای اپ میزبان بسته است. لطفاً مجوز میکروفن را در تنظیمات گوشی یا وب‌ویوی بله فعال کنید و دوباره درخواست دسترسی را بزنید.',
              ]
            : [
                'برای ضبط داخلی صدا، روی دکمه «درخواست دوباره دسترسی» بزنید تا مجوز میکروفن از شما گرفته شود.',
              ],
        action: 'retry-audio-permission',
      });
    } finally {
      setRequestingAudioPermission(false);
    }
  }

  function stopAudioRecording() {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
      return;
    }

    mediaRecorderRef.current.stop();
  }

  function resetForm() {
    [...audioItems, ...imageItems, ...videoItems].forEach((item) =>
      URL.revokeObjectURL(item.previewUrl),
    );

    setFormState({
      narratorName: '',
      eventDateText: '',
      eventDateGregorian: '',
      province: '',
      city: '',
      narrativeDomain: '',
      narrativeDomainOther: '',
      textNarrative: '',
      phoneNumber: '',
    });
    setAudioItems([]);
    setImageItems([]);
    setVideoItems([]);
    setDraftSession(null);
  }

  function validateForm() {
    const errors: string[] = [];
    const effectiveDomain =
      formState.narrativeDomain === 'سایر'
        ? formState.narrativeDomainOther.trim()
        : formState.narrativeDomain.trim();

    if (formState.narratorName.trim().length < 2) {
      errors.push('نام راوی را وارد کنید.');
    }

    if (!formState.eventDateGregorian) {
      errors.push('زمان وقوع حادثه یا رویداد را انتخاب کنید.');
    }

    if (!formState.province) {
      errors.push('استان محل وقوع حادثه یا رویداد را انتخاب کنید.');
    }

    if (!formState.city) {
      errors.push('شهرستان محل وقوع حادثه یا رویداد را انتخاب کنید.');
    }

    if (!formState.narrativeDomain) {
      errors.push('حوزه روایت را انتخاب کنید.');
    }

    if (formState.narrativeDomain === 'سایر' && !formState.narrativeDomainOther.trim()) {
      errors.push('حوزه روایت را در بخش سایر بنویسید.');
    }

    if (
      !formState.textNarrative.trim() &&
      !audioItems.length &&
      !imageItems.length &&
      !videoItems.length
    ) {
      errors.push('حداقل یکی از محتواهای متن، صوت، تصویر یا ویدئو را ثبت کنید.');
    }

    if (
      formState.textNarrative.trim() &&
      countWords(formState.textNarrative) < MIN_TEXT_WORDS
    ) {
      errors.push('روایت متنی باید حداقل ۵ کلمه باشد.');
    }

    if (uploadingItemsCount > 0) {
      errors.push('بارگذاری فایل‌ها هنوز کامل نشده است. کمی صبر کنید تا آپلود همه فایل‌ها تمام شود.');
    }

    if (failedUploadsCount > 0) {
      errors.push('برخی فایل‌ها بارگذاری نشده‌اند. فایل‌های خطادار را حذف کنید یا دوباره انتخاب نمایید.');
    }

    if (formState.phoneNumber && !/^09\d{9}$/.test(normalizePhone(formState.phoneNumber))) {
      errors.push('شماره موبایل باید با ۰۹ شروع شود و ۱۱ رقمی باشد.');
    }

    for (const videoItem of videoItems) {
      if (
        videoItem.durationSeconds != null &&
        videoItem.durationSeconds <= MIN_VIDEO_DURATION_SECONDS
      ) {
        errors.push(`ویدئوی «${videoItem.file.name}» باید بیشتر از ۵ ثانیه باشد.`);
      }

      if (videoItem.file.size > MAX_VIDEO_SIZE_BYTES) {
        errors.push(`حجم ویدئوی «${videoItem.file.name}» بیشتر از ۱۲۰ مگابایت است.`);
      }
    }

    return { errors, effectiveDomain };
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) {
      return;
    }

    const { errors, effectiveDomain } = validateForm();
    if (errors.length) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setFeedback({
        tone: 'error',
        title: 'فرم نیاز به تکمیل دارد',
        items: errors,
      });
      return;
    }

    if (draftSession) {
      setIsSubmitting(true);
      setSubmitProgress(0);
      setSubmitMessage('در حال نهایی‌سازی ثبت روایت...');

      try {
        const keepMediaIds = mediaItems
          .map((item) => item.serverMediaId)
          .filter((mediaId): mediaId is string => Boolean(mediaId));

        if (keepMediaIds.length !== mediaItems.length) {
          throw new Error('همه فایل‌های انتخاب‌شده هنوز به‌طور کامل روی سرور ثبت نشده‌اند.');
        }

        const response = await api.post(
          `/v1/mini-app/drafts/${draftSession.draftId}/submit`,
          {
            narratorName: formState.narratorName.trim(),
            eventDateText: formState.eventDateText,
            eventDateGregorian: formState.eventDateGregorian,
            province: formState.province,
            city: formState.city,
            narrativeDomain: effectiveDomain,
            narrativeDomainOther:
              formState.narrativeDomain === 'سایر'
                ? formState.narrativeDomainOther.trim()
                : null,
            textNarrative: formState.textNarrative.trim() || null,
            phoneNumber: formState.phoneNumber.trim()
              ? normalizePhone(formState.phoneNumber.trim())
              : null,
            baleInitData: baleInitDataRef.current || null,
            keepMediaIds,
            mediaOrder: mediaItems
              .map((item) => item.serverMediaId)
              .filter((mediaId): mediaId is string => Boolean(mediaId)),
            imageCaptionsByMediaId: Object.fromEntries(
              imageItems
                .filter((item) => item.serverMediaId)
                .map((item) => [item.serverMediaId as string, item.caption.trim()]),
            ),
          },
          {
            headers: {
              Authorization: `Bearer ${draftSession.accessToken}`,
            },
          },
        );

        setSubmitMessage('روایت شما ثبت شد.');
        setSubmitProgress(100);
        resetForm();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setFeedback(null);
        setSelectionNotice('');
        setSubmitResult({
          id: String(response.data?.id ?? ''),
          trackingCode: String(response.data?.trackingCode ?? '---'),
        });
      } catch (error) {
        setSubmitProgress(0);
        setSubmitMessage('');
        setFeedback({
          tone: 'error',
          title: 'ثبت روایت انجام نشد',
          items: parseApiErrors(error),
        });
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const payload = new FormData();
    payload.append('narratorName', formState.narratorName.trim());
    payload.append('eventDateText', formState.eventDateText);
    payload.append('eventDateGregorian', formState.eventDateGregorian);
    payload.append('province', formState.province);
    payload.append('city', formState.city);
    payload.append('narrativeDomain', effectiveDomain);
    if (formState.narrativeDomain === 'سایر' && formState.narrativeDomainOther.trim()) {
      payload.append('narrativeDomainOther', formState.narrativeDomainOther.trim());
    }
    if (formState.textNarrative.trim()) {
      payload.append('textNarrative', formState.textNarrative.trim());
    }
    if (formState.phoneNumber.trim()) {
      payload.append('phoneNumber', normalizePhone(formState.phoneNumber.trim()));
    }
    if (baleInitDataRef.current) {
      payload.append('baleInitData', baleInitDataRef.current);
    }

    payload.append(
      'imageCaptions',
      JSON.stringify(imageItems.map((item) => item.caption.trim())),
    );

    for (const item of audioItems) {
      payload.append(
        item.source === 'recorded' ? 'recordedAudio' : 'audioFiles',
        item.file,
        item.file.name,
      );
    }

    imageItems.forEach((item) => payload.append('images', item.file, item.file.name));
    videoItems.forEach((item) => payload.append('videos', item.file, item.file.name));

    setIsSubmitting(true);
    setSubmitProgress(0);
    setSubmitMessage('در حال بارگذاری روایت...');

    try {
      const response = await api.post('/v1/narratives/mini-app', payload, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress(progressEvent) {
          if (!progressEvent.total) {
            return;
          }

          const nextProgress = Math.round(
            (progressEvent.loaded / progressEvent.total) * 100,
          );
          setSubmitProgress(nextProgress);
          setSubmitMessage(
            nextProgress >= 100
              ? 'در حال نهایی‌سازی ثبت روایت...'
              : 'در حال بارگذاری روایت...',
          );
        },
      });

      setSubmitMessage('روایت شما ثبت شد.');
      setSubmitProgress(100);
      resetForm();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setFeedback(null);
      setSelectionNotice('');
      setSubmitResult({
        id: String(response.data?.id ?? ''),
        trackingCode: String(response.data?.trackingCode ?? '---'),
      });
      return;
      setFeedback({
        tone: 'success',
        title: 'روایت شما ثبت شد',
        items: [
          `کد پیگیری شما ${toPersianDigits(
            response.data?.trackingCode ?? '---',
          )} است.`,
        ],
      });
    } catch (error) {
      setSubmitProgress(0);
      setSubmitMessage('');
      setFeedback({
        tone: 'error',
        title: 'ثبت روایت انجام نشد',
        items: parseApiErrors(error),
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRequestPhone() {
    const phoneNumber = await requestBalePhoneNumber();
    if (!phoneNumber) {
      setFeedback({
        tone: 'info',
        title: 'شماره‌ای دریافت نشد',
        items: ['اگر تمایل دارید، شماره موبایل را به‌صورت دستی وارد کنید.'],
      });
      return;
    }

    updateForm('phoneNumber', normalizePhone(phoneNumber));
  }

  function renderUploadState(item: MediaItem) {
    const isUploading =
      item.uploadStatus === 'queued' || item.uploadStatus === 'uploading';

    return (
      <div className={`inline-upload-state is-${item.uploadStatus}`}>
        <div className="inline-upload-state-row">
          <span>
            {item.uploadStatus === 'uploaded'
              ? 'بارگذاری انجام شد'
              : item.uploadStatus === 'error'
                ? item.uploadError || 'بارگذاری انجام نشد'
                : item.uploadStatus === 'queued'
                  ? 'در صف بارگذاری'
                  : `در حال بارگذاری ${toPersianDigits(item.uploadProgress)}٪`}
          </span>

          {item.uploadStatus === 'error' ? (
            <button
              className="ghost-button mini-inline-button"
              onClick={() => retryMediaUpload(item)}
              type="button"
            >
              تلاش دوباره
            </button>
          ) : null}
        </div>

        {isUploading ? (
          <div className="inline-upload-progress">
            <div style={{ width: `${Math.max(8, item.uploadProgress)}%` }} />
          </div>
        ) : null}
      </div>
    );
  }

  if (loading) {
    return (
      <section className="panel">
        <div className="wrap-row">
          <LoaderCircle className="spin" size={18} />
          <p>در حال بارگذاری فرم ثبت روایت...</p>
        </div>
      </section>
    );
  }

  if (submitResult) {
    return (
      <div className="public-page-stack">
        <section className="miniapp-section-card submission-success-card">
          <div className="feedback-modal-icon feedback-modal-icon-success submission-success-icon">
            <CheckCircle2 size={22} />
          </div>
          <div className="submission-success-copy">
            <h1>روایت شما ثبت شد</h1>
            <p>
              کد پیگیری شما{' '}
              <strong>{toPersianDigits(submitResult.trackingCode)}</strong> است.
            </p>
            <p>
              روایت شما برای بررسی ثبت شد و از بخش روایت‌های من می‌توانید وضعیت آن
              را دنبال کنید.
            </p>
          </div>

          <div className="submission-success-code">
            <span>کد پیگیری</span>
            <strong>{toPersianDigits(submitResult.trackingCode)}</strong>
          </div>

          <div className="button-row wrap">
            <Link className="primary-button" to="/archive">
              مشاهده روایت‌های من
            </Link>
            <button
              className="ghost-button"
              onClick={() => {
                setSubmitResult(null);
                setFeedback(null);
                setSubmitMessage('');
                setSubmitProgress(0);
              }}
              type="button"
            >
              ثبت روایت جدید
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (externalBrowserUrl) {
    return (
      <div className="public-page-stack">
        <section className="miniapp-section-card submission-success-card">
          <div className="submission-success-copy">
            <h1>در حال باز کردن فرم در مرورگر</h1>
            <p>
              برای فعال بودن ضبط صدا، دوربین، فیلم‌برداری و بارگذاری مستقیم،
              این فرم باید در مرورگر اصلی دستگاه باز شود.
            </p>
            <p>
              اگر صفحه به‌صورت خودکار باز نشد، روی دکمه زیر بزنید.
            </p>
          </div>

          <div className="button-row wrap">
            <button
              className="primary-button"
              onClick={() => {
                openInBaleExternalBrowser(externalBrowserUrl);
              }}
              type="button"
            >
              باز کردن در مرورگر
            </button>
            <a
              className="ghost-button"
              href={externalBrowserUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              لینک مستقیم
            </a>
          </div>
        </section>
      </div>
    );
  }

  return (
    <>
      <div className="public-page-stack">
        <section className="miniapp-banner miniapp-banner-compact">
          <div className="miniapp-banner-art miniapp-banner-art-compact">
            <img
              alt={banner?.title || 'ایران را روایت کن'}
              src={resolveAssetUrl(
                banner?.imageUrl || '/miniapp-banner.jpg?v=20260329-3',
              )}
            />
          </div>
        </section>

        <section className="miniapp-section-card miniapp-title-card">
          <h1>{formContent.pageTitle}</h1>
        </section>

        {selectionNotice ? (
          <div className="upload-feedback compact-feedback">
            <div className="wrap-row">
              <CheckCircle2 size={18} />
              <strong>{selectionNotice}</strong>
            </div>
          </div>
        ) : null}

        {isSubmitting || submitMessage ? (
          <div className="upload-status-box compact-status-box">
            <div className="upload-status-head">
              <strong>{submitMessage || 'در حال آماده‌سازی روایت...'}</strong>
              <span>{toPersianDigits(submitProgress)}٪</span>
            </div>
            <div className="progress-bar">
              <div style={{ width: `${submitProgress}%` }} />
            </div>
          </div>
        ) : null}

        <form className="miniapp-form compact-miniapp-form" onSubmit={handleSubmit}>
          <div className="compact-form-grid">
            <section className="miniapp-section-card">
              <label className="field">
                <span>{formContent.narratorNameLabel}</span>
                <input
                  onChange={(event) => updateForm('narratorName', event.target.value)}
                  placeholder={formContent.narratorNamePlaceholder}
                  value={formState.narratorName}
                />
              </label>
            </section>

            <section className="miniapp-section-card compact-field-cluster">
              <div className="compact-grid compact-grid-two">
                <label className="field">
                  <span>{formContent.eventDateLabel}</span>
                  <JalaliDatePicker
                    maxDate={maxEventDate}
                    minDate={minEventDate}
                    onChange={({ gregorian, label }) => {
                      updateForm('eventDateGregorian', gregorian);
                      updateForm('eventDateText', label);
                    }}
                    value={formState.eventDateGregorian}
                  />
                </label>

                <label className="field">
                  <span>{formContent.provinceLabel}</span>
                  <select
                    onChange={(event) => {
                      updateForm('province', event.target.value);
                      updateForm('city', '');
                      blurField(event.currentTarget);
                    }}
                    value={formState.province}
                  >
                    <option value="">{formContent.provincePlaceholder}</option>
                    {provinces.map((province: IranProvinceWithCities) => (
                      <option key={province.id} value={province.name}>
                        {province.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="compact-grid compact-grid-two">
                <label className="field">
                  <span>{formContent.cityLabel}</span>
                  <select
                    disabled={!formState.province}
                    onChange={(event) => {
                      updateForm('city', event.target.value);
                      blurField(event.currentTarget);
                    }}
                    value={formState.city}
                  >
                    <option value="">{formContent.cityPlaceholder}</option>
                    {cities.map((city) => (
                      <option key={city.id} value={city.name}>
                        {city.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>{formContent.narrativeDomainLabel}</span>
                  <select
                    onChange={(event) => {
                      updateForm('narrativeDomain', event.target.value);
                      blurField(event.currentTarget);
                    }}
                    value={formState.narrativeDomain}
                  >
                    <option value="">حوزه را انتخاب کنید</option>
                    {domainOptions.map((domain) => (
                      <option key={domain} value={domain}>
                        {domain}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {formState.narrativeDomain === 'سایر' ? (
                <label className="field">
                  <span>سایر</span>
                  <input
                    onChange={(event) =>
                      updateForm('narrativeDomainOther', event.target.value)
                    }
                    placeholder={formContent.narrativeDomainOtherPlaceholder}
                    value={formState.narrativeDomainOther}
                  />
                </label>
              ) : null}
            </section>

            <section className="miniapp-section-card">
              <div className="section-headline section-headline-compact">
                <div>
                  <h3>{formContent.contentBundleTitle}</h3>
                </div>
              </div>
              <p className="field-hint compact-intro-copy">
                {formContent.contentBundleDescription}
              </p>

              <div className="media-section-grid">
                <article className="media-upload-card media-upload-card-compact">
                  <div className="media-upload-head media-upload-head-compact">
                    <div className="section-label-row section-label-row-inline">
                      <FileAudio size={18} />
                      <strong>{formContent.audioTitle}</strong>
                      {guideMap.get('audio') ? (
                        <button
                          className="ghost-button guide-inline-button"
                          onClick={() => setActiveGuide(guideMap.get('audio') ?? null)}
                          type="button"
                        >
                          <BookOpen size={13} />
                          راهنما
                        </button>
                      ) : null}
                    </div>
                    <div className="section-action-group">
                      <button
                        className="primary-button mini-button"
                        onClick={() => setPickerKind('audio')}
                        type="button"
                      >
                        <Plus size={15} />
                        افزودن
                      </button>
                    </div>
                  </div>

                  {recording ? (
                    <div className="audio-recorder-box">
                      <span className="pill">در حال ضبط...</span>
                      <button
                        className="ghost-button mini-button"
                        onClick={stopAudioRecording}
                        type="button"
                      >
                        <Mic size={15} />
                        {formContent.audioStopButton}
                      </button>
                    </div>
                  ) : null}

                  {audioItems.length ? (
                    <div className="media-upload-list">
                      {audioItems.map((item) => (
                        <article key={item.id} className="media-upload-card preview-card">
                          <div className="media-upload-head">
                            <div>
                              <strong>{item.file.name}</strong>
                              <div className="field-hint">
                                {formatFileSize(item.file.size)} |{' '}
                                {formatDuration(item.durationSeconds)}
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                void revokeAndRemove(item);
                              }}
                              type="button"
                            >
                              <Trash2 size={16} />
                              <span>حذف</span>
                            </button>
                          </div>
                          {renderUploadState(item)}
                          <audio controls preload="metadata" src={item.previewUrl} />
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="field-hint compact-empty-state">
                      هنوز فایل صوتی اضافه نشده است.
                    </p>
                  )}
                </article>

                <article className="media-upload-card media-upload-card-compact">
                  <div className="media-upload-head media-upload-head-compact">
                    <div className="section-label-row section-label-row-inline">
                      <ImageIcon size={18} />
                      <strong>{formContent.imageTitle}</strong>
                      {guideMap.get('image') ? (
                        <button
                          className="ghost-button guide-inline-button"
                          onClick={() => setActiveGuide(guideMap.get('image') ?? null)}
                          type="button"
                        >
                          <BookOpen size={13} />
                          راهنما
                        </button>
                      ) : null}
                    </div>
                    <div className="section-action-group">
                      <button
                        className="primary-button mini-button"
                        onClick={() => setPickerKind('image')}
                        type="button"
                      >
                        <Plus size={15} />
                        افزودن
                      </button>
                    </div>
                  </div>

                  {imageItems.length ? (
                    <div className="media-upload-list">
                      {imageItems.map((item) => (
                        <article key={item.id} className="media-upload-card preview-card">
                          <div className="media-upload-head">
                            <div>
                              <strong>{item.file.name}</strong>
                              <div className="field-hint">{formatFileSize(item.file.size)}</div>
                            </div>
                            <button
                              onClick={() => {
                                void revokeAndRemove(item);
                              }}
                              type="button"
                            >
                              <Trash2 size={16} />
                              <span>حذف</span>
                            </button>
                          </div>
                          {renderUploadState(item)}
                          <img alt={item.file.name} src={item.previewUrl} />
                          <label className="field">
                            <span>توضیح تصویر (اختیاری)</span>
                            <textarea
                              onChange={(event) =>
                                setImageItems((current) =>
                                  current.map((currentItem) =>
                                    currentItem.id === item.id
                                      ? { ...currentItem, caption: event.target.value }
                                      : currentItem,
                                  ),
                                )
                              }
                              placeholder={formContent.imageCaptionPlaceholder}
                              rows={2}
                              value={item.caption}
                            />
                          </label>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="field-hint compact-empty-state">
                      هنوز تصویری اضافه نشده است.
                    </p>
                  )}
                </article>

                <article className="media-upload-card media-upload-card-compact">
                  <div className="media-upload-head media-upload-head-compact">
                    <div className="section-label-row section-label-row-inline">
                      <Video size={18} />
                      <strong>{formContent.videoTitle}</strong>
                      {guideMap.get('video') ? (
                        <button
                          className="ghost-button guide-inline-button"
                          onClick={() => setActiveGuide(guideMap.get('video') ?? null)}
                          type="button"
                        >
                          <BookOpen size={13} />
                          راهنما
                        </button>
                      ) : null}
                    </div>
                    <div className="section-action-group">
                      <button
                        className="primary-button mini-button"
                        onClick={() => setPickerKind('video')}
                        type="button"
                      >
                        <Plus size={15} />
                        افزودن
                      </button>
                    </div>
                  </div>

                  {videoItems.length ? (
                    <div className="media-upload-list">
                      {videoItems.map((item) => (
                        <article key={item.id} className="media-upload-card preview-card">
                          <div className="media-upload-head">
                            <div>
                              <strong>{item.file.name}</strong>
                              <div className="field-hint">
                                {formatFileSize(item.file.size)} |{' '}
                                {formatDuration(item.durationSeconds)}
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                void revokeAndRemove(item);
                              }}
                              type="button"
                            >
                              <Trash2 size={16} />
                              <span>حذف</span>
                            </button>
                          </div>
                          {renderUploadState(item)}
                          {item.previewFailed ? (
                            <div className="video-preview-fallback">
                              <Video size={22} />
                              <strong>پیش‌نمایش این ویدئو در این دستگاه در دسترس نیست.</strong>
                              <span>فایل ویدئویی شما همچنان برای ثبت نگه داشته شده است.</span>
                            </div>
                          ) : (
                            <video
                              controls
                              playsInline
                              preload="metadata"
                              src={item.previewUrl}
                              onError={() => markVideoPreviewFailed(item.id)}
                            />
                          )}
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="field-hint compact-empty-state">
                      هنوز ویدئویی اضافه نشده است.
                    </p>
                  )}
                </article>
              </div>
            </section>

            <section className="miniapp-section-card">
              <div className="media-upload-head media-upload-head-compact">
                <div className="section-label-row section-label-row-inline">
                  <FileText size={18} />
                  <strong>{formContent.textTitle}</strong>
                  {guideMap.get('text') ? (
                    <button
                      className="ghost-button guide-inline-button"
                      onClick={() => setActiveGuide(guideMap.get('text') ?? null)}
                      type="button"
                    >
                      <BookOpen size={13} />
                      راهنما
                    </button>
                  ) : null}
                </div>
              </div>

              <label className="field">
                <textarea
                  onChange={(event) => updateForm('textNarrative', event.target.value)}
                  placeholder={formContent.textPlaceholder}
                  rows={5}
                  value={formState.textNarrative}
                />
                <small className="field-hint">
                  تعداد کلمات روایت: {toPersianDigits(narrativeWordCount)}
                </small>
              </label>
            </section>

            <section className="miniapp-section-card">
              <div className="media-upload-head media-upload-head-compact">
                <div className="section-label-row">
                  <Phone size={18} />
                  <strong>{formContent.phoneTitle}</strong>
                </div>
                <button
                  className="ghost-button mini-button"
                  onClick={handleRequestPhone}
                  type="button"
                >
                  <Phone size={15} />
                  {formContent.phoneRequestButton}
                </button>
              </div>
              <p className="field-hint compact-intro-copy">{formContent.phoneDescription}</p>
              <label className="field">
                <input
                  dir="ltr"
                  inputMode="numeric"
                  onChange={(event) =>
                    updateForm('phoneNumber', normalizePhone(event.target.value))
                  }
                  placeholder={formContent.phonePlaceholder}
                  value={formState.phoneNumber}
                />
              </label>
            </section>
          </div>

          <div className="content-summary compact-content-summary">
            <span className={`content-pill${totalContentCount ? '' : ' is-empty'}`}>
              {totalContentCount
                ? `${toPersianDigits(totalContentCount)} بخش محتوا آماده ثبت است`
                : 'حداقل یک محتوای روایت را اضافه کنید'}
            </span>
            {uploadingItemsCount > 0 ? (
              <span className="content-pill upload-pill-info">
                {toPersianDigits(uploadingItemsCount)} فایل در حال بارگذاری است
              </span>
            ) : null}
            {failedUploadsCount > 0 ? (
              <span className="content-pill upload-pill-error">
                {toPersianDigits(failedUploadsCount)} فایل نیاز به بارگذاری دوباره دارد
              </span>
            ) : null}
          </div>

          <button
            className="primary-button submit-wide-button"
            disabled={isSubmitting || uploadingItemsCount > 0}
            type="submit"
          >
            {isSubmitting || uploadingItemsCount > 0 ? (
              <LoaderCircle className="spin" size={18} />
            ) : (
              <Upload size={18} />
            )}
            {uploadingItemsCount > 0
              ? `در حال بارگذاری ${toPersianDigits(uploadingItemsCount)} فایل`
              : formContent.submitButtonText}
          </button>

          <div className="miniapp-hidden-inputs" aria-hidden="true">
            <input
              accept="audio/*"
              capture
              hidden
              onChange={(event) => {
                void addAudioFiles(event.target.files, 'recorded');
                event.currentTarget.value = '';
              }}
              ref={audioCaptureInputRef}
              type="file"
            />
            <input
              accept="audio/*"
              hidden
              multiple
              onChange={(event) => {
                void addAudioFiles(event.target.files, 'uploaded');
                event.currentTarget.value = '';
              }}
              ref={audioUploadInputRef}
              type="file"
            />
            <input
              accept="image/*"
              hidden
              multiple
              onChange={(event) => {
                void addImageFiles(event.target.files, 'uploaded');
                event.currentTarget.value = '';
              }}
              ref={imageGalleryInputRef}
              type="file"
            />
            <input
              accept="image/*"
              capture="environment"
              hidden
              onChange={(event) => {
                void addImageFiles(event.target.files, 'recorded');
                event.currentTarget.value = '';
              }}
              ref={imageCameraInputRef}
              type="file"
            />
            <input
              accept="video/*"
              hidden
              multiple
              onChange={(event) => {
                void addVideoFiles(event.target.files, 'uploaded');
                event.currentTarget.value = '';
              }}
              ref={videoGalleryInputRef}
              type="file"
            />
            <input
              accept="video/*"
              capture="environment"
              hidden
              onChange={(event) => {
                void addVideoFiles(event.target.files, 'recorded');
                event.currentTarget.value = '';
              }}
              ref={videoCameraInputRef}
              type="file"
            />
          </div>
        </form>
      </div>

      {pickerKind ? (
        <div className="guide-modal-backdrop" onClick={() => setPickerKind(null)}>
          <div
            className="guide-modal choice-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="feedback-modal-head">
              <div>
                <strong>افزودن محتوا</strong>
                <p>
                  {pickerKind === 'audio'
                    ? 'برای روایت صوتی یکی از گزینه‌های زیر را انتخاب کنید.'
                    : pickerKind === 'image'
                      ? 'می‌توانید فایل موجود را انتخاب کنید یا تصویر جدید بگیرید.'
                      : 'می‌توانید فایل موجود را انتخاب کنید یا ویدئوی جدید بگیرید.'}
                </p>
              </div>
              <button
                className="ghost-button mini-button"
                onClick={() => setPickerKind(null)}
                type="button"
              >
                <X size={16} />
              </button>
            </div>

            <div className="choice-grid">
              {pickerKind === 'audio' ? (
                <>
                  <button
                    className="primary-button"
                    onClick={() => {
                      void startAudioRecording();
                    }}
                    disabled={requestingAudioPermission}
                    type="button"
                  >
                    {requestingAudioPermission ? (
                      <LoaderCircle className="spin" size={18} />
                    ) : (
                      <Mic size={18} />
                    )}
                    {requestingAudioPermission
                      ? 'در حال درخواست دسترسی...'
                      : formContent.audioRecordButton}
                  </button>
                  <button
                    className="ghost-button"
                    onClick={() => {
                      setPickerKind(null);
                      audioUploadInputRef.current?.click();
                    }}
                    type="button"
                  >
                    <Upload size={18} />
                    بارگذاری فایل
                  </button>
                </>
              ) : null}

              {pickerKind === 'image' ? (
                <>
                  <button
                    className="primary-button"
                    onClick={() => {
                      setPickerKind(null);
                      imageGalleryInputRef.current?.click();
                    }}
                    type="button"
                  >
                    <ImageIcon size={18} />
                    {formContent.imageGalleryButton}
                  </button>
                  <button
                    className="ghost-button"
                    onClick={() => {
                      setPickerKind(null);
                      imageCameraInputRef.current?.click();
                    }}
                    type="button"
                  >
                    <Camera size={18} />
                    {formContent.imageCameraButton}
                  </button>
                </>
              ) : null}

              {pickerKind === 'video' ? (
                <>
                  <button
                    className="primary-button"
                    onClick={() => {
                      setPickerKind(null);
                      videoGalleryInputRef.current?.click();
                    }}
                    type="button"
                  >
                    <Video size={18} />
                    {formContent.videoGalleryButton}
                  </button>
                  <button
                    className="ghost-button"
                    onClick={() => {
                      setPickerKind(null);
                      videoCameraInputRef.current?.click();
                    }}
                    type="button"
                  >
                    <Camera size={18} />
                    {formContent.videoCameraButton}
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {activeGuide ? (
        <div className="guide-modal-backdrop" onClick={() => setActiveGuide(null)}>
          <div className="guide-modal" onClick={(event) => event.stopPropagation()}>
            <div className="feedback-modal-head">
              <div>
                <strong>{activeGuide.title}</strong>
                <p>{activeGuide.description}</p>
              </div>
              <button
                className="ghost-button mini-button"
                onClick={() => setActiveGuide(null)}
                type="button"
              >
                <X size={16} />
              </button>
            </div>

            <div
              className="guide-content"
              dangerouslySetInnerHTML={{ __html: activeGuide.contentHtml }}
            />
          </div>
        </div>
      ) : null}

      {feedback ? (
        <div className="feedback-modal-backdrop" onClick={() => setFeedback(null)}>
          <div className="feedback-modal" onClick={(event) => event.stopPropagation()}>
            <div className="feedback-modal-head">
              <div>
                <strong>{feedback.title}</strong>
                <p>
                  {feedback.tone === 'success'
                    ? 'عملیات با موفقیت انجام شد.'
                    : feedback.tone === 'info'
                      ? 'این پیام برای راهنمایی شما نمایش داده شده است.'
                      : 'لطفاً موارد زیر را بررسی کنید.'}
                </p>
              </div>
              <div className={`feedback-modal-icon feedback-modal-icon-${feedback.tone}`}>
                {feedback.tone === 'success' ? (
                  <CheckCircle2 size={20} />
                ) : feedback.tone === 'info' ? (
                  <BookOpen size={20} />
                ) : (
                  <X size={20} />
                )}
              </div>
            </div>

            <div className="feedback-modal-list">
              {feedback.items.map((item) => (
                <div key={`${feedback.title}-${item}`} className="feedback-modal-item">
                  <span className="feedback-modal-bullet" />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <div className="wrap-row">
              {feedback.action === 'retry-audio-permission' ? (
                <button
                  className="ghost-button"
                  onClick={() => {
                    setFeedback(null);
                    void startAudioRecording();
                  }}
                  type="button"
                >
                  <Mic size={16} />
                  درخواست دوباره دسترسی
                </button>
              ) : null}
              <button className="primary-button" onClick={() => setFeedback(null)} type="button">
                متوجه شدم
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
