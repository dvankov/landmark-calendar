import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

interface GenerateGoalPayload {
  title?: unknown;
  goal?: unknown;
  department?: unknown;
  owner?: unknown;
  target?: unknown;
  audience?: unknown;
  eventDate?: unknown;
  eventEndDate?: unknown;
  launchDate?: unknown;
  campaignEndDate?: unknown;
  recurringYearly?: unknown;
  budget?: unknown;
  adDays?: unknown;
  dailyCost?: unknown;
  channels?: unknown;
  contentFormats?: unknown;
  notes?: unknown;
  currentGoal?: unknown;
  adType?: unknown;
  feedFormat?: unknown;
  headline?: unknown;
  description?: unknown;
  ctaLabel?: unknown;
  currentPrimaryText?: unknown;
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function formatBgDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

function formatPeriod(start: string, end: string): string {
  if (!start) return '';
  const s = formatBgDate(start);
  if (!end || end === start) return s;
  return `${s} – ${formatBgDate(end)}`;
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getErrorStatus(err: unknown): number {
  return typeof err === 'object' && err !== null && 'status' in err
    ? Number((err as { status?: unknown }).status)
    : 0;
}

function isQuotaError(err: unknown): boolean {
  const status = getErrorStatus(err);
  const message = err instanceof Error ? err.message : String(err);
  return status === 429 || /RESOURCE_EXHAUSTED/i.test(message);
}

async function generateWithRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 2,
  retryOnQuota = false
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = getErrorStatus(err);
      const isTransient =
        status === 500 ||
        status === 502 ||
        status === 503 ||
        status === 504 ||
        (retryOnQuota && isQuotaError(err));
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = isQuotaError(err) ? 1000 * Math.pow(2, attempt) : 400 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

async function generateTextWithFallback(
  ai: GoogleGenAI,
  prompt: string,
  systemInstruction: string
) {
  try {
    return await generateWithRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction,
        },
      })
    );
  } catch (err: unknown) {
    if (!isQuotaError(err)) {
      throw err;
    }
    return await generateWithRetry(
      () =>
        ai.models.generateContent({
          model: 'gemini-3.1-flash-lite',
          contents: prompt,
          config: {
            systemInstruction,
          },
        }),
      1,
      true
    );
  }
}

function buildCampaignGoalPrompt(payload: GenerateGoalPayload): {
  prompt: string;
  hasContext: boolean;
} {
  const title = cleanText(payload.title, 200);
  const department = cleanText(payload.department, 100);
  const owner = cleanText(payload.owner, 100);
  const target = cleanText(payload.target, 80);
  const audience = cleanText(payload.audience, 100);
  const eventDate = cleanText(payload.eventDate, 20);
  const eventEndDate = cleanText(payload.eventEndDate, 20);
  const launchDate = cleanText(payload.launchDate, 20);
  const campaignEndDate = cleanText(payload.campaignEndDate, 20);
  const recurringYearly = Boolean(payload.recurringYearly);
  const budget = cleanText(payload.budget, 60);
  const adDays =
    typeof payload.adDays === 'number' && Number.isFinite(payload.adDays) && payload.adDays > 0
      ? Math.round(payload.adDays)
      : null;
  const dailyCost = cleanText(payload.dailyCost, 40);
  const channels = Array.isArray(payload.channels)
    ? payload.channels
        .filter((c): c is string => typeof c === 'string')
        .map((c) => c.trim().slice(0, 50))
        .filter(Boolean)
        .slice(0, 12)
    : [];
  const contentFormats = cleanText(payload.contentFormats, 1000);
  const notes = cleanText(payload.notes, 1000);
  const currentGoal = cleanText(payload.currentGoal, 600);

  const lines: string[] = [];
  if (title) lines.push(`Кампания / Празник / Събитие: ${title}`);
  if (target) lines.push(`Обект: ${target}`);
  if (audience) lines.push(`Целева аудитория: ${audience}`);
  if (department) lines.push(`Отдел / Екип: ${department}`);
  if (owner) lines.push(`Отговорник: ${owner}`);

  const eventPeriod = formatPeriod(eventDate, eventEndDate);
  if (eventPeriod) {
    lines.push(
      `Период на събитието: ${eventPeriod}${recurringYearly ? ' (повтаря се всяка година)' : ''}`
    );
  }

  const campaignPeriod = formatPeriod(launchDate, campaignEndDate);
  if (campaignPeriod) {
    lines.push(
      `Период на рекламната кампания: ${campaignPeriod}${adDays ? ` (${adDays} ${adDays === 1 ? 'ден' : 'дни'})` : ''}`
    );
  }

  if (budget) {
    lines.push(`Бюджет: ${budget}${dailyCost ? ` (${dailyCost} на ден)` : ''}`);
  }
  if (channels.length > 0) {
    lines.push(`Комуникационни канали: ${channels.join(', ')}`);
  }
  if (contentFormats) {
    lines.push(`Съдържание и формати: ${contentFormats}`);
  }
  if (notes) {
    lines.push(`Бележки за екипа: ${notes}`);
  }
  if (currentGoal) {
    lines.push(`Текущо написана цел (подобри или преформулирай по-конкретно): ${currentGoal}`);
  }

  const hasCoreContext = Boolean(
    title || target || audience || eventPeriod || campaignPeriod || contentFormats || notes
  );

  return {
    hasContext: hasCoreContext,
    prompt: `Попълнени данни за кампанията:\n${lines.join('\n')}\n\nНапиши целта на кампанията.`,
  };
}

function buildAdCopyPrompt(payload: GenerateGoalPayload): {
  prompt: string;
  hasContext: boolean;
  isStory: boolean;
} {
  const title = cleanText(payload.title, 200);
  const goal = cleanText(payload.goal, 600);
  const target = cleanText(payload.target, 80);
  const audience = cleanText(payload.audience, 100);
  const department = cleanText(payload.department, 100);
  const eventDate = cleanText(payload.eventDate, 20);
  const eventEndDate = cleanText(payload.eventEndDate, 20);
  const launchDate = cleanText(payload.launchDate, 20);
  const campaignEndDate = cleanText(payload.campaignEndDate, 20);
  const channels = Array.isArray(payload.channels)
    ? payload.channels
        .filter((c): c is string => typeof c === 'string')
        .map((c) => c.trim().slice(0, 50))
        .filter(Boolean)
        .slice(0, 12)
    : [];
  const notes = cleanText(payload.notes, 1000);
  const existingCopy = cleanText(payload.contentFormats, 1000);
  const adType = payload.adType === 'story' ? 'story' : 'feed';
  const feedFormat =
    payload.feedFormat === 'carousel'
      ? 'carousel'
      : payload.feedFormat === 'video'
        ? 'video'
        : 'single';
  const headline = cleanText(payload.headline, 160);
  const description = cleanText(payload.description, 260);
  const ctaLabel = cleanText(payload.ctaLabel, 60);
  const currentPrimaryText = cleanText(payload.currentPrimaryText, 1200);

  const lines: string[] = [];
  if (title) lines.push(`Заглавие на кампанията: ${title}`);
  if (goal) lines.push(`Цел на кампанията: ${goal}`);
  if (target) lines.push(`Обект: ${target}`);
  if (audience) lines.push(`Целева аудитория: ${audience}`);
  if (department) lines.push(`Отдел: ${department}`);

  const eventPeriod = formatPeriod(eventDate, eventEndDate);
  if (eventPeriod) {
    lines.push(`Дати на събитието / предложението: ${eventPeriod}`);
  }

  const campaignPeriod = formatPeriod(launchDate, campaignEndDate);
  if (campaignPeriod) {
    lines.push(`Период на активна реклама: ${campaignPeriod}`);
  }

  if (channels.length > 0) {
    lines.push(`Избрани канали: ${channels.join(', ')}`);
  }
  if (notes) {
    lines.push(`Бележки и акценти: ${notes}`);
  }
  if (headline && headline !== title) {
    lines.push(`Заглавие в рекламата (Headline): ${headline}`);
  }
  if (description && description !== goal) {
    lines.push(`Описание под визията: ${description}`);
  }
  if (ctaLabel && ctaLabel !== 'Без бутон') {
    lines.push(`Бутон за действие (CTA): ${ctaLabel}`);
  }
  lines.push(
    `Формат на Facebook рекламата: ${
      adType === 'story'
        ? 'Facebook Story (9:16)'
        : feedFormat === 'carousel'
          ? 'Facebook News Feed — Карусел'
          : feedFormat === 'video'
            ? 'Facebook News Feed — Видео'
            : 'Facebook News Feed — Една снимка'
    }`
  );
  if (existingCopy) {
    lines.push(`Допълнително съдържание: ${existingCopy}`);
  }
  if (currentPrimaryText) {
    lines.push(`Текущ основен текст (създай свеж, по-силен вариант): ${currentPrimaryText}`);
  }

  const hasCoreContext = Boolean(
    title || goal || target || audience || eventPeriod || campaignPeriod || notes || headline
  );

  return {
    hasContext: hasCoreContext,
    isStory: adType === 'story',
    prompt: `Данни за кампанията:\n${lines.join('\n')}\n\nНапиши готов Основен текст (Primary Text) за тази Facebook реклама.`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/campaigns/generate-goal', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as GenerateGoalPayload;
    const { prompt, hasContext } = buildCampaignGoalPrompt(body);

    if (!hasContext) {
      res.status(400).json({
        error:
          'Моля, попълнете поне заглавие, обект, аудитория или бележки, за да формулираме цел на кампанията.',
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Липсва конфигуриран Gemini API ключ. Проверете настройките в Settings > Secrets.',
      });
      return;
    }

    try {
      const systemInstruction = [
        'Ти си старши маркетинг директор на Landmark Creek Hotel & Wellness в Пловдив (хотел, ресторант, уелнес/СПА център и бизнес/корпоративни събития).',
        'Задачата ти е на база подадените попълнени полета да формулираш ясна, конкретна и измерима „Цел на кампанията“ на професионален български език.',
        'Правила за отговора:',
        '- Пиши само крайния текст на целта: без заглавие, без „Цел:“, без кавички, без списъци и без Markdown форматиране.',
        '- Дължина: 1 до 2 стегнати изречения (максимум 450 символа).',
        '- Фокусирай се върху конкретния бизнес резултат (напр. увеличаване на директните резервации, запълване на капацитета, привличане на корпоративни запитвания, продажба на пакети/ваучери, посещаемост в ресторанта или СПА центъра).',
        '- Използвай естествено само подадените данни (обект, целева аудитория, повод/период, канали, бюджет, формати) и не измисляй числа, отстъпки или дати, които липсват.',
      ].join('\n');

      const response = await generateTextWithFallback(ai, prompt, systemInstruction);

      const goal = (response.text ?? '')
        .replace(/^["„“'«»]+|["„“'«»]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 600);

      if (!goal) {
        res.status(502).json({
          error: 'Не успяхме да генерираме цел на кампанията. Моля, опитайте отново.',
        });
        return;
      }

      res.json({ goal });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 500;
      const message = err instanceof Error ? err.message : String(err);

      if (status === 400 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
        res.status(status === 403 ? 403 : 400).json({
          error:
            'Невалиден или непозволен Gemini API ключ. Проверете ключа в Settings > Secrets.',
        });
        return;
      }

      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
        res.status(429).json({
          error:
            'Достигнат е лимитът за заявки към AI услугата. Опитайте след малко или проверете квотата в Settings > Secrets.',
        });
        return;
      }

      console.error('Error generating campaign goal:', err);
      res.status(500).json({
        error: 'Възникна грешка при генерирането на целта. Моля, опитайте отново.',
      });
    }
  });

  app.post('/api/campaigns/generate-ad-copy', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as GenerateGoalPayload;
    const { prompt, hasContext, isStory } = buildAdCopyPrompt(body);

    if (!hasContext) {
      res.status(400).json({
        error:
          'Моля, попълнете поне заглавие, цел, обект, аудитория или бележки в кампанията, за да генерираме основен текст.',
      });
      return;
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Липсва конфигуриран Gemini API ключ. Проверете настройките в Settings > Secrets.',
      });
      return;
    }

    try {
      const systemInstruction = isStory
        ? [
            'Ти си опитен копирайтър за Facebook реклами на Landmark Creek Hotel & Wellness в Пловдив (елегантен хотел край Гребната база, ресторант, СПА и уелнес център, корпоративни и лични събития).',
            'Задачата ти е на база подадените данни да напишеш кратък, въздействащ текст за Facebook Story на естествен, модерен български език.',
            'Правила:',
            '- 1 до 2 кратки, запомнящи се изречения (между 80 и 180 символа), подходящи за показване върху вертикална Story визия.',
            '- Може да включиш 1–2 стилни емоджита, без хаштагове.',
            '- Пиши само чист текст без Markdown форматиране (без **, без ##), без кавички и без етикети.',
            '- Никога не измисляй цени, проценти отстъпки, телефони, линкове или дати, които липсват в подадените данни.',
          ].join('\n')
        : [
            'Ти си опитен копирайтър за Facebook реклами на Landmark Creek Hotel & Wellness в Пловдив (елегантен хотел край Гребната база, ресторант, СПА и уелнес център, корпоративни и лични събития).',
            'Задачата ти е на база подадените данни да напишеш готов за публикуване, въздействащ Основен текст (Primary Text) за Facebook реклама на естествен, модерен български език.',
            'Структура и стил:',
            '- Започни със силен, кратък първи ред (hook), който спира скролването.',
            '- Продължи с 2–3 кратки, ясни абзаца или акцента с умерени, стилни емоджита, подчертаващи ползата и преживяването за конкретната целева аудитория и обект.',
            '- Завърши с ясен призив за действие (CTA), съобразен с подадения бутон за действие (ако има такъв), и 3–4 релевантни хаштага (включи #LandmarkCreek и #Пловдив).',
            '- Пиши само чист текст готов за директно публикуване — без Markdown форматиране (без **, без ##), без обяснения преди или след текста и без етикети като „Заглавие:“ или „Текст:“.',
            '- Дължина: стегнат и четим, между 300 и 780 символа (задължително под 950 символа).',
            '- Никога не измисляй цени, проценти отстъпки, телефони, линкове или дати, които не са подадени в данните.',
          ].join('\n');

      const response = await generateTextWithFallback(ai, prompt, systemInstruction);

      const adCopy = (response.text ?? '')
        .replace(/\*\*/g, '')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/^["„“'«»]+|["„“'«»]+$/g, '')
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, 1200);

      if (!adCopy) {
        res.status(502).json({
          error: 'Не успяхме да генерираме рекламен текст. Моля, опитайте отново.',
        });
        return;
      }

      res.json({ adCopy });
    } catch (err: unknown) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 500;
      const message = err instanceof Error ? err.message : String(err);

      if (status === 400 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)) {
        res.status(status === 403 ? 403 : 400).json({
          error:
            'Невалиден или непозволен Gemini API ключ. Проверете ключа в Settings > Secrets.',
        });
        return;
      }

      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
        res.status(429).json({
          error:
            'Достигнат е лимитът за заявки към AI услугата. Опитайте след малко или проверете квотата в Settings > Secrets.',
        });
        return;
      }

      console.error('Error generating campaign ad copy:', err);
      res.status(500).json({
        error: 'Възникна грешка при генерирането на рекламния текст. Моля, опитайте отново.',
      });
    }
  });

  if (IS_PRODUCTION) {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Landmark Calendar server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
