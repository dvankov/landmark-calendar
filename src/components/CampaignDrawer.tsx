import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  ExternalLink,
  FolderOpen,
  LayoutTemplate,
  Loader2,
  Pencil,
  Play,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  CAMPAIGN_AUDIENCES,
  CAMPAIGN_TARGETS,
  CHANNELS_LIST,
  DEPARTMENTS,
  deriveMonthYearFromDate,
  getReadinessDeadlineIso,
  normalizeAudience,
  normalizeCampaignAttachments,
  normalizeChannels,
  normalizeOneDriveUrl,
  normalizeOptionalDepartment,
  normalizeTarget,
  ownerComparisonKey,
  type Campaign,
  type CampaignAttachment,
  type CampaignInput,
  type CampaignTarget,
  type CampaignVisualizationInput,
} from '../types/campaign';
import {
  deleteCampaignVisualization,
  getCampaignVisualization,
  saveCampaignVisualization,
} from '../lib/campaignService';
import { BgDateInput } from './BgDateInput';
import { FacebookAdVisualizerModal } from './FacebookAdVisualizerModal';

export interface OwnerOption {
  fullName: string;
  department: string;
}

interface CampaignDrawerProps {
  open: boolean;
  campaign: Campaign | null; // null = create mode
  initialDate?: string;
  defaultYear: number;
  defaultMonth: number;
  ownerOptions: OwnerOption[];
  currentUserId?: string;
  onNotify?: (type: 'success' | 'info' | 'error', text: string) => void;
  onClose: () => void;
  onSave: (
    input: CampaignInput,
    existingId?: string,
    pendingVisualization?: CampaignVisualizationInput | null
  ) => Promise<void>;
  onDelete?: (campaignId: string) => Promise<void>;
}

function buildEmptyForm(
  defaultYear: number,
  defaultMonth: number,
  initialDate?: string
): CampaignInput {
  let month = defaultMonth;
  let year = defaultYear;
  const validInitialDate =
    initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate) ? initialDate : '';
  if (validInitialDate) {
    const [y, m] = validInitialDate.split('-').map(Number);
    year = y;
    month = m;
  }
  return {
    visibility: 'team',
    month,
    year,
    department: DEPARTMENTS[0],
    eventType: 'Кампания',
    title: '',
    goal: '',
    contentFormats: '',
    attachments: [],
    audience: '',
    target: '',
    channels: ['Meta'],
    owner: '',
    prepStartDate: '',
    launchDate: validInitialDate,
    campaignEndDate: validInitialDate,
    eventDate: validInitialDate,
    eventEndDate: '',
    recurringYearly: false,
    recurringSeriesId: '',
    budget: '',
    completed: false,
    approved: false,
    status: 'Планира се',
    results: '',
    notes: '',
  };
}

function computeCampaignBudgetMetrics(
  launchDate: string,
  campaignEndDate: string,
  rawBudget: string
): { adDays: number | null; dailyCost: string | null } {
  const isoRe = /^\d{4}-\d{2}-\d{2}$/;
  let adDays: number | null = null;
  if (isoRe.test(launchDate)) {
    if (isoRe.test(campaignEndDate)) {
      if (campaignEndDate >= launchDate) {
        const [sy, sm, sd] = launchDate.split('-').map(Number);
        const [ey, em, ed] = campaignEndDate.split('-').map(Number);
        adDays =
          Math.floor((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000) + 1;
      }
    } else {
      adDays = 1;
    }
  }

  let dailyCost: string | null = null;
  const trimmed = (rawBudget || '').trim();
  if (adDays && adDays > 0 && trimmed) {
    const currency = /(лв\.?|bgn)/i.test(trimmed)
      ? 'лв.'
      : /(usd|\$)/i.test(trimmed)
        ? '$'
        : '€';
    const numericCandidate = trimmed
      .replace(/(€|eur|лв\.?|bgn|usd|\$)/gi, '')
      .replace(/\s+/g, '')
      .replace(',', '.');
    if (/^-?\d+(\.\d+)?$/.test(numericCandidate)) {
      const amount = Number(numericCandidate);
      if (Number.isFinite(amount) && amount >= 0) {
        const perDay = amount / adDays;
        const [intPart, decPart] = perDay.toFixed(2).split('.');
        const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
        dailyCost = `${grouped}.${decPart} ${currency}`;
      }
    }
  }

  return { adDays, dailyCost };
}

export function CampaignDrawer({
  open,
  campaign,
  initialDate,
  defaultYear,
  defaultMonth,
  ownerOptions,
  currentUserId,
  onNotify,
  onClose,
  onSave,
  onDelete,
}: CampaignDrawerProps) {
  const [form, setForm] = useState<CampaignInput>(() =>
    buildEmptyForm(defaultYear, defaultMonth, initialDate)
  );
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftAttachmentDesc, setDraftAttachmentDesc] = useState('');
  const [draftAttachmentUrl, setDraftAttachmentUrl] = useState('');
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [editingAttachmentId, setEditingAttachmentId] = useState<string | null>(null);
  const [editAttachmentDesc, setEditAttachmentDesc] = useState('');
  const [editAttachmentUrl, setEditAttachmentUrl] = useState('');
  const [editAttachmentNotes, setEditAttachmentNotes] = useState('');
  const [editAttachmentError, setEditAttachmentError] = useState<string | null>(null);
  const [confirmRemoveAttachmentId, setConfirmRemoveAttachmentId] = useState<string | null>(null);
  const [visualizerOpen, setVisualizerOpen] = useState(false);
  const [visualization, setVisualization] = useState<CampaignVisualizationInput | null>(null);
  const [hasSavedVisualization, setHasSavedVisualization] = useState(false);
  const [loadingVisualization, setLoadingVisualization] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraftAttachmentDesc('');
    setDraftAttachmentUrl('');
    setAttachmentError(null);
    setEditingAttachmentId(null);
    setEditAttachmentDesc('');
    setEditAttachmentUrl('');
    setEditAttachmentNotes('');
    setEditAttachmentError(null);
    setConfirmRemoveAttachmentId(null);
    setVisualizerOpen(false);
    setVisualization(null);
    setHasSavedVisualization(false);
    setLoadingVisualization(false);
    setError(null);
    setConfirmDelete(false);
    if (campaign) {
      const validEventDate = /^\d{4}-\d{2}-\d{2}$/.test(campaign.eventDate || '')
        ? campaign.eventDate
        : '';
      const defaultLaunchDate = campaign.launchDate || validEventDate;
      const defaultCampaignEndDate =
        campaign.campaignEndDate ||
        (validEventDate && (!defaultLaunchDate || validEventDate >= defaultLaunchDate)
          ? validEventDate
          : '');
      setForm({
        visibility: campaign.visibility,
        month: campaign.month,
        year: campaign.year,
        department: normalizeOptionalDepartment(campaign.department),
        eventType: campaign.eventType,
        title: campaign.title,
        goal: campaign.goal,
        contentFormats: campaign.contentFormats,
        attachments: normalizeCampaignAttachments(campaign.attachments),
        audience: normalizeAudience(campaign.audience),
        target: normalizeTarget(campaign.target),
        channels: normalizeChannels(campaign.channels),
        owner: campaign.owner,
        prepStartDate: campaign.prepStartDate,
        launchDate: defaultLaunchDate,
        campaignEndDate: defaultCampaignEndDate,
        eventDate: campaign.eventDate,
        eventEndDate: '',
        recurringYearly: false,
        recurringSeriesId: '',
        budget: campaign.budget || '',
        completed: Boolean(campaign.completed),
        approved: Boolean(campaign.approved),
        status: campaign.status,
        results: campaign.results,
        notes: campaign.notes,
      });
    } else {
      setForm(buildEmptyForm(defaultYear, defaultMonth, initialDate));
    }
  }, [open, campaign, initialDate, defaultYear, defaultMonth]);

  useEffect(() => {
    if (!open || !campaign?.id) {
      setLoadingVisualization(false);
      return;
    }
    let active = true;
    setLoadingVisualization(true);
    getCampaignVisualization(campaign.id)
      .then((loaded) => {
        if (!active) return;
        if (loaded) {
          const { campaignId: _cid, updatedBy: _ub, updatedAt: _ua, ...rest } = loaded;
          setVisualization(rest);
          setHasSavedVisualization(true);
        } else {
          setVisualization(null);
          setHasSavedVisualization(false);
        }
      })
      .catch(() => {
        if (!active) return;
        setVisualization(null);
        setHasSavedVisualization(false);
      })
      .finally(() => {
        if (active) setLoadingVisualization(false);
      });
    return () => {
      active = false;
    };
  }, [open, campaign?.id]);

  const visualizerCampaignContext = useMemo(
    () => ({
      campaignId: campaign?.id,
      title: form.title,
      contentFormats: form.contentFormats,
      goal: form.goal,
      target: form.target,
      audience: form.audience,
      department: form.department,
      eventDate: form.eventDate,
      launchDate: form.launchDate,
      campaignEndDate: form.campaignEndDate,
      channels: form.channels,
      notes: form.notes,
    }),
    [
      campaign?.id,
      form.title,
      form.contentFormats,
      form.goal,
      form.target,
      form.audience,
      form.department,
      form.eventDate,
      form.launchDate,
      form.campaignEndDate,
      form.channels,
      form.notes,
    ]
  );

  if (!open) return null;

  const { adDays, dailyCost } = computeCampaignBudgetMetrics(
    form.launchDate,
    form.campaignEndDate,
    form.budget
  );

  const toggleChannel = (channel: string) => {
    setForm((prev) => {
      const exists = prev.channels.includes(channel);
      if (exists) {
        return { ...prev, channels: prev.channels.filter((c) => c !== channel) };
      }
      if (prev.channels.length >= CHANNELS_LIST.length) return prev;
      return { ...prev, channels: [...prev.channels, channel] };
    });
  };

  const currentAttachments: CampaignAttachment[] = form.attachments || [];

  const buildDraftAttachment = (): { item?: CampaignAttachment; error?: string } => {
    const desc = draftAttachmentDesc.trim().slice(0, 160);
    const rawUrl = draftAttachmentUrl.trim();
    if (!desc && !rawUrl) return {};
    if (!desc) {
      return { error: 'Въведете описание на прикачения файл или папка.' };
    }
    if (!rawUrl) {
      return { error: 'Въведете линк към файла или папката в Microsoft OneDrive.' };
    }
    const validUrl = normalizeOneDriveUrl(rawUrl);
    if (!validUrl) {
      return {
        error: 'Моля, въведете валиден HTTPS линк (напр. https://1drv.ms/... или https://...sharepoint.com/...).',
      };
    }
    if (currentAttachments.length >= 15) {
      return { error: 'Можете да добавите до 15 линка към една кампания.' };
    }
    return {
      item: {
        id: `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        description: desc,
        url: validUrl,
        notes: '',
      },
    };
  };

  const handleAddAttachment = () => {
    const { item, error: draftErr } = buildDraftAttachment();
    if (draftErr) {
      setAttachmentError(draftErr);
      return;
    }
    if (!item) {
      setAttachmentError('Въведете описание и линк към Microsoft OneDrive.');
      return;
    }
    setAttachmentError(null);
    setForm((prev) => ({
      ...prev,
      attachments: [...(prev.attachments || []), item],
    }));
    setDraftAttachmentDesc('');
    setDraftAttachmentUrl('');
  };

  const handleStartEditAttachment = (att: CampaignAttachment) => {
    setConfirmRemoveAttachmentId(null);
    setEditingAttachmentId(att.id);
    setEditAttachmentDesc(att.description);
    setEditAttachmentUrl(att.url);
    setEditAttachmentNotes(att.notes || '');
    setEditAttachmentError(null);
  };

  const handleCancelEditAttachment = () => {
    setEditingAttachmentId(null);
    setEditAttachmentDesc('');
    setEditAttachmentUrl('');
    setEditAttachmentNotes('');
    setEditAttachmentError(null);
  };

  const validateEditedAttachment = (): { item?: CampaignAttachment; error?: string } => {
    if (!editingAttachmentId) return {};
    const desc = editAttachmentDesc.trim().slice(0, 160);
    const rawUrl = editAttachmentUrl.trim();
    const notes = editAttachmentNotes.trim().slice(0, 300);
    if (!desc) {
      return { error: 'Въведете описание на прикачения файл или папка.' };
    }
    if (!rawUrl) {
      return { error: 'Въведете линк към файла или папката в Microsoft OneDrive.' };
    }
    const validUrl = normalizeOneDriveUrl(rawUrl);
    if (!validUrl) {
      return {
        error: 'Моля, въведете валиден HTTPS линк (напр. https://1drv.ms/... или https://...sharepoint.com/...).',
      };
    }
    return {
      item: {
        id: editingAttachmentId,
        description: desc,
        url: validUrl,
        notes,
      },
    };
  };

  const handleSaveEditAttachment = () => {
    const { item, error: editErr } = validateEditedAttachment();
    if (editErr || !item) {
      setEditAttachmentError(editErr || 'Невалидни данни за линка.');
      return;
    }
    setForm((prev) => ({
      ...prev,
      attachments: (prev.attachments || []).map((a) => (a.id === item.id ? item : a)),
    }));
    handleCancelEditAttachment();
  };

  const handleRemoveAttachment = (attachmentId: string) => {
    if (editingAttachmentId === attachmentId) {
      handleCancelEditAttachment();
    }
    setConfirmRemoveAttachmentId((prev) => (prev === attachmentId ? null : prev));
    setForm((prev) => ({
      ...prev,
      attachments: (prev.attachments || []).filter((a) => a.id !== attachmentId),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError('Моля, въведете заглавие на кампанията.');
      return;
    }
    if (form.launchDate && form.campaignEndDate && form.campaignEndDate < form.launchDate) {
      setError('Краят на кампанията не може да бъде преди началото на кампанията.');
      return;
    }

    let nextAttachments = currentAttachments;
    if (editingAttachmentId) {
      const { item: editedItem, error: editErr } = validateEditedAttachment();
      if (editErr) {
        setEditAttachmentError(editErr);
        return;
      }
      if (editedItem) {
        nextAttachments = nextAttachments.map((a) =>
          a.id === editedItem.id ? editedItem : a
        );
      }
    }

    if (draftAttachmentDesc.trim() || draftAttachmentUrl.trim()) {
      const { item, error: draftErr } = buildDraftAttachment();
      if (draftErr) {
        setAttachmentError(draftErr);
        return;
      }
      if (item) {
        nextAttachments = [...nextAttachments, item];
      }
    }

    setEditAttachmentError(null);
    setAttachmentError(null);
    setError(null);
    setSaving(true);
    try {
      const derived = deriveMonthYearFromDate(
        form.eventDate,
        form.month,
        form.year,
        form.launchDate
      );
      await onSave(
        {
          ...form,
          ...derived,
          attachments: nextAttachments,
          eventEndDate: '',
          recurringYearly: false,
          recurringSeriesId: '',
          prepStartDate: getReadinessDeadlineIso(form.launchDate),
        },
        campaign?.id,
        !campaign ? visualization : null
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Грешка при запис на кампанията.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVisualization = async (nextViz: CampaignVisualizationInput) => {
    if (campaign?.id && currentUserId) {
      await saveCampaignVisualization(campaign.id, nextViz, currentUserId);
      setVisualization(nextViz);
      setHasSavedVisualization(true);
      onNotify?.('success', 'Визуализацията е запазена към кампанията.');
    } else {
      setVisualization(nextViz);
      setHasSavedVisualization(true);
      onNotify?.('info', 'Визуализацията ще се запази заедно със създаването на кампанията.');
    }
  };

  const handleDeleteVisualization = async () => {
    if (campaign?.id) {
      await deleteCampaignVisualization(campaign.id);
      onNotify?.('info', 'Визуализацията към кампанията беше премахната.');
    }
    setVisualization(null);
    setHasSavedVisualization(false);
  };

  const vizPreviewThumb = visualization
    ? visualization.adType === 'feed' && visualization.feedFormat === 'carousel'
      ? visualization.carouselCards.find((c) => c.imageUrl)?.imageUrl || ''
      : visualization.singleImageUrl
    : '';

  const vizSummaryLabel = visualization
    ? visualization.adType === 'story'
      ? 'Facebook История (Story · 9:16)'
      : visualization.feedFormat === 'carousel'
        ? `Facebook Карусел (${visualization.carouselCards.length} ${
            visualization.carouselCards.length === 1 ? 'карта' : 'карти'
          })`
        : visualization.feedFormat === 'video'
          ? `Facebook Новини · Видео (${visualization.aspectRatio}${
              visualization.videoDuration ? ` · ${visualization.videoDuration}` : ''
            })`
          : `Facebook Новини · Една снимка (${visualization.aspectRatio})`
    : '';

  const handleDelete = async () => {
    if (!campaign || !onDelete) return;
    setSaving(true);
    try {
      await onDelete(campaign.id);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#0D1829]/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="campaign-drawer-title"
        className="relative z-10 w-full max-w-2xl xl:max-w-[740px] bg-[#FAF8F4] h-full shadow-2xl border-l border-[#E5DFD3] flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-5 bg-white border-b border-[#E5DFD3] flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#8F6D2E]">
              {campaign ? 'Редакция на кампания' : 'Нова рекламна кампания'}
            </p>
            <h2
              id="campaign-drawer-title"
              className="font-display text-2xl font-semibold text-[#132238] mt-0.5 leading-tight"
            >
              {campaign ? campaign.title : 'Добавяне в годишния календар'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Затвори панела"
            className="p-2 text-[#5A6577] hover:text-[#132238] hover:bg-[#FAF8F4] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-6 space-y-6">

          {error && (
            <div className="text-xs text-[#B4343B] bg-[#FDF0F0] border border-[#EBBEC0] rounded-lg px-4 py-3">
              {error}
            </div>
          )}

          {/* Status & Title block */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                Кампания / Празник / Събитие *
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Напр. Свети Валентин — Романтична вечеря и VIP СПА"
                  className="flex-1 min-w-0 text-sm bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, completed: !prev.completed }))}
                    aria-pressed={form.completed}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      form.completed
                        ? 'bg-[#111111] text-white border-[#111111]'
                        : 'bg-[#FAF8F4] text-[#5A6577] border-[#E5DFD3] hover:text-[#132238]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    Изпълнено
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, approved: !prev.approved }))}
                    aria-pressed={form.approved}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      form.approved
                        ? 'bg-[#1E7A55] text-white border-[#1E7A55]'
                        : 'bg-[#FAF8F4] text-[#5A6577] border-[#E5DFD3] hover:text-[#132238]'
                    }`}
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Одобрено
                  </button>
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="campaign-goal-input"
                className="block text-xs font-semibold text-[#132238] mb-1.5"
              >
                Цел на кампанията
              </label>
              <textarea
                id="campaign-goal-input"
                rows={3}
                maxLength={600}
                value={form.goal}
                onChange={(e) => setForm({ ...form, goal: e.target.value })}
                placeholder="Какъв бизнес резултат цели кампанията?"
                className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                  Отдел / Екип
                </label>
                <select
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                >
                  <option value="">— Изберете —</option>
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                  Отговорник
                </label>
                {(() => {
                  const matchedOwner = form.owner
                    ? ownerOptions.find(
                        (o) => ownerComparisonKey(o.fullName) === ownerComparisonKey(form.owner)
                      )
                    : undefined;
                  const selectValue = matchedOwner ? matchedOwner.fullName : form.owner;
                  return (
                    <select
                      value={selectValue}
                      onChange={(e) => setForm({ ...form, owner: e.target.value })}
                      className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                    >
                      <option value="">— Изберете —</option>
                      {form.owner && !matchedOwner && (
                        <option value={form.owner}>{form.owner}</option>
                      )}
                      {ownerOptions.map((o) => (
                        <option key={o.fullName} value={o.fullName}>
                          {o.fullName}
                        </option>
                      ))}
                    </select>
                  );
                })()}
                {ownerOptions.length === 0 && (
                  <p className="text-[12.5px] text-[#7A8494] mt-1">
                    Добавете хора в раздел „Потребители“.
                  </p>
                )}
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                  Обект
                </label>
                <select
                  value={form.target}
                  onChange={(e) => {
                    const nextTarget = e.target.value as CampaignTarget | '';
                    setForm({ ...form, target: nextTarget });
                  }}
                  className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                >
                  <option value="">— Изберете —</option>
                  {CAMPAIGN_TARGETS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                  Целева аудитория
                </label>
                <select
                  value={form.audience}
                  onChange={(e) => setForm({ ...form, audience: e.target.value })}
                  className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                >
                  <option value="">— Изберете —</option>
                  {CAMPAIGN_AUDIENCES.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Dates for Event & Campaign (European dd.mm.yyyy) */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-5">
            <div>
              <h3 className="text-xs font-semibold text-[#132238]">
                Дата на събитието и период на кампанията (дд.мм.гггг)
              </h3>
              <p className="text-[12.5px] text-[#5A6577] mt-0.5">
                Задайте дата на събитието и период за рекламната кампания — автоматичните известия
                следят всяка попълнена дата.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-6">
              {/* 1. Single Event Date */}
              <div className="space-y-3.5 sm:pr-4 sm:border-r sm:border-[#EFEAE0]">
                <p className="text-xs font-semibold text-[#132238]">1. Събитие</p>

                <div>
                  <label className="block text-xs font-medium text-[#5A6577] mb-1.5">
                    Дата на събитието
                  </label>
                  <BgDateInput
                    ariaLabel="Дата на събитието"
                    value={form.eventDate}
                    onChange={(nextDate) => {
                      if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
                        const [y, m] = nextDate.split('-').map(Number);
                        const shouldSyncLaunch =
                          !form.launchDate || form.launchDate === form.eventDate;
                        const shouldSyncEnd =
                          !form.campaignEndDate || form.campaignEndDate === form.eventDate;
                        const nextLaunchDate = shouldSyncLaunch ? nextDate : form.launchDate;
                        const nextCampaignEndDate =
                          shouldSyncEnd && (!nextLaunchDate || nextDate >= nextLaunchDate)
                            ? nextDate
                            : form.campaignEndDate;
                        setForm({
                          ...form,
                          eventDate: nextDate,
                          launchDate: nextLaunchDate,
                          campaignEndDate: nextCampaignEndDate,
                          year: y,
                          month: m,
                        });
                      } else {
                        setForm({ ...form, eventDate: nextDate });
                      }
                    }}
                  />
                </div>
              </div>

              {/* 2. Campaign start/end stacked vertically */}
              <div className="space-y-3.5">
                <p className="text-xs font-semibold text-[#132238]">2. Рекламна кампания</p>

                <div>
                  <label className="block text-xs font-medium text-[#5A6577] mb-1.5">
                    Начало на кампанията
                  </label>
                  <BgDateInput
                    ariaLabel="Начало на кампанията"
                    value={form.launchDate}
                    onChange={(nextDate) => setForm({ ...form, launchDate: nextDate })}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#5A6577] mb-1.5">
                    Край на кампанията
                  </label>
                  <BgDateInput
                    ariaLabel="Край на кампанията"
                    min={form.launchDate || undefined}
                    value={form.campaignEndDate}
                    onChange={(nextDate) => setForm({ ...form, campaignEndDate: nextDate })}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5 items-end">
                  <div className="min-w-0">
                    <label className="block text-[12px] font-medium text-[#5A6577] mb-1.5 truncate">
                      Бюджет
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={form.budget}
                      onChange={(e) => setForm({ ...form, budget: e.target.value })}
                      placeholder="0.00 €"
                      className="w-full text-xs font-mono tabular-nums bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-2.5 py-2 text-[#132238] placeholder:font-sans placeholder:text-[#8E96A4] focus:outline-none focus:border-[#B8924A]"
                    />
                  </div>

                  <div className="min-w-0">
                    <span className="block text-[12px] font-medium text-[#5A6577] mb-1.5 truncate">
                      Рекламни дни
                    </span>
                    <div className="w-full text-xs font-mono tabular-nums bg-[#FAF8F4] border border-[#EFEAE0] rounded-lg px-2.5 py-2 text-[#132238] whitespace-nowrap truncate">
                      {adDays !== null ? (
                        `${adDays} ${adDays === 1 ? 'ден' : 'дни'}`
                      ) : (
                        <span className="text-[#8E96A4]">—</span>
                      )}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <span className="block text-[12px] font-medium text-[#5A6577] mb-1.5 truncate">
                      Цена / ден
                    </span>
                    <div className="w-full text-xs font-mono tabular-nums bg-[#FAF8F4] border border-[#EFEAE0] rounded-lg px-2.5 py-2 font-medium text-[#8F6D2E] whitespace-nowrap truncate">
                      {dailyCost || <span className="font-normal text-[#8E96A4]">—</span>}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Channels */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-3">
            <label className="block text-xs font-semibold text-[#132238]">
              Комуникационни канали ({form.channels.length}/{CHANNELS_LIST.length})
            </label>
            <div className="flex flex-wrap gap-2">
              {CHANNELS_LIST.map((ch) => {
                const active = form.channels.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#132238] text-white border-[#132238]'
                        : 'bg-[#FAF8F4] text-[#5A6577] border-[#E5DFD3] hover:text-[#132238]'
                    }`}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visualizer, Attachments & Notes */}
          <div className="bg-white border border-[#E5DFD3] rounded-xl p-5 space-y-4">
            {/* Facebook Ad Visualizer Section (directly above OneDrive Files & Folders) */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF8F4] border border-[#E5DFD3] rounded-xl px-3.5 py-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {vizPreviewThumb ? (
                    <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-[#E5DFD3] shrink-0">
                      <img
                        src={vizPreviewThumb}
                        alt="Преглед на рекламата"
                        className="w-full h-full object-cover"
                      />
                      {visualization?.adType === 'feed' && visualization.feedFormat === 'video' && (
                        <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                          <span className="w-5 h-5 rounded-full bg-black/70 border border-white/90 text-white flex items-center justify-center">
                            <Play className="w-2.5 h-2.5 fill-white ml-0.5" />
                          </span>
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="w-9 h-9 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] text-[#1877F2] font-bold text-sm flex items-center justify-center shrink-0">
                      f
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[#132238] truncate">
                        Визуализация на рекламата (Facebook)
                      </span>
                      {hasSavedVisualization && !loadingVisualization && (
                        <span
                          className="w-2 h-2 rounded-full bg-[#1E7A55] shrink-0"
                          title="Има запазена визуализация"
                        />
                      )}
                    </div>
                    <p className="text-[11.5px] text-[#5A6577] truncate mt-0.5">
                      {loadingVisualization
                        ? 'Зареждане на визуализацията...'
                        : hasSavedVisualization
                          ? `${vizSummaryLabel}${!campaign ? ' · ще се запази с кампанията' : ''}`
                          : 'Създайте и запазете Facebook макет към тази кампания'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={loadingVisualization}
                  onClick={() => setVisualizerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {loadingVisualization ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <LayoutTemplate className="w-3.5 h-3.5" />
                  )}
                  <span>Визуализатор</span>
                </button>
              </div>
            </div>

            {/* Microsoft OneDrive Files & Folders Links */}
            <div className="pt-3 border-t border-[#EFEAE0] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#132238]">
                  <FolderOpen className="w-3.5 h-3.5 text-[#8F6D2E]" />
                  <span>Файлове и папки (Microsoft OneDrive)</span>
                  {currentAttachments.length > 0 && (
                    <span className="font-mono tabular-nums text-[11px] font-medium text-[#8F6D2E]">
                      ({currentAttachments.length})
                    </span>
                  )}
                </label>
              </div>

              {currentAttachments.length < 15 && (
                <div className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] gap-2 items-start">
                  <input
                    type="text"
                    maxLength={160}
                    value={draftAttachmentDesc}
                    onChange={(e) => {
                      setAttachmentError(null);
                      setDraftAttachmentDesc(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddAttachment();
                      }
                    }}
                    placeholder="Описание на папка или файл..."
                    aria-label="Описание на прикачения файл или папка"
                    className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                  />
                  <input
                    type="text"
                    inputMode="url"
                    maxLength={1000}
                    value={draftAttachmentUrl}
                    onChange={(e) => {
                      setAttachmentError(null);
                      setDraftAttachmentUrl(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddAttachment();
                      }
                    }}
                    placeholder="Линк в Microsoft OneDrive (https://1drv.ms/...)"
                    aria-label="Връзка към файл или папка в Microsoft OneDrive"
                    className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3 py-2 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                  />
                  <button
                    type="button"
                    onClick={handleAddAttachment}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#132238] bg-[#FAF8F4] hover:bg-[#F3EFE7] border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Добави
                  </button>
                </div>
              )}

              {attachmentError && (
                <p className="text-[12px] text-[#B4343B]">{attachmentError}</p>
              )}

              {currentAttachments.length > 0 && (
                <ul className="space-y-2">
                  {currentAttachments.map((att) => {
                    const isEditing = editingAttachmentId === att.id;
                    if (isEditing) {
                      return (
                        <li
                          key={att.id}
                          className="bg-[#FAF8F4] border border-[#B8924A] rounded-lg p-3 space-y-2.5"
                        >
                          <div className="grid sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-[#5A6577] mb-1">
                                Описание *
                              </label>
                              <input
                                type="text"
                                maxLength={160}
                                value={editAttachmentDesc}
                                onChange={(e) => {
                                  setEditAttachmentError(null);
                                  setEditAttachmentDesc(e.target.value);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveEditAttachment();
                                  }
                                }}
                                placeholder="Описание на папка или файл..."
                                className="w-full text-xs bg-white border border-[#E5DFD3] rounded-lg px-3 py-1.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#5A6577] mb-1">
                                Линк в Microsoft OneDrive *
                              </label>
                              <input
                                type="text"
                                inputMode="url"
                                maxLength={1000}
                                value={editAttachmentUrl}
                                onChange={(e) => {
                                  setEditAttachmentError(null);
                                  setEditAttachmentUrl(e.target.value);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveEditAttachment();
                                  }
                                }}
                                placeholder="https://1drv.ms/..."
                                className="w-full text-xs bg-white border border-[#E5DFD3] rounded-lg px-3 py-1.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-[#5A6577] mb-1">
                              Бележки към линка
                            </label>
                            <textarea
                              rows={2}
                              maxLength={300}
                              value={editAttachmentNotes}
                              onChange={(e) => {
                                setEditAttachmentError(null);
                                setEditAttachmentNotes(e.target.value);
                              }}
                              placeholder="Допълнителни бележки към файла или папката..."
                              className="w-full text-xs bg-white border border-[#E5DFD3] rounded-lg px-3 py-1.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
                            />
                          </div>

                          {editAttachmentError && (
                            <p className="text-[11.5px] text-[#B4343B]">{editAttachmentError}</p>
                          )}

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={handleCancelEditAttachment}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#5A6577] hover:text-[#132238] bg-white border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer"
                            >
                              Отказ
                            </button>
                            <button
                              type="button"
                              onClick={handleSaveEditAttachment}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] rounded-lg transition-colors cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Готово
                            </button>
                          </div>
                        </li>
                      );
                    }

                    const isConfirmingRemove = confirmRemoveAttachmentId === att.id;
                    const hasNotes = Boolean(att.notes && att.notes.trim());

                    return (
                      <li
                        key={att.id}
                        className="bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-xs font-medium text-[#132238] truncate min-w-0 flex-1">
                            {att.description}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isConfirmingRemove ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveAttachment(att.id)}
                                  className="px-2 py-0.5 text-xs font-medium text-[#B4343B] hover:text-[#99282E] hover:bg-[#FDF0F0] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  Потвърди
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveAttachmentId(null)}
                                  className="px-1.5 py-0.5 text-xs font-medium text-[#5A6577] hover:text-[#132238] hover:bg-[#EFEAE0] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  Не
                                </button>
                              </>
                            ) : (
                              <>
                                <a
                                  href={att.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={att.url}
                                  className="inline-flex items-center gap-1 text-xs font-medium text-[#8F6D2E] hover:text-[#132238] transition-colors whitespace-nowrap mr-1"
                                >
                                  <span>Отвори линка</span>
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                </a>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditAttachment(att)}
                                  aria-label={`Редактирай ${att.description}`}
                                  title={
                                    hasNotes
                                      ? `Бележка: ${att.notes} (натиснете за редакция)`
                                      : 'Редактирай линка и бележките'
                                  }
                                  className={`p-1 transition-colors cursor-pointer shrink-0 ${
                                    hasNotes
                                      ? 'text-[#2E7D52] bg-[#EAF6EE] ring-1 ring-[#2E7D52]/60 hover:bg-[#DCF0E3] hover:text-[#236340] rounded-full'
                                      : 'text-[#132238]/75 hover:text-[#132238] hover:bg-[#EFEAE0] rounded-md'
                                  }`}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveAttachmentId(att.id)}
                                  aria-label={`Премахни ${att.description}`}
                                  title="Премахни линка"
                                  className="p-1 text-[#B4343B] hover:text-[#99282E] hover:bg-[#FDF0F0] rounded-md transition-colors cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {att.notes && (
                          <p className="text-[11.5px] text-[#5A6577] mt-1 leading-snug whitespace-pre-wrap">
                            {att.notes}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#132238] mb-1.5">
                Бележки за екипа
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Допълнителни уточнения, партньори, ценови условия..."
                className="w-full text-xs bg-[#FAF8F4] border border-[#E5DFD3] rounded-lg px-3.5 py-2.5 text-[#132238] focus:outline-none focus:border-[#B8924A]"
              />
            </div>
          </div>

          {/* Sticky footer actions inside form */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 pb-4">
            <div>
              {campaign && onDelete && (
                <>
                  {!confirmDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B4343B] hover:bg-[#FDF0F0] rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Изтрий кампанията
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDelete()}
                        disabled={saving}
                        className="px-3 py-2 text-xs font-medium bg-[#B4343B] text-white rounded-lg hover:bg-[#99282E] transition-colors cursor-pointer"
                      >
                        Потвърди изтриване
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-2 text-xs font-medium text-[#5A6577] hover:text-[#132238] cursor-pointer"
                      >
                        Отказ
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 text-xs font-medium text-[#5A6577] hover:text-[#132238] bg-white border border-[#E5DFD3] rounded-lg transition-colors cursor-pointer"
              >
                Отказ
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white bg-[#132238] hover:bg-[#1E3352] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {campaign ? 'Запази промените' : 'Създай кампания'}
              </button>
            </div>
          </div>
        </form>
      </div>

      <FacebookAdVisualizerModal
        open={visualizerOpen}
        campaignContext={visualizerCampaignContext}
        initialVisualization={visualization}
        hasPersistedVisualization={hasSavedVisualization}
        onClose={() => setVisualizerOpen(false)}
        onSave={handleSaveVisualization}
        onDelete={hasSavedVisualization ? handleDeleteVisualization : undefined}
      />
    </div>
  );
}
