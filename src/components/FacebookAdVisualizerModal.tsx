import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Download,
  Film,
  Globe,
  Heart,
  Image as ImageIcon,
  ImagePlus,
  Images,
  Loader2,
  MessageCircle,
  Monitor,
  MoreHorizontal,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Share2,
  Smartphone,
  Smile,
  Sparkles,
  ThumbsUp,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import EmojiPicker, {
  Categories,
  EmojiStyle,
  Theme,
  type EmojiClickData,
} from 'emoji-picker-react';
import type { CampaignVisualizationInput } from '../types/campaign';
import {
  exportFacebookMockupPng,
  type FbAdType,
  type FbAspectRatio,
  type FbCarouselCard,
  type FbDeviceMode,
  type FbFeedFormat,
} from '../lib/facebookMockupExport';

export interface CampaignContextForVisualizer {
  campaignId?: string;
  title: string;
  contentFormats?: string;
  goal: string;
  target: string;
  audience?: string;
  department: string;
  eventDate?: string;
  launchDate?: string;
  campaignEndDate?: string;
  channels?: string[];
  notes?: string;
}

interface FacebookAdVisualizerModalProps {
  open: boolean;
  campaignContext: CampaignContextForVisualizer;
  initialVisualization: CampaignVisualizationInput | null;
  hasPersistedVisualization: boolean;
  onClose: () => void;
  onSave: (data: CampaignVisualizationInput) => Promise<void>;
  onDelete?: () => Promise<void>;
}

const DEFAULT_LIKES_COUNT = 42;
const DEFAULT_COMMENTS_COUNT = 8;
const DEFAULT_SHARES_COUNT = 3;
const LANDMARK_LOGO_URL = '/assets/landmark-logo.png';
const LANDMARK_PAGE_NAME = 'Landmark Creek Hotel & Wellness';
const LANDMARK_WEBSITE_DOMAIN = 'landmarkhotel.bg';

const CTA_OPTIONS = [
  'Резервирай',
  'Научи повече',
  'Изпрати съобщение',
  'Запази час',
  'Разгледай офертата',
  'Обади се',
  'Регистрирай се',
  'Изтегли',
  'Без бутон',
] as const;

const META_EMOJI_CATEGORIES = [
  { category: Categories.SUGGESTED, name: 'Често използвани' },
  { category: Categories.SMILEYS_PEOPLE, name: 'Емотикони и хора' },
  { category: Categories.ANIMALS_NATURE, name: 'Животни и природа' },
  { category: Categories.FOOD_DRINK, name: 'Храна и напитки' },
  { category: Categories.TRAVEL_PLACES, name: 'Пътуване и места' },
  { category: Categories.ACTIVITIES, name: 'Дейности' },
  { category: Categories.OBJECTS, name: 'Предмети' },
  { category: Categories.SYMBOLS, name: 'Символи' },
  { category: Categories.FLAGS, name: 'Знамена' },
];

function createInitialCarouselCards(
  headline = 'Уикенд релакс в Landmark Creek',
  description = 'Landmark Creek Hotel & Wellness'
): FbCarouselCard[] {
  const safeHeadline = headline || 'Уикенд релакс в Landmark Creek';
  const safeDescription = description || 'Landmark Creek Hotel & Wellness';
  return [
    {
      id: 'card-1',
      imageUrl: null,
      planNote: '',
      headline: safeHeadline,
      description: safeDescription,
      ctaLabel: 'Резервирай',
    },
    {
      id: 'card-2',
      imageUrl: null,
      planNote: '',
      headline: safeHeadline,
      description: safeDescription,
      ctaLabel: 'Резервирай',
    },
  ];
}

function buildDefaultFromCampaign(ctx: CampaignContextForVisualizer): CampaignVisualizationInput {
  const primaryText =
    ctx.contentFormats?.trim() ||
    ctx.goal.trim() ||
    'Подарете си заслужена почивка в Landmark Creek Hotel & Wellness — тишина край Гребната база, СПА зона и гурме ресторант в сърцето на Пловдив.';
  const headline = ctx.title.trim() || 'Специално предложение за вашия престой';
  const description =
    ctx.target.trim() ||
    ctx.department.trim() ||
    'Landmark Creek Hotel & Wellness';

  return {
    adType: 'feed',
    feedFormat: 'single',
    device: 'desktop',
    darkMode: false,
    showAllCarousel: true,
    aspectRatio: '1:1',
    pageName: LANDMARK_PAGE_NAME,
    pageAvatarUrl: '',
    sponsoredLabel: 'Спонсорирано',
    primaryText: primaryText.slice(0, 1500),
    websiteDomain: LANDMARK_WEBSITE_DOMAIN,
    singleImageUrl: '',
    singlePlanNote: '',
    videoDuration: '',
    singleHeadline: headline.slice(0, 120),
    singleDescription: description.slice(0, 240),
    singleCta: 'Резервирай',
    carouselCards: createInitialCarouselCards(headline.slice(0, 120), description.slice(0, 180)).map(
      (c) => ({
        id: c.id,
        imageUrl: c.imageUrl || '',
        planNote: c.planNote || '',
        headline: c.headline,
        description: c.description,
        ctaLabel: c.ctaLabel,
      })
    ),
    likesCount: 42,
    commentsCount: 8,
    sharesCount: 3,
  };
}

function encodeCanvasImage(canvas: HTMLCanvasElement, quality: number): string {
  let compressed = canvas.toDataURL('image/webp', quality);
  if (!compressed.startsWith('data:image/webp')) {
    const jpegCanvas = document.createElement('canvas');
    jpegCanvas.width = canvas.width;
    jpegCanvas.height = canvas.height;
    const jctx = jpegCanvas.getContext('2d');
    if (jctx) {
      jctx.fillStyle = '#FFFFFF';
      jctx.fillRect(0, 0, canvas.width, canvas.height);
      jctx.drawImage(canvas, 0, 0);
      compressed = jpegCanvas.toDataURL('image/jpeg', quality);
    } else {
      compressed = canvas.toDataURL('image/jpeg', quality);
    }
  }
  return compressed;
}

function formatVideoDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const totalSec = Math.min(5999, Math.max(1, Math.round(seconds)));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function compressDrawableToDataUrl(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  maxDimension: number,
  initialQuality: number,
  maxChars: number
): string {
  if (!srcW || !srcH) {
    throw new Error('Невалидни размери на изображението.');
  }

  const attempts: { dim: number; quality: number }[] = [
    { dim: maxDimension, quality: initialQuality },
    { dim: Math.round(maxDimension * 0.85), quality: Math.max(0.56, initialQuality - 0.14) },
    { dim: Math.round(maxDimension * 0.7), quality: 0.48 },
    { dim: Math.round(maxDimension * 0.55), quality: 0.4 },
  ];

  let best = '';
  for (const attempt of attempts) {
    const scale = Math.min(1, attempt.dim / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Браузърът не поддържа обработка на изображения.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, targetW, targetH);

    const encoded = encodeCanvasImage(canvas, attempt.quality);
    best = encoded;
    if (encoded.length <= maxChars) {
      break;
    }
  }

  if (best.length > maxChars) {
    throw new Error('Изображението остава твърде голямо дори след компресия.');
  }

  return best;
}

/**
 * Downscales and compresses an uploaded image into a compact WebP data URL,
 * adapting quality/dimensions if needed so the result stays well under maxChars.
 */
function compressImageToDataUrl(
  file: File,
  maxDimension: number,
  initialQuality: number,
  maxChars: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const srcW = img.naturalWidth || img.width;
        const srcH = img.naturalHeight || img.height;
        const best = compressDrawableToDataUrl(img, srcW, srcH, maxDimension, initialQuality, maxChars);
        resolve(best);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Грешка при компресиране на изображението.'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Неуспешно зареждане на изображението.'));
    };

    img.src = objectUrl;
  });
}

/**
 * Extracts a lightweight compressed WebP poster frame + duration + natural aspect ratio
 * from a local video Object URL so Firestore never stores raw video bytes.
 */
function extractVideoPosterAndMeta(
  objectUrl: string
): Promise<{ posterDataUrl: string; duration: string; suggestedRatio: FbAspectRatio }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    let settled = false;
    let fallbackTimer: number | null = null;

    const cleanup = () => {
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.onloadeddata = null;
      video.onerror = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
    };

    const captureFrame = () => {
      if (settled) return;
      settled = true;
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (!vw || !vh) {
          throw new Error('Видео файлът не може да бъде декодиран в браузъра.');
        }
        const posterDataUrl = compressDrawableToDataUrl(video, vw, vh, 880, 0.72, 145_000);
        const duration = formatVideoDuration(video.duration);
        const ratio = vw / vh;
        const suggestedRatio: FbAspectRatio =
          ratio < 0.88 ? '4:5' : ratio > 1.35 ? '1.91:1' : '1:1';
        cleanup();
        resolve({ posterDataUrl, duration, suggestedRatio });
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error('Неуспешно извличане на кадър от видеото.'));
      }
    };

    video.onloadedmetadata = () => {
      const targetTime =
        Number.isFinite(video.duration) && video.duration > 0.35
          ? Math.min(0.25, video.duration / 4)
          : 0;
      if (targetTime > 0) {
        try {
          video.currentTime = targetTime;
        } catch {
          captureFrame();
        }
      }
      // Fallback in case onseeked does not fire for a codec/container
      fallbackTimer = window.setTimeout(() => {
        if (!settled && video.videoWidth > 0 && video.videoHeight > 0) {
          captureFrame();
        } else if (!settled) {
          settled = true;
          cleanup();
          reject(new Error('Видеото не успя да се зареди навреме. Опитайте с MP4 (H.264) файл.'));
        }
      }, 4500);
    };

    video.onseeked = () => {
      if (video.videoWidth > 0 && video.videoHeight > 0) {
        captureFrame();
      }
    };

    video.onloadeddata = () => {
      if (
        !settled &&
        (!Number.isFinite(video.duration) || video.duration <= 0.35) &&
        video.videoWidth > 0
      ) {
        captureFrame();
      }
    };

    video.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Неподдържан видео формат. Моля, използвайте MP4, MOV или WebM.'));
    };

    video.src = objectUrl;
    video.load();
  });
}

interface EmptyMediaPlanningSlotProps {
  darkSurface?: boolean;
  compact?: boolean;
  safePaddingClass?: string;
  uploadIcon: ReactNode;
  uploadLabel: string;
  uploadSublabel?: string;
  formatLabel?: string;
  uploadCompactLabel?: string;
  planNote: string;
  isEditing: boolean;
  onUploadClick: () => void;
  onStartEdit: () => void;
  onFinishEdit: () => void;
  onChangePlan: (next: string) => void;
}

function EmptyMediaPlanningSlot({
  darkSurface = false,
  compact = false,
  safePaddingClass,
  uploadIcon,
  uploadLabel,
  uploadSublabel,
  formatLabel,
  uploadCompactLabel,
  planNote,
  isEditing,
  onUploadClick,
  onStartEdit,
  onFinishEdit,
  onChangePlan,
}: EmptyMediaPlanningSlotProps) {
  const hasNote = planNote.trim().length > 0;
  const containerBg = darkSurface
    ? 'bg-gradient-to-br from-[#132238] via-[#1B2F4D] to-[#263D5E] text-white'
    : 'bg-[#E7ECF3] text-[#132238]';
  const paddingClass = safePaddingClass || (compact ? 'p-3' : 'p-5');

  if (isEditing) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-20 w-full h-full flex flex-col ${containerBg} ${paddingClass} select-text`}
      >
        <div
          className={`flex-1 min-h-0 flex flex-col rounded-xl border p-3 shadow-sm ${
            darkSurface
              ? 'bg-[#0F1B2E]/85 border-white/20 text-white'
              : 'bg-white border-[#D9D2C5] text-[#132238]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide ${
                darkSurface ? 'text-[#DFCFAF]' : 'text-[#8F6D2E]'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Планиране
            </span>
            {hasNote && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangePlan('');
                }}
                className={`text-[11px] font-medium hover:underline cursor-pointer ${
                  darkSurface ? 'text-white/65 hover:text-white' : 'text-[#7A8494] hover:text-[#B4343B]'
                }`}
              >
                Изчисти
              </button>
            )}
          </div>

          <textarea
            autoFocus
            maxLength={500}
            value={planNote}
            onChange={(e) => onChangePlan(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                onFinishEdit();
              }
            }}
            placeholder="Опишете какво планирате да сложите тук на по-късен етап..."
            className={`flex-1 ${compact ? 'min-h-[54px]' : 'min-h-[72px]'} w-full resize-none rounded-lg border px-2.5 py-2 text-xs leading-relaxed focus:outline-none ${
              darkSurface
                ? 'bg-white/10 border-white/20 text-white placeholder:text-white/50 focus:border-[#DFCFAF]'
                : 'bg-[#FAF8F4] border-[#E5DFD3] text-[#132238] placeholder:text-[#8E96A4] focus:border-[#B8924A]'
            }`}
          />

          <div className="flex items-center justify-between gap-2 mt-2.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onFinishEdit();
                onUploadClick();
              }}
              className={`inline-flex items-center gap-1 text-[11px] font-medium hover:underline cursor-pointer ${
                darkSurface ? 'text-[#93C5FD]' : 'text-[#1877F2]'
              }`}
            >
              <Upload className="w-3 h-3" />
              <span>{uploadCompactLabel || 'Качи'}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onFinishEdit();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11.5px] font-medium transition-colors cursor-pointer ${
                darkSurface
                  ? 'bg-[#DFCFAF] text-[#132238] hover:bg-[#EADDC4]'
                  : 'bg-[#132238] text-white hover:bg-[#1E3352]'
              }`}
            >
              <Check className="w-3 h-3" />
              Готово
            </button>
          </div>
        </div>
        {formatLabel && (
          <p
            className={`mt-2 text-center shrink-0 ${
              compact ? 'text-[11px]' : 'text-xs'
            } ${darkSurface ? 'text-white/65' : 'text-[#5A6577]'}`}
          >
            {formatLabel}
          </p>
        )}
      </div>
    );
  }

  if (hasNote) {
    return (
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-20 w-full h-full flex flex-col items-center justify-center ${containerBg} ${paddingClass}`}
      >
        <div
          className={`w-full max-w-[360px] max-h-full flex flex-col rounded-xl border p-3 shadow-xs ${
            darkSurface
              ? 'bg-white/10 border-[#DFCFAF]/35 text-white backdrop-blur-[2px]'
              : 'bg-white/95 border-[#D9D2C5] text-[#132238]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1.5 shrink-0">
            <span
              className={`inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide ${
                darkSurface ? 'text-[#DFCFAF]' : 'text-[#8F6D2E]'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Планиране
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onStartEdit();
                }}
                title="Редактирай плана"
                aria-label="Редактирай плана"
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  darkSurface
                    ? 'text-white/75 hover:text-white hover:bg-white/15'
                    : 'text-[#5A6577] hover:text-[#132238] hover:bg-[#FAF8F4]'
                }`}
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChangePlan('');
                }}
                title="Изтрий бележката"
                aria-label="Изтрий бележката"
                className={`p-1 rounded-md transition-colors cursor-pointer ${
                  darkSurface
                    ? 'text-white/65 hover:text-white hover:bg-[#B4343B]/70'
                    : 'text-[#7A8494] hover:text-[#B4343B] hover:bg-[#FDF0F0]'
                }`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onStartEdit();
            }}
            className="text-left overflow-y-auto max-h-[150px] cursor-pointer group/note"
          >
            <p
              className={`text-xs leading-relaxed whitespace-pre-wrap break-words ${
                darkSurface ? 'text-white/95' : 'text-[#132238]'
              }`}
            >
              {planNote}
            </p>
          </button>

          <div
            className={`mt-2.5 pt-2 border-t flex items-center justify-between gap-2 shrink-0 ${
              darkSurface ? 'border-white/15' : 'border-[#EFEAE0]'
            }`}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUploadClick();
              }}
              className={`inline-flex items-center gap-1.5 text-[11.5px] font-medium hover:underline cursor-pointer ${
                darkSurface ? 'text-[#93C5FD]' : 'text-[#1877F2]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadCompactLabel || uploadLabel}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onStartEdit();
              }}
              className={`text-[11px] font-medium hover:underline cursor-pointer ${
                darkSurface ? 'text-white/70 hover:text-white' : 'text-[#5A6577] hover:text-[#132238]'
              }`}
            >
              Редакция
            </button>
          </div>
        </div>
        {formatLabel && (
          <p
            className={`mt-2.5 text-center shrink-0 ${
              compact ? 'text-[11px]' : 'text-xs'
            } ${darkSurface ? 'text-white/70' : 'text-[#5A6577]'}`}
          >
            {formatLabel}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative z-20 w-full h-full flex flex-col items-center justify-center text-center ${containerBg} ${paddingClass}`}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onUploadClick();
        }}
        className={`flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer px-3 py-2 rounded-xl ${
          darkSurface
            ? 'text-white/85 hover:text-white hover:bg-white/10'
            : 'text-[#5A6577] hover:text-[#1877F2] hover:bg-white/60'
        }`}
      >
        {uploadIcon}
        <span className={compact ? 'text-xs font-medium' : 'text-sm font-medium'}>
          {uploadLabel}
        </span>
        {uploadSublabel && (
          <span
            className={`text-xs max-w-[280px] ${
              darkSurface ? 'text-white/60' : 'opacity-75'
            }`}
          >
            {uploadSublabel}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onStartEdit();
        }}
        className={`mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
          darkSurface
            ? 'bg-white/10 hover:bg-white/18 border-white/25 text-[#DFCFAF] hover:text-white'
            : 'bg-white/85 hover:bg-white border-[#D5CEC2] text-[#5A6577] hover:text-[#132238] hover:border-[#B8924A]'
        }`}
      >
        <ClipboardList className="w-3.5 h-3.5" />
        <span>+ Планирай</span>
      </button>
    </div>
  );
}

export function FacebookAdVisualizerModal({
  open,
  campaignContext,
  initialVisualization,
  hasPersistedVisualization,
  onClose,
  onSave,
  onDelete,
}: FacebookAdVisualizerModalProps) {
  const [optionsOpen, setOptionsOpen] = useState(true);
  const [adType, setAdType] = useState<FbAdType>('feed');
  const [feedFormat, setFeedFormat] = useState<FbFeedFormat>('single');
  const [device, setDevice] = useState<FbDeviceMode>('desktop');
  const [showAllCarousel, setShowAllCarousel] = useState(true);
  const [aspectRatio, setAspectRatio] = useState<FbAspectRatio>('1:1');

  const [sponsoredLabel, setSponsoredLabel] = useState('Спонсорирано');
  const [primaryText, setPrimaryText] = useState('');

  const [singleImageUrl, setSingleImageUrl] = useState<string | null>(null);
  const [singlePlanNote, setSinglePlanNote] = useState<string>('');
  const [editingPlanKey, setEditingPlanKey] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<string>('');
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [videoProcessing, setVideoProcessing] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const [singleHeadline, setSingleHeadline] = useState('');
  const [singleDescription, setSingleDescription] = useState('');
  const [singleCta, setSingleCta] = useState<string>('Резервирай');

  const [carouselCards, setCarouselCards] = useState<FbCarouselCard[]>(() =>
    createInitialCarouselCards()
  );
  const [activeCardId, setActiveCardId] = useState<string>('card-1');
  const [carouselOffset, setCarouselOffset] = useState(0);

  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const [generatingPrimaryText, setGeneratingPrimaryText] = useState(false);
  const [primaryTextError, setPrimaryTextError] = useState<string | null>(null);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);

  const primaryTextAbortRef = useRef<AbortController | null>(null);
  const primaryTextRef = useRef<HTMLTextAreaElement | null>(null);
  const emojiPickerRef = useRef<HTMLDivElement | null>(null);
  const singleImageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const localVideoUrlRef = useRef<string | null>(null);
  const addCarouselInputRef = useRef<HTMLInputElement | null>(null);
  const replaceCardInputRef = useRef<HTMLInputElement | null>(null);
  const replacingCardIdRef = useRef<string | null>(null);

  const revokeLocalVideoUrl = () => {
    if (localVideoUrlRef.current) {
      URL.revokeObjectURL(localVideoUrlRef.current);
      localVideoUrlRef.current = null;
    }
    setLocalVideoUrl(null);
    setVideoPlaying(false);
  };

  useEffect(() => {
    return () => {
      if (localVideoUrlRef.current) {
        URL.revokeObjectURL(localVideoUrlRef.current);
        localVideoUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    revokeLocalVideoUrl();
    const source = initialVisualization || buildDefaultFromCampaign(campaignContext);
    setAdType(source.adType);
    setFeedFormat(source.feedFormat);
    setDevice(source.device);
    setShowAllCarousel(source.showAllCarousel);
    setAspectRatio(source.aspectRatio);
    setSponsoredLabel(source.sponsoredLabel || 'Спонсорирано');
    setPrimaryText(source.primaryText || '');
    setSingleImageUrl(source.singleImageUrl || null);
    setSinglePlanNote(source.singlePlanNote || '');
    setEditingPlanKey(null);
    setVideoDuration(source.videoDuration || '');
    setVideoMuted(true);
    setVideoProcessing(false);
    setSingleHeadline(source.singleHeadline || '');
    const targetText = campaignContext.target.trim();
    const goalText = campaignContext.goal.trim();
    const matchesOldAutoGoal = Boolean(
      targetText && goalText && source.singleDescription.trim() === goalText
    );
    const resolvedDescription =
      source.singleDescription && !matchesOldAutoGoal
        ? source.singleDescription
        : targetText || source.singleDescription || '';
    setSingleDescription(resolvedDescription);
    const unifiedCta = source.singleCta || source.carouselCards?.[0]?.ctaLabel || 'Резервирай';
    setSingleCta(unifiedCta);

    const firstLoadedHeadline =
      source.carouselCards?.[0]?.headline || source.singleHeadline || '';
    const firstLoadedRawDesc = source.carouselCards?.[0]?.description || '';
    const firstLoadedDescription =
      targetText && goalText && firstLoadedRawDesc.trim() === goalText
        ? targetText
        : firstLoadedRawDesc || resolvedDescription;

    const loadedCards: FbCarouselCard[] =
      source.carouselCards && source.carouselCards.length > 0
        ? source.carouselCards.map((c, idx) => {
            const isLegacyCard2Placeholder =
              idx > 0 &&
              c.headline.trim() === 'Ресторант и градина на брега' &&
              c.description.trim() ===
                'Авторско сезонно меню и специални винени вечери в Пловдив.';
            const resolvedCardDesc = isLegacyCard2Placeholder
              ? firstLoadedDescription
              : targetText && goalText && c.description.trim() === goalText
                ? targetText
                : c.description;
            return {
              id: c.id,
              imageUrl: c.imageUrl || null,
              planNote: c.planNote || '',
              headline: isLegacyCard2Placeholder ? firstLoadedHeadline : c.headline,
              description: resolvedCardDesc,
              ctaLabel: unifiedCta,
            };
          })
        : createInitialCarouselCards(source.singleHeadline, resolvedDescription);

    setCarouselCards(loadedCards);
    setActiveCardId(loadedCards[0]?.id || 'card-1');
    setCarouselOffset(0);
    setConfirmDelete(false);
    setNotice(null);
    setPrimaryTextError(null);
    setEmojiPickerOpen(false);
  }, [open, initialVisualization, campaignContext]);

  useEffect(() => {
    if (!emojiPickerOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(e.target as Node)) {
        setEmojiPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [emojiPickerOpen]);

  useEffect(() => {
    if (!open) {
      primaryTextAbortRef.current?.abort();
      setGeneratingPrimaryText(false);
      setEmojiPickerOpen(false);
      setEditingPlanKey(null);
      revokeLocalVideoUrl();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (emojiPickerOpen) {
          e.stopPropagation();
          setEmojiPickerOpen(false);
          return;
        }
        if (editingPlanKey) {
          e.stopPropagation();
          setEditingPlanKey(null);
          return;
        }
        if (!saving && !deleting) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      primaryTextAbortRef.current?.abort();
    };
  }, [open, saving, deleting, emojiPickerOpen, editingPlanKey, onClose]);

  if (!open) return null;

  const activeCarouselCard =
    carouselCards.find((c) => c.id === activeCardId) || carouselCards[0] || null;

  const handleReset = () => {
    revokeLocalVideoUrl();
    const fresh = buildDefaultFromCampaign(campaignContext);
    setAdType(fresh.adType);
    setFeedFormat(fresh.feedFormat);
    setDevice(fresh.device);
    setShowAllCarousel(fresh.showAllCarousel);
    setAspectRatio(fresh.aspectRatio);
    setSponsoredLabel(fresh.sponsoredLabel);
    setPrimaryText(fresh.primaryText);
    setSingleImageUrl(null);
    setSinglePlanNote('');
    setEditingPlanKey(null);
    setVideoDuration('');
    setSingleHeadline(fresh.singleHeadline);
    setSingleDescription(fresh.singleDescription);
    setSingleCta(fresh.singleCta);
    const freshCards = createInitialCarouselCards(fresh.singleHeadline, fresh.singleDescription);
    setCarouselCards(freshCards);
    setActiveCardId(freshCards[0].id);
    setCarouselOffset(0);
    setNotice(null);
    setPrimaryTextError(null);
  };

  const handleGeneratePrimaryText = async () => {
    const activeHeadline =
      adType === 'feed' && feedFormat === 'carousel'
        ? activeCarouselCard?.headline || ''
        : singleHeadline;
    const activeDescription =
      adType === 'feed' && feedFormat === 'carousel'
        ? activeCarouselCard?.description || ''
        : singleDescription;

    const hasContext = Boolean(
      campaignContext.title.trim() ||
        campaignContext.goal.trim() ||
        campaignContext.target.trim() ||
        campaignContext.audience?.trim() ||
        campaignContext.notes?.trim() ||
        campaignContext.eventDate ||
        campaignContext.launchDate ||
        activeHeadline.trim()
    );

    if (!hasContext) {
      setPrimaryTextError(
        'Попълнете поне заглавие, цел, обект или бележки в кампанията, за да генерираме основен текст.'
      );
      return;
    }

    primaryTextAbortRef.current?.abort();
    const controller = new AbortController();
    primaryTextAbortRef.current = controller;

    setPrimaryTextError(null);
    setGeneratingPrimaryText(true);

    try {
      const res = await fetch('/api/campaigns/generate-ad-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          title: campaignContext.title,
          goal: campaignContext.goal,
          target: campaignContext.target,
          audience: campaignContext.audience,
          department: campaignContext.department,
          eventDate: campaignContext.eventDate,
          launchDate: campaignContext.launchDate,
          campaignEndDate: campaignContext.campaignEndDate,
          channels: campaignContext.channels,
          notes: campaignContext.notes,
          adType,
          feedFormat,
          headline: activeHeadline,
          description: activeDescription,
          ctaLabel: singleCta,
          currentPrimaryText: primaryText,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as { adCopy?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Грешка при генерирането на основния текст.');
      }
      if (!data.adCopy) {
        throw new Error('Не беше генериран текст. Моля, опитайте отново.');
      }
      setPrimaryText(data.adCopy);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setPrimaryTextError(
        err instanceof Error ? err.message : 'Грешка при генерирането на основния текст.'
      );
    } finally {
      if (primaryTextAbortRef.current === controller) {
        setGeneratingPrimaryText(false);
      }
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    const textarea = primaryTextRef.current;
    const start = textarea ? (textarea.selectionStart ?? primaryText.length) : primaryText.length;
    const end = textarea ? (textarea.selectionEnd ?? primaryText.length) : primaryText.length;
    const nextText = (primaryText.slice(0, start) + emoji + primaryText.slice(end)).slice(0, 1500);
    setPrimaryText(nextText);
    if (primaryTextError) setPrimaryTextError(null);

    const nextCaret = Math.min(start + emoji.length, nextText.length);
    requestAnimationFrame(() => {
      if (primaryTextRef.current) {
        primaryTextRef.current.focus();
        primaryTextRef.current.setSelectionRange(nextCaret, nextCaret);
      }
    });
  };

  const handleSingleImageFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNotice({ type: 'error', text: 'Моля, изберете файл с изображение (PNG, JPG или WebP).' });
      return;
    }
    setNotice(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 880, 0.72, 145_000);
      setSingleImageUrl(dataUrl);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Неуспешна обработка на изображението.',
      });
    }
  };

  const handleVideoFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const isVideoFile =
      file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v|ogv)$/i.test(file.name);
    if (!isVideoFile) {
      setNotice({
        type: 'error',
        text: 'Моля, изберете видео файл (MP4, MOV или WebM).',
      });
      return;
    }
    setNotice(null);
    setVideoProcessing(true);
    const nextUrl = URL.createObjectURL(file);
    try {
      const { posterDataUrl, duration, suggestedRatio } = await extractVideoPosterAndMeta(nextUrl);
      if (localVideoUrlRef.current) {
        URL.revokeObjectURL(localVideoUrlRef.current);
      }
      localVideoUrlRef.current = nextUrl;
      setLocalVideoUrl(nextUrl);
      setSingleImageUrl(posterDataUrl);
      setVideoDuration(duration);
      setAspectRatio(suggestedRatio);
      setVideoPlaying(false);
      setVideoMuted(true);
    } catch (err) {
      URL.revokeObjectURL(nextUrl);
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Неуспешна обработка на видео файла.',
      });
    } finally {
      setVideoProcessing(false);
    }
  };

  const handleToggleVideoPlay = () => {
    const video = videoElRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {
        setNotice({
          type: 'error',
          text: 'Браузърът не успя да стартира видеото.',
        });
      });
    } else {
      video.pause();
    }
  };

  const handleCaptureCurrentVideoFrame = () => {
    const video = videoElRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    try {
      const frameUrl = compressDrawableToDataUrl(
        video,
        video.videoWidth,
        video.videoHeight,
        880,
        0.72,
        145_000
      );
      setSingleImageUrl(frameUrl);
      setNotice({
        type: 'info',
        text: 'Текущият кадър беше избран за корица при запазване.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Неуспешно запазване на кадъра.',
      });
    }
  };

  const handleRemoveVideo = () => {
    revokeLocalVideoUrl();
    setSingleImageUrl(null);
    setVideoDuration('');
    setNotice(null);
  };

  const handleReplaceCardFile = async (files: FileList | null) => {
    const file = files?.[0];
    const targetId = replacingCardIdRef.current;
    if (!file || !targetId) return;
    if (!file.type.startsWith('image/')) {
      setNotice({ type: 'error', text: 'Моля, изберете файл с изображение (PNG, JPG или WebP).' });
      return;
    }
    setNotice(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.68, 76_000);
      setCarouselCards((prev) =>
        prev.map((c) => (c.id === targetId ? { ...c, imageUrl: dataUrl } : c))
      );
      setActiveCardId(targetId);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Неуспешна обработка на изображението.',
      });
    }
  };

  const handleAddCarouselFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setNotice({ type: 'error', text: 'Моля, изберете поне едно изображение (PNG, JPG или WebP).' });
      return;
    }
    setNotice(null);
    const remainingSlots = Math.max(0, 10 - carouselCards.length);
    const chosen = imageFiles.slice(0, remainingSlots);
    try {
      const urls = await Promise.all(
        chosen.map((f) => compressImageToDataUrl(f, 720, 0.68, 76_000))
      );
      const firstCard = carouselCards[0];
      const inheritedHeadline = firstCard?.headline || singleHeadline || 'Заглавие на картата';
      const inheritedDescription = firstCard?.description ?? singleDescription ?? '';
      const created: FbCarouselCard[] = urls.map((url, i) => ({
        id: `card-${Date.now().toString(36)}-${i}`,
        imageUrl: url,
        planNote: '',
        headline: inheritedHeadline,
        description: inheritedDescription,
        ctaLabel: singleCta || 'Резервирай',
      }));
      if (created.length > 0) {
        setCarouselCards((prev) => [...prev, ...created]);
        setActiveCardId(created[created.length - 1].id);
      }
    } catch (err) {
      setNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Неуспешна обработка на част от изображенията. Опитайте отново.',
      });
    }
  };

  const handleAddEmptyCarouselCard = () => {
    if (carouselCards.length >= 10) return;
    const firstCard = carouselCards[0];
    const nextId = `card-${Date.now().toString(36)}`;
    const nextCard: FbCarouselCard = {
      id: nextId,
      imageUrl: null,
      planNote: '',
      headline: firstCard?.headline || singleHeadline || 'Заглавие на картата',
      description: firstCard?.description ?? singleDescription ?? '',
      ctaLabel: singleCta || 'Резервирай',
    };
    setCarouselCards((prev) => [...prev, nextCard]);
    setActiveCardId(nextId);
  };

  const handleRemoveCarouselCard = (cardId: string) => {
    if (carouselCards.length <= 1) {
      setCarouselCards((prev) =>
        prev.map((c) => (c.id === cardId ? { ...c, imageUrl: null } : c))
      );
      return;
    }
    setCarouselCards((prev) => {
      const next = prev.filter((c) => c.id !== cardId);
      if (activeCardId === cardId && next[0]) {
        setActiveCardId(next[0].id);
      }
      setCarouselOffset((off) => Math.min(off, Math.max(0, next.length - 1)));
      return next;
    });
  };

  const updateCarouselCard = (cardId: string, patch: Partial<FbCarouselCard>) => {
    setCarouselCards((prev) => prev.map((c) => (c.id === cardId ? { ...c, ...patch } : c)));
  };

  const buildCurrentPayload = (): CampaignVisualizationInput => ({
    adType,
    feedFormat,
    device,
    darkMode: false,
    showAllCarousel,
    aspectRatio,
    pageName: LANDMARK_PAGE_NAME,
    pageAvatarUrl: '',
    sponsoredLabel,
    primaryText,
    websiteDomain: LANDMARK_WEBSITE_DOMAIN,
    singleImageUrl: singleImageUrl || '',
    singlePlanNote: singlePlanNote.trim(),
    videoDuration: feedFormat === 'video' ? videoDuration : '',
    singleHeadline,
    singleDescription,
    singleCta,
    carouselCards: carouselCards.map((c) => ({
      id: c.id,
      imageUrl: c.imageUrl || '',
      planNote: (c.planNote || '').trim(),
      headline: c.headline,
      description: c.description,
      ctaLabel: singleCta,
    })),
    likesCount: DEFAULT_LIKES_COUNT,
    commentsCount: DEFAULT_COMMENTS_COUNT,
    sharesCount: DEFAULT_SHARES_COUNT,
  });

  const handleSaveClick = async () => {
    setNotice(null);
    setSaving(true);
    try {
      await onSave(buildCurrentPayload());
      onClose();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Грешка при запазване на визуализацията.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!onDelete) return;
    setNotice(null);
    setDeleting(true);
    try {
      await onDelete();
      onClose();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Грешка при премахване на визуализацията.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleDownloadPng = async () => {
    setExporting(true);
    try {
      await exportFacebookMockupPng({
        adType,
        feedFormat,
        device,
        darkMode: false,
        showAllCarousel,
        aspectRatio,
        pageName: LANDMARK_PAGE_NAME,
        pageAvatarUrl: LANDMARK_LOGO_URL,
        sponsoredLabel,
        primaryText,
        websiteDomain: LANDMARK_WEBSITE_DOMAIN,
        singleImageUrl,
        singlePlanNote: singlePlanNote.trim(),
        videoDuration: feedFormat === 'video' ? videoDuration : '',
        singleHeadline,
        singleDescription,
        singleCta,
        carouselCards: carouselCards.map((c) => ({ ...c, ctaLabel: singleCta })),
        likesCount: DEFAULT_LIKES_COUNT,
        commentsCount: DEFAULT_COMMENTS_COUNT,
        sharesCount: DEFAULT_SHARES_COUNT,
      });
    } finally {
      setExporting(false);
    }
  };

  const fbCardSurface = 'bg-white border-[#DADDE1] text-[#050505]';
  const fbSubtleSurface = 'bg-[#F0F2F5]';
  const fbMutedText = 'text-[#65676B]';
  const fbBorder = 'border-[#DADDE1]';
  const fbCtaButton = 'bg-[#E4E6EB] hover:bg-[#D8DADF] text-[#050505]';

  const feedWidthClass = device === 'mobile' ? 'w-[360px]' : 'w-[500px]';
  const aspectClass =
    aspectRatio === '4:5'
      ? 'aspect-[4/5]'
      : aspectRatio === '1.91:1'
        ? 'aspect-[1.91/1]'
        : 'aspect-square';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 lg:p-6">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#0D1829]/60 backdrop-blur-[2px]"
        onClick={() => {
          if (!saving && !deleting) onClose();
        }}
        aria-hidden="true"
      />

      {/* Hidden File Inputs */}
      <input
        ref={singleImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleSingleImageFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          void handleVideoFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={replaceCardInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleReplaceCardFile(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={addCarouselInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleAddCarouselFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Modal Container */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fb-visualizer-title"
        className="relative z-10 w-full max-w-[1440px] h-[94vh] bg-[#FAF8F4] border border-[#E5DFD3] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Modal Header */}
        <div className="px-5 sm:px-6 py-3.5 bg-white border-b border-[#E5DFD3] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[#1877F2] text-white font-bold text-base flex items-center justify-center shrink-0">
              f
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[#8F6D2E] uppercase tracking-wide">
                Facebook Визуализатор
              </p>
              <h2
                id="fb-visualizer-title"
                className="text-sm sm:text-base font-semibold text-[#132238] truncate"
              >
                {campaignContext.title.trim() || 'Нова рекламна кампания'}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {hasPersistedVisualization && onDelete && (
              <>
                {!confirmDelete ? (
                  <button
                    type="button"
                    disabled={saving || deleting}
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B4343B] hover:bg-[#FDF0F0] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Премахни</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-1.5 bg-[#FDF0F0] border border-[#EBBEC0] rounded-lg px-2 py-1">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => void handleDeleteClick()}
                      className="px-2 py-1 text-xs font-medium bg-[#B4343B] text-white rounded-md hover:bg-[#99282E] cursor-pointer"
                    >
                      {deleting ? 'Изтриване...' : 'Потвърди'}
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => setConfirmDelete(false)}
                      className="px-1.5 py-1 text-xs font-medium text-[#5A6577] hover:text-[#132238] cursor-pointer"
                    >
                      Не
                    </button>
                  </div>
                )}
              </>
            )}

            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleDownloadPng()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#132238] bg-white hover:bg-[#FAF8F4] border border-[#E5DFD3] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {exporting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{exporting ? 'Експорт...' : 'Изтегли PNG'}</span>
            </button>

            <button
              type="button"
              disabled={saving || deleting}
              onClick={() => void handleSaveClick()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>
                {saving
                  ? 'Записване...'
                  : campaignContext.campaignId
                    ? 'Запази визуализацията'
                    : 'Приложи към кампанията'}
              </span>
            </button>

            <button
              type="button"
              disabled={saving || deleting}
              onClick={onClose}
              aria-label="Затвори визуализатора"
              className="p-2 text-[#5A6577] hover:text-[#132238] hover:bg-[#FAF8F4] rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-col lg:flex-row items-start gap-5">
            {/* Left Options & Ad Content Panel */}
            {optionsOpen && (
              <aside className="w-full lg:w-[320px] xl:w-[340px] shrink-0 bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFEAE0]">
                  <div>
                    <h3 className="text-xs font-semibold text-[#132238]">Настройки на макета</h3>
                    <p className="text-[11px] text-[#7A8494]">
                      Изображенията се компресират автоматично
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleReset}
                    title="Нулирай макета"
                    aria-label="Нулирай макета"
                    className="p-1.5 text-[#5A6577] hover:text-[#1877F2] hover:bg-[#EFF6FF] rounded-lg transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                {/* Type: News Feed / Story */}
                <div>
                  <p className="text-xs font-semibold text-[#132238] mb-2">Тип позиция</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAdType('feed')}
                      className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                        adType === 'feed'
                          ? 'bg-[#EFF6FF] border-[#1877F2] text-[#1877F2]'
                          : 'bg-[#FAF8F4] border-[#E5DFD3] text-[#5A6577] hover:text-[#132238] hover:bg-[#F3EFE7]'
                      }`}
                    >
                      <Newspaper className="w-4 h-4" />
                      <span>Новини (Feed)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdType('story')}
                      className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                        adType === 'story'
                          ? 'bg-[#EFF6FF] border-[#1877F2] text-[#1877F2]'
                          : 'bg-[#FAF8F4] border-[#E5DFD3] text-[#5A6577] hover:text-[#132238] hover:bg-[#F3EFE7]'
                      }`}
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>История (Story)</span>
                    </button>
                  </div>
                </div>

                {/* Format: Single Image / Carousel / Video (News Feed only) */}
                {adType === 'feed' && (
                  <div>
                    <p className="text-xs font-semibold text-[#132238] mb-2">Формат</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFeedFormat('single')}
                        className={`flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 rounded-xl border text-[11.5px] font-medium transition-colors cursor-pointer ${
                          feedFormat === 'single'
                            ? 'bg-[#EFF6FF] border-[#1877F2] text-[#1877F2]'
                            : 'bg-[#FAF8F4] border-[#E5DFD3] text-[#5A6577] hover:text-[#132238] hover:bg-[#F3EFE7]'
                        }`}
                      >
                        <ImageIcon className="w-4 h-4" />
                        <span className="leading-tight text-center">Една снимка</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeedFormat('carousel')}
                        className={`flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 rounded-xl border text-[11.5px] font-medium transition-colors cursor-pointer ${
                          feedFormat === 'carousel'
                            ? 'bg-[#EFF6FF] border-[#1877F2] text-[#1877F2]'
                            : 'bg-[#FAF8F4] border-[#E5DFD3] text-[#5A6577] hover:text-[#132238] hover:bg-[#F3EFE7]'
                        }`}
                      >
                        <Images className="w-4 h-4" />
                        <span className="leading-tight text-center">Карусел</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeedFormat('video')}
                        className={`flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 rounded-xl border text-[11.5px] font-medium transition-colors cursor-pointer ${
                          feedFormat === 'video'
                            ? 'bg-[#EFF6FF] border-[#1877F2] text-[#1877F2]'
                            : 'bg-[#FAF8F4] border-[#E5DFD3] text-[#5A6577] hover:text-[#132238] hover:bg-[#F3EFE7]'
                        }`}
                      >
                        <Film className="w-4 h-4" />
                        <span className="leading-tight text-center">Видео</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Aspect ratio (Single Image & Video Feed) */}
                {adType === 'feed' && (feedFormat === 'single' || feedFormat === 'video') && (
                  <div>
                    <p className="text-xs font-semibold text-[#132238] mb-1.5">
                      Пропорция на визията
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['1:1', '4:5', '1.91:1'] as const).map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() => setAspectRatio(ratio)}
                          className={`py-1.5 text-xs font-mono tabular-nums rounded-lg border transition-colors cursor-pointer ${
                            aspectRatio === ratio
                              ? 'bg-[#132238] text-white border-[#132238]'
                              : 'bg-[#FAF8F4] text-[#5A6577] border-[#E5DFD3] hover:text-[#132238]'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Video controls & lightweight storage note */}
                {adType === 'feed' && feedFormat === 'video' && (
                  <div className="bg-[#FAF8F4] border border-[#E5DFD3] rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-[#132238]">
                        Видео файл{videoDuration ? ` · ${videoDuration}` : ''}
                      </span>
                      <button
                        type="button"
                        disabled={videoProcessing}
                        onClick={() => videoInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#1877F2] hover:underline disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        {localVideoUrl || singleImageUrl ? 'Смени видео' : 'Качи видео'}
                      </button>
                    </div>
                    {localVideoUrl && (
                      <button
                        type="button"
                        onClick={handleCaptureCurrentVideoFrame}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11.5px] font-medium text-[#132238] bg-white hover:bg-[#F3EFE7] border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5 text-[#8F6D2E]" />
                        Запази текущия кадър за корица
                      </button>
                    )}
                    <p className="text-[11px] text-[#5A6577] leading-snug">
                      Видеото се гледа на живо тук. При запис в базата се съхранява само лек
                      кадър-корица, а оригиналният файл остава в OneDrive.
                    </p>
                  </div>
                )}

                {/* Carousel Toggle */}
                {adType === 'feed' && feedFormat === 'carousel' && (
                  <div className="pt-1">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <span className="text-xs font-medium text-[#132238]">
                        Покажи всички карти от карусела
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showAllCarousel}
                        onClick={() => setShowAllCarousel((v) => !v)}
                        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors cursor-pointer ${
                          showAllCarousel ? 'bg-[#1877F2]' : 'bg-[#D7CFC0]'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                            showAllCarousel ? 'translate-x-4.5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    </label>
                  </div>
                )}

                {/* Ad Copy & CTA */}
                <div className="pt-4 border-t border-[#EFEAE0] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#132238]">Текст на рекламата</span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor="fb-primary-text-input"
                        className="block text-[11.5px] text-[#5A6577]"
                      >
                        Основен текст (Primary Text)
                      </label>
                      <div ref={emojiPickerRef} className="relative flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEmojiPickerOpen((v) => !v)}
                          title="Добави емотикона"
                          aria-label="Добави емотикона"
                          aria-expanded={emojiPickerOpen}
                          className={`inline-flex items-center justify-center w-6 h-6 rounded-md border transition-colors cursor-pointer shrink-0 ${
                            emojiPickerOpen
                              ? 'bg-[#FAF5EB] border-[#B8924A] text-[#132238]'
                              : 'bg-[#FAF8F4] hover:bg-[#F3EFE7] border-[#E5DFD3] text-[#5A6577] hover:text-[#132238]'
                          }`}
                        >
                          <Smile className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEmojiPickerOpen(false);
                            void handleGeneratePrimaryText();
                          }}
                          disabled={generatingPrimaryText}
                          title="Генерирай основен текст автоматично от данните на кампанията"
                          aria-label="Генерирай основен текст автоматично"
                          className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#FAF5EB] hover:bg-[#F3E8D2] border border-[#E5D5B5] text-[#8F6D2E] hover:text-[#132238] disabled:opacity-60 transition-colors cursor-pointer shrink-0"
                        >
                          {generatingPrimaryText ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {emojiPickerOpen && (
                          <div className="absolute right-0 top-full mt-1.5 z-30 rounded-xl shadow-xl overflow-hidden border border-[#E5DFD3] bg-white">
                            <EmojiPicker
                              onEmojiClick={(emojiData: EmojiClickData) =>
                                handleInsertEmoji(emojiData.emoji)
                              }
                              emojiStyle={EmojiStyle.NATIVE}
                              theme={Theme.LIGHT}
                              categories={META_EMOJI_CATEGORIES}
                              width={292}
                              height={380}
                              lazyLoadEmojis
                              previewConfig={{ showPreview: false }}
                              labels={{
                                searchPlaceholder: 'Търси емотикона...',
                                searchResultsNone: 'Няма намерени емотикони',
                              }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                    <textarea
                      ref={primaryTextRef}
                      id="fb-primary-text-input"
                      rows={4}
                      maxLength={1500}
                      value={primaryText}
                      onChange={(e) => {
                        setPrimaryText(e.target.value);
                        if (primaryTextError) setPrimaryTextError(null);
                      }}
                      placeholder="Напишете текста над рекламата..."
                      className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                    />
                    {primaryTextError && (
                      <p className="mt-1 text-[11px] text-[#B4343B] leading-snug">
                        {primaryTextError}
                      </p>
                    )}
                  </div>

                  {adType === 'feed' && (feedFormat === 'single' || feedFormat === 'video') && (
                    <>
                      <div>
                        <label className="block text-[11.5px] text-[#5A6577] mb-1">
                          Заглавие (Headline)
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={singleHeadline}
                          onChange={(e) => setSingleHeadline(e.target.value)}
                          className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11.5px] text-[#5A6577] mb-1">
                          Описание под заглавието
                        </label>
                        <input
                          type="text"
                          maxLength={240}
                          value={singleDescription}
                          onChange={(e) => setSingleDescription(e.target.value)}
                          className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                        />
                      </div>
                    </>
                  )}

                  {/* Shared Call-To-Action button (applies to Single, Story, and all Carousel cards) */}
                  <div>
                    <label className="block text-[11.5px] text-[#5A6577] mb-1">
                      Бутон за действие (CTA)
                    </label>
                    <select
                      value={singleCta}
                      onChange={(e) => setSingleCta(e.target.value)}
                      className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A] cursor-pointer"
                    >
                      {CTA_OPTIONS.map((cta) => (
                        <option key={cta} value={cta}>
                          {cta}
                        </option>
                      ))}
                    </select>
                  </div>

                  {adType === 'feed' && feedFormat === 'carousel' && activeCarouselCard && (
                    <div className="pt-3 border-t border-[#EFEAE0] space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#132238]">
                          Карта{' '}
                          {carouselCards.findIndex((c) => c.id === activeCarouselCard.id) + 1} от{' '}
                          {carouselCards.length}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            replacingCardIdRef.current = activeCarouselCard.id;
                            replaceCardInputRef.current?.click();
                          }}
                          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#1877F2] hover:underline cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          {activeCarouselCard.imageUrl ? 'Смени снимка' : 'Качи снимка'}
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11.5px] text-[#5A6577] mb-1">
                          Заглавие на картата
                        </label>
                        <input
                          type="text"
                          maxLength={120}
                          value={activeCarouselCard.headline}
                          onChange={(e) =>
                            updateCarouselCard(activeCarouselCard.id, { headline: e.target.value })
                          }
                          className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                        />
                      </div>

                      <div>
                        <label className="block text-[11.5px] text-[#5A6577] mb-1">
                          Описание на картата
                        </label>
                        <input
                          type="text"
                          maxLength={180}
                          value={activeCarouselCard.description}
                          onChange={(e) =>
                            updateCarouselCard(activeCarouselCard.id, {
                              description: e.target.value,
                            })
                          }
                          className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </aside>
            )}

            {/* Right Preview Workspace */}
            <div className="flex-1 min-w-0 space-y-4">
              {/* Top Preview Controls Bar */}
              <div className="bg-white border border-[#E5DFD3] rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setOptionsOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#132238] bg-[#FAF8F4] hover:bg-[#F3EFE7] border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {optionsOpen ? (
                      <>
                        <PanelLeftClose className="w-3.5 h-3.5" />
                        Скрий опции
                      </>
                    ) : (
                      <>
                        <PanelLeftOpen className="w-3.5 h-3.5" />
                        Опции
                      </>
                    )}
                  </button>

                  {adType === 'feed' && (
                    <div className="inline-flex items-center bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg p-0.5">
                      <button
                        type="button"
                        onClick={() => setDevice('desktop')}
                        title="Десктоп изглед"
                        aria-label="Десктоп изглед"
                        className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                          device === 'desktop'
                            ? 'bg-white text-[#1877F2] shadow-xs'
                            : 'text-[#5A6577] hover:text-[#132238]'
                        }`}
                      >
                        <Monitor className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDevice('mobile')}
                        title="Мобилен изглед"
                        aria-label="Мобилен изглед"
                        className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                          device === 'mobile'
                            ? 'bg-white text-[#1877F2] shadow-xs'
                            : 'text-[#5A6577] hover:text-[#132238]'
                        }`}
                      >
                        <Smartphone className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <span className="hidden sm:inline text-xs text-[#7A8494]">
                    {adType === 'story'
                      ? 'Facebook Story · 9:16'
                      : `Facebook News Feed · ${
                          feedFormat === 'carousel'
                            ? `Карусел (${carouselCards.length} карти)`
                            : feedFormat === 'video'
                              ? `Видео (${aspectRatio}${videoDuration ? ` · ${videoDuration}` : ''})`
                              : `Една снимка (${aspectRatio})`
                        }`}
                  </span>
                </div>
              </div>

              {notice && (
                <div
                  className={`text-xs rounded-lg px-3.5 py-2.5 border ${
                    notice.type === 'error'
                      ? 'bg-[#FDF0F0] border-[#EBBEC0] text-[#9E2A30]'
                      : 'bg-[#ECF7F1] border-[#A9D9BF] text-[#1B6B4A]'
                  }`}
                >
                  {notice.text}
                </div>
              )}

              {/* Live Facebook Mockup Stage */}
              <div className="border border-[#E5DFD3] rounded-xl p-6 sm:p-8 min-h-[560px] flex items-start justify-center overflow-x-auto bg-[#F0F2F5]">
                {adType === 'story' ? (
                  /* FACEBOOK STORY 9:16 MOCKUP */
                  <div className="relative w-[330px] sm:w-[360px] aspect-[9/16] rounded-[22px] overflow-hidden shadow-xl border border-black/15 bg-[#132238] select-none shrink-0 group">
                    {singleImageUrl ? (
                      <img
                        src={singleImageUrl}
                        alt="Facebook Story визия"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <EmptyMediaPlanningSlot
                        darkSurface
                        safePaddingClass="px-5 pt-20 pb-36"
                        uploadIcon={<ImagePlus className="w-9 h-9 text-[#DFCFAF]" />}
                        uploadLabel="Качи визия за Story (9:16)"
                        uploadCompactLabel="+ Качи визия"
                        uploadSublabel="Препоръчителен размер: 1080 × 1920 px"
                        formatLabel="Story (9:16) · 1080 × 1920 px"
                        planNote={singlePlanNote}
                        isEditing={editingPlanKey === 'single'}
                        onUploadClick={() => singleImageInputRef.current?.click()}
                        onStartEdit={() => setEditingPlanKey('single')}
                        onFinishEdit={() => setEditingPlanKey(null)}
                        onChangePlan={(val) => setSinglePlanNote(val.slice(0, 500))}
                      />
                    )}

                    {singleImageUrl && (
                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3 z-20">
                        <button
                          type="button"
                          onClick={() => singleImageInputRef.current?.click()}
                          title="Смени визията"
                          aria-label="Смени визията"
                          className="w-11 h-11 rounded-full bg-black/75 hover:bg-black text-white border border-white/80 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSingleImageUrl(null)}
                          title="Премахни визията"
                          aria-label="Премахни визията"
                          className="w-11 h-11 rounded-full bg-black/75 hover:bg-[#B4343B] text-white border border-white/80 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    <div className="absolute inset-x-0 top-0 p-3.5 bg-gradient-to-b from-black/70 via-black/35 to-transparent pointer-events-none z-10">
                      <div className="h-[3px] w-full rounded-full bg-white/35 overflow-hidden mb-3">
                        <div className="h-full w-2/3 bg-white rounded-full" />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={LANDMARK_LOGO_URL}
                            alt={LANDMARK_PAGE_NAME}
                            className="w-9 h-9 rounded-full object-cover border border-white/40 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-white truncate leading-tight">
                              {LANDMARK_PAGE_NAME}
                            </p>
                            <p className="text-[11px] text-white/80 leading-tight mt-0.5">
                              {sponsoredLabel}
                            </p>
                          </div>
                        </div>
                        <MoreHorizontal className="w-5 h-5 text-white/85 shrink-0" />
                      </div>
                    </div>

                    <div className="absolute inset-x-0 bottom-0 px-5 pt-14 pb-6 bg-gradient-to-t from-black/80 via-black/45 to-transparent flex flex-col items-center gap-3 pointer-events-none z-10">
                      {primaryText.trim() && (
                        <p className="text-xs text-white text-center leading-snug line-clamp-3 drop-shadow">
                          {primaryText}
                        </p>
                      )}
                      {singleCta !== 'Без бутон' && (
                        <div className="flex flex-col items-center gap-1">
                          <ChevronUp className="w-4 h-4 text-white/90" />
                          <span className="px-5 py-2 rounded-full bg-white text-[#050505] text-xs font-semibold shadow-md">
                            {singleCta}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  /* FACEBOOK NEWS FEED MOCKUP (Single Image or Carousel) */
                  <div className="flex items-start gap-6">
                    <div
                      className={`${feedWidthClass} shrink-0 rounded-xl border shadow-sm transition-colors ${fbCardSurface} ${
                        feedFormat === 'carousel' && showAllCarousel
                          ? 'overflow-visible'
                          : 'overflow-hidden'
                      }`}
                    >
                      {/* Ad Header */}
                      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={LANDMARK_LOGO_URL}
                            alt={LANDMARK_PAGE_NAME}
                            className="w-10 h-10 rounded-full object-cover shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold leading-tight truncate">
                              {LANDMARK_PAGE_NAME}
                            </p>
                            <div className={`flex items-center gap-1 text-[12px] mt-0.5 ${fbMutedText}`}>
                              <span>{sponsoredLabel}</span>
                              <span aria-hidden="true">·</span>
                              <Globe className="w-3 h-3" />
                            </div>
                          </div>
                        </div>
                        <MoreHorizontal className={`w-5 h-5 shrink-0 ${fbMutedText}`} />
                      </div>

                      {/* Primary Text */}
                      {primaryText.trim() && (
                        <div className="px-4 pb-3 text-[14px] leading-[1.4] whitespace-pre-wrap break-words">
                          {primaryText}
                        </div>
                      )}

                      {/* Media Body */}
                      {feedFormat === 'single' || feedFormat === 'video' ? (
                        <>
                          {feedFormat === 'video' ? (
                            <div
                              className={`relative w-full ${aspectClass} overflow-hidden group bg-[#132238]`}
                            >
                              {videoProcessing ? (
                                <div className="w-full h-full flex flex-col items-center justify-center gap-2.5 text-white/85 px-6 text-center">
                                  <Loader2 className="w-8 h-8 animate-spin text-[#DFCFAF]" />
                                  <span className="text-sm font-medium">Обработка на видеото...</span>
                                  <span className="text-xs text-white/60">
                                    Извличане на лек кадър-корица
                                  </span>
                                </div>
                              ) : localVideoUrl ? (
                                <>
                                  <video
                                    ref={videoElRef}
                                    src={localVideoUrl}
                                    poster={singleImageUrl || undefined}
                                    muted={videoMuted}
                                    loop
                                    playsInline
                                    onPlay={() => setVideoPlaying(true)}
                                    onPause={() => setVideoPlaying(false)}
                                    onClick={handleToggleVideoPlay}
                                    className="w-full h-full object-cover cursor-pointer"
                                  />

                                  {/* Center Play button when paused */}
                                  {!videoPlaying && (
                                    <button
                                      type="button"
                                      onClick={handleToggleVideoPlay}
                                      title="Пусни видеото"
                                      aria-label="Пусни видеото"
                                      className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors cursor-pointer"
                                    >
                                      <span className="w-16 h-16 rounded-full bg-black/60 border-2 border-white/90 text-white flex items-center justify-center shadow-lg transition-transform hover:scale-105">
                                        <Play className="w-7 h-7 fill-white ml-1" />
                                      </span>
                                    </button>
                                  )}

                                  {/* Top-right video management actions */}
                                  <div
                                    className={`absolute top-3 right-3 flex items-center gap-1.5 z-10 transition-opacity ${
                                      videoPlaying ? 'opacity-0 group-hover:opacity-100' : 'opacity-100'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleCaptureCurrentVideoFrame();
                                      }}
                                      title="Запази текущия кадър за корица"
                                      aria-label="Запази текущия кадър за корица"
                                      className="w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white border border-white/40 flex items-center justify-center cursor-pointer"
                                    >
                                      <Camera className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        videoInputRef.current?.click();
                                      }}
                                      title="Смени видеото"
                                      aria-label="Смени видеото"
                                      className="w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white border border-white/40 flex items-center justify-center cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleRemoveVideo();
                                      }}
                                      title="Премахни видеото"
                                      aria-label="Премахни видеото"
                                      className="w-8 h-8 rounded-full bg-black/70 hover:bg-[#B4343B] text-white border border-white/40 flex items-center justify-center cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>

                                  {/* Bottom playback controls & duration */}
                                  <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2 z-10 pointer-events-none">
                                    <div className="flex items-center gap-1.5 pointer-events-auto">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleToggleVideoPlay();
                                        }}
                                        title={videoPlaying ? 'Пауза' : 'Пусни'}
                                        aria-label={videoPlaying ? 'Пауза' : 'Пусни'}
                                        className="w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                                      >
                                        {videoPlaying ? (
                                          <Pause className="w-3.5 h-3.5 fill-white" />
                                        ) : (
                                          <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setVideoMuted((m) => !m);
                                        }}
                                        title={videoMuted ? 'Включи звука' : 'Изключи звука'}
                                        aria-label={videoMuted ? 'Включи звука' : 'Изключи звука'}
                                        className="w-8 h-8 rounded-full bg-black/70 hover:bg-black text-white flex items-center justify-center cursor-pointer"
                                      >
                                        {videoMuted ? (
                                          <VolumeX className="w-3.5 h-3.5" />
                                        ) : (
                                          <Volume2 className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                    {videoDuration && (
                                      <span className="px-2 py-0.5 rounded-md bg-black/75 text-white text-[11px] font-mono font-semibold tabular-nums">
                                        {videoDuration}
                                      </span>
                                    )}
                                  </div>
                                </>
                              ) : singleImageUrl ? (
                                <>
                                  <img
                                    src={singleImageUrl}
                                    alt={singleHeadline || 'Корица на видео реклама'}
                                    className="w-full h-full object-cover"
                                  />
                                  {/* Saved poster Play badge */}
                                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none group-hover:opacity-0 transition-opacity">
                                    <span className="w-16 h-16 rounded-full bg-black/58 border-2 border-white/90 text-white flex items-center justify-center shadow-lg">
                                      <Play className="w-7 h-7 fill-white ml-1" />
                                    </span>
                                  </div>
                                  {videoDuration && (
                                    <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded-md bg-black/75 text-white text-[11px] font-mono font-semibold tabular-nums pointer-events-none">
                                      {videoDuration}
                                    </span>
                                  )}
                                  {/* Hover actions on saved poster */}
                                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-3 px-4 text-center">
                                    <div className="flex items-center gap-3">
                                      <button
                                        type="button"
                                        onClick={() => videoInputRef.current?.click()}
                                        title="Качи видео за преглед на живо или смяна на корицата"
                                        aria-label="Качи видео"
                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/80 hover:bg-black text-white border border-white/80 text-xs font-medium transition-transform hover:scale-105 cursor-pointer"
                                      >
                                        <Upload className="w-3.5 h-3.5" />
                                        Качи видео
                                      </button>
                                      <button
                                        type="button"
                                        onClick={handleRemoveVideo}
                                        title="Премахни корицата"
                                        aria-label="Премахни корицата"
                                        className="w-9 h-9 rounded-full bg-black/80 hover:bg-[#B4343B] text-white border border-white/80 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </div>
                                    <span className="text-[11px] text-white/85 max-w-[260px]">
                                      Запазен кадър-корица · Изберете видео файла, за да го пуснете на живо
                                    </span>
                                  </div>
                                </>
                              ) : (
                                <EmptyMediaPlanningSlot
                                  darkSurface
                                  uploadIcon={
                                    <span className="w-14 h-14 rounded-full bg-white/10 border border-white/25 flex items-center justify-center">
                                      <Film className="w-7 h-7 text-[#DFCFAF]" />
                                    </span>
                                  }
                                  uploadLabel="+ Качи видео"
                                  uploadCompactLabel="+ Качи видео"
                                  uploadSublabel={`MP4, MOV или WebM · Формат ${aspectRatio} · Преглед на живо, в базата се запазва само лек кадър-корица`}
                                  formatLabel={`MP4, MOV или WebM · Формат ${aspectRatio}`}
                                  planNote={singlePlanNote}
                                  isEditing={editingPlanKey === 'single'}
                                  onUploadClick={() => videoInputRef.current?.click()}
                                  onStartEdit={() => setEditingPlanKey('single')}
                                  onFinishEdit={() => setEditingPlanKey(null)}
                                  onChangePlan={(val) => setSinglePlanNote(val.slice(0, 500))}
                                />
                              )}
                            </div>
                          ) : (
                            <div
                              className={`relative w-full ${aspectClass} overflow-hidden group bg-[#E7ECF3]`}
                            >
                              {singleImageUrl ? (
                                <>
                                  <img
                                    src={singleImageUrl}
                                    alt={singleHeadline || 'Рекламна визия'}
                                    className="w-full h-full object-cover"
                                  />
                                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
                                    <button
                                      type="button"
                                      onClick={() => singleImageInputRef.current?.click()}
                                      title="Смени снимката"
                                      aria-label="Смени снимката"
                                      className="w-11 h-11 rounded-full bg-black/75 hover:bg-black text-white border border-white/80 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                                    >
                                      <Pencil className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setSingleImageUrl(null)}
                                      title="Премахни снимката"
                                      aria-label="Премахни снимката"
                                      className="w-11 h-11 rounded-full bg-black/75 hover:bg-[#B4343B] text-white border border-white/80 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </>
                              ) : (
                                <EmptyMediaPlanningSlot
                                  uploadIcon={<ImagePlus className="w-9 h-9" />}
                                  uploadLabel="+ Качи рекламна визия"
                                  uploadCompactLabel="+ Качи снимка"
                                  uploadSublabel={`PNG, JPG или WebP · Формат ${aspectRatio}`}
                                  formatLabel={`PNG, JPG или WebP · Формат ${aspectRatio}`}
                                  planNote={singlePlanNote}
                                  isEditing={editingPlanKey === 'single'}
                                  onUploadClick={() => singleImageInputRef.current?.click()}
                                  onStartEdit={() => setEditingPlanKey('single')}
                                  onFinishEdit={() => setEditingPlanKey(null)}
                                  onChangePlan={(val) => setSinglePlanNote(val.slice(0, 500))}
                                />
                              )}
                            </div>
                          )}

                          <div
                            className={`px-4 py-3 flex items-center justify-between gap-3 border-t ${fbBorder} ${fbSubtleSurface}`}
                          >
                            <div className="min-w-0 flex-1">
                              <p className={`text-[11px] uppercase tracking-wide truncate ${fbMutedText}`}>
                                {LANDMARK_WEBSITE_DOMAIN}
                              </p>
                              <p className="text-[15px] font-bold leading-snug truncate mt-0.5">
                                {singleHeadline || 'Заглавие на рекламата'}
                              </p>
                              {singleDescription.trim() && (
                                <p className={`text-[12.5px] truncate mt-0.5 ${fbMutedText}`}>
                                  {singleDescription}
                                </p>
                              )}
                            </div>
                            {singleCta !== 'Без бутон' && (
                              <span
                                className={`px-3.5 py-2 rounded-md text-[13px] font-semibold shrink-0 whitespace-nowrap ${fbCtaButton}`}
                              >
                                {singleCta}
                              </span>
                            )}
                          </div>
                        </>
                      ) : (
                        /* CAROUSEL FEED CARDS */
                        <div className="relative px-3 pb-3">
                          <div
                            className={`flex items-stretch gap-3 ${
                              showAllCarousel ? 'w-max' : 'overflow-hidden'
                            }`}
                          >
                            <div
                              className="flex items-stretch gap-3 transition-transform duration-200"
                              style={
                                !showAllCarousel
                                  ? {
                                      transform: `translateX(-${
                                        carouselOffset * (device === 'mobile' ? 248 : 296)
                                      }px)`,
                                    }
                                  : undefined
                              }
                            >
                              {carouselCards.map((card, idx) => {
                                const isSelected = activeCarouselCard?.id === card.id;
                                const cardW = device === 'mobile' ? 'w-[236px]' : 'w-[284px]';
                                return (
                                  <div
                                    key={card.id}
                                    onClick={() => setActiveCardId(card.id)}
                                    className={`${cardW} shrink-0 rounded-xl border overflow-hidden transition-all cursor-pointer ${fbCardSurface} ${
                                      isSelected ? 'ring-2 ring-[#1877F2]' : ''
                                    }`}
                                  >
                                    <div className="relative aspect-square w-full overflow-hidden group bg-[#E7ECF3]">
                                      {card.imageUrl ? (
                                        <>
                                          <img
                                            src={card.imageUrl}
                                            alt={card.headline || `Карта ${idx + 1}`}
                                            className="w-full h-full object-cover"
                                          />
                                          <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2.5">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                replacingCardIdRef.current = card.id;
                                                replaceCardInputRef.current?.click();
                                              }}
                                              title="Смени снимката"
                                              aria-label="Смени снимката"
                                              className="w-10 h-10 rounded-full bg-black/75 hover:bg-black text-white border border-white/80 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                                            >
                                              <Pencil className="w-4 h-4" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                handleRemoveCarouselCard(card.id);
                                              }}
                                              title="Премахни картата"
                                              aria-label="Премахни картата"
                                              className="w-10 h-10 rounded-full bg-black/75 hover:bg-[#B4343B] text-white border border-white/80 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                                            >
                                              <Trash2 className="w-4 h-4" />
                                            </button>
                                          </div>
                                        </>
                                      ) : (
                                        <EmptyMediaPlanningSlot
                                          compact
                                          uploadIcon={<ImagePlus className="w-7 h-7" />}
                                          uploadLabel={`+ Качи снимка (${idx + 1})`}
                                          uploadCompactLabel="+ Качи снимка"
                                          uploadSublabel="PNG, JPG или WebP · Формат 1:1"
                                          formatLabel={`Карта ${idx + 1} · Формат 1:1`}
                                          planNote={card.planNote || ''}
                                          isEditing={editingPlanKey === card.id}
                                          onUploadClick={() => {
                                            setActiveCardId(card.id);
                                            replacingCardIdRef.current = card.id;
                                            replaceCardInputRef.current?.click();
                                          }}
                                          onStartEdit={() => {
                                            setActiveCardId(card.id);
                                            setEditingPlanKey(card.id);
                                          }}
                                          onFinishEdit={() => setEditingPlanKey(null)}
                                          onChangePlan={(val) =>
                                            updateCarouselCard(card.id, {
                                              planNote: val.slice(0, 500),
                                            })
                                          }
                                        />
                                      )}
                                    </div>

                                    <div
                                      className={`px-3 py-2.5 flex items-center justify-between gap-2.5 border-t ${fbBorder} ${fbSubtleSurface}`}
                                    >
                                      <div className="min-w-0 flex-1">
                                        <p className="text-[13.5px] font-bold leading-snug line-clamp-2">
                                          {card.headline || 'Заглавие'}
                                        </p>
                                        {card.description.trim() && (
                                          <p className={`text-[12px] truncate mt-0.5 ${fbMutedText}`}>
                                            {card.description}
                                          </p>
                                        )}
                                      </div>
                                      {singleCta !== 'Без бутон' && (
                                        <span
                                          className={`px-2.5 py-1.5 rounded-md text-[12px] font-semibold shrink-0 whitespace-nowrap ${fbCtaButton}`}
                                        >
                                          {singleCta}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}

                              {showAllCarousel && carouselCards.length < 10 && (
                                <div className="w-[156px] shrink-0 flex flex-col items-center justify-center gap-2.5 px-3">
                                  <button
                                    type="button"
                                    onClick={() => addCarouselInputRef.current?.click()}
                                    className="flex flex-col items-center justify-center gap-2 text-[#1877F2] hover:opacity-80 transition-opacity cursor-pointer p-3"
                                  >
                                    <ImagePlus className="w-7 h-7" />
                                    <span className="text-xs font-medium whitespace-nowrap">
                                      + Добави снимка
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleAddEmptyCarouselCard}
                                    className={`text-[11px] hover:underline cursor-pointer ${fbMutedText}`}
                                  >
                                    или празна карта
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>

                          {!showAllCarousel && carouselCards.length > 1 && (
                            <>
                              {carouselOffset > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setCarouselOffset((o) => Math.max(0, o - 1))}
                                  aria-label="Предишна карта"
                                  className="absolute left-5 top-[40%] -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-[#1C1E21] shadow-md border border-black/10 flex items-center justify-center cursor-pointer z-10"
                                >
                                  <ChevronLeft className="w-5 h-5" />
                                </button>
                              )}
                              {carouselOffset < carouselCards.length - 1 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCarouselOffset((o) =>
                                      Math.min(carouselCards.length - 1, o + 1)
                                    )
                                  }
                                  aria-label="Следваща карта"
                                  className="absolute right-5 top-[40%] -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-[#1C1E21] shadow-md border border-black/10 flex items-center justify-center cursor-pointer z-10"
                                >
                                  <ChevronRight className="w-5 h-5" />
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      )}

                      {/* Reactions Counter Row */}
                      <div className="px-4 py-2.5 flex items-center justify-between gap-2 text-[13px]">
                        <div className="flex items-center gap-1.5">
                          <span className="inline-flex items-center -space-x-1">
                            <span className="w-[18px] h-[18px] rounded-full bg-[#1877F2] text-white flex items-center justify-center ring-2 ring-white">
                              <ThumbsUp className="w-2.5 h-2.5 fill-current" />
                            </span>
                            <span className="w-[18px] h-[18px] rounded-full bg-[#F33E58] text-white flex items-center justify-center ring-2 ring-white">
                              <Heart className="w-2.5 h-2.5 fill-current" />
                            </span>
                          </span>
                          <span className={`font-mono tabular-nums ${fbMutedText}`}>
                            {DEFAULT_LIKES_COUNT}
                          </span>
                        </div>
                        <div className={`flex items-center gap-3 ${fbMutedText}`}>
                          <span>
                            <span className="font-mono tabular-nums">{DEFAULT_COMMENTS_COUNT}</span>{' '}
                            коментара
                          </span>
                          <span>
                            <span className="font-mono tabular-nums">{DEFAULT_SHARES_COUNT}</span>{' '}
                            споделяния
                          </span>
                        </div>
                      </div>

                      {/* Like / Comment / Share Action Row */}
                      <div className={`mx-4 border-t ${fbBorder} grid grid-cols-3 py-1.5`}>
                        <div
                          className={`flex items-center justify-center gap-1.5 py-1.5 text-[13px] font-semibold ${fbMutedText}`}
                        >
                          <ThumbsUp className="w-4 h-4" />
                          <span>Харесване</span>
                        </div>
                        <div
                          className={`flex items-center justify-center gap-1.5 py-1.5 text-[13px] font-semibold ${fbMutedText}`}
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span>Коментар</span>
                        </div>
                        <div
                          className={`flex items-center justify-center gap-1.5 py-1.5 text-[13px] font-semibold ${fbMutedText}`}
                        >
                          <Share2 className="w-4 h-4" />
                          <span>Споделяне</span>
                        </div>
                      </div>
                    </div>

                    {feedFormat === 'carousel' && !showAllCarousel && carouselCards.length < 10 && (
                      <div className="pt-28 shrink-0">
                        <button
                          type="button"
                          onClick={() => addCarouselInputRef.current?.click()}
                          className="flex flex-col items-center justify-center gap-2 text-[#1877F2] hover:opacity-80 transition-opacity cursor-pointer px-4 py-3"
                        >
                          <ImagePlus className="w-7 h-7" />
                          <span className="text-xs font-medium whitespace-nowrap">
                            + Добави снимка
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
