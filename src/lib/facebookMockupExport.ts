export type FbAdType = 'feed' | 'story';
export type FbFeedFormat = 'single' | 'carousel' | 'video';
export type FbDeviceMode = 'desktop' | 'mobile';
export type FbAspectRatio = '1:1' | '4:5' | '1.91:1';

export interface FbCarouselCard {
  id: string;
  imageUrl: string | null;
  planNote?: string;
  headline: string;
  description: string;
  ctaLabel: string;
}

export interface FbMockupExportState {
  adType: FbAdType;
  feedFormat: FbFeedFormat;
  device: FbDeviceMode;
  darkMode: boolean;
  showAllCarousel: boolean;
  aspectRatio: FbAspectRatio;
  pageName: string;
  pageAvatarUrl: string | null;
  sponsoredLabel: string;
  primaryText: string;
  websiteDomain: string;
  singleImageUrl: string | null;
  singlePlanNote?: string;
  videoDuration?: string;
  singleHeadline: string;
  singleDescription: string;
  singleCta: string;
  carouselCards: FbCarouselCard[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines?: number
): string[] {
  if (!text.trim()) return [];
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        // Break single overlong words/hashtags/URLs so they never clip outside the card
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of Array.from(word)) {
            if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  if (maxLines && lines.length > maxLines) {
    const sliced = lines.slice(0, maxLines);
    let last = sliced[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
      last = last.slice(0, -1);
    }
    sliced[maxLines - 1] = `${last}…`;
    return sliced;
  }
  return lines;
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawAvatar(
  ctx: CanvasRenderingContext2D,
  avatarImg: HTMLImageElement | null,
  pageName: string,
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();

  if (avatarImg) {
    drawImageCover(ctx, avatarImg, cx - radius, cy - radius, radius * 2, radius * 2);
  } else {
    ctx.fillStyle = '#132238';
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    const initials = pageName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0] || '')
      .join('')
      .toUpperCase() || 'LC';
    ctx.fillStyle = '#DFCFAF';
    ctx.font = `600 ${Math.round(radius * 0.78)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, cy + 1);
  }
  ctx.restore();
}

function drawPlanNoteBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  planNote: string,
  darkSurface: boolean,
  formatLabel?: string,
  offsetY = 0
) {
  const note = planNote.trim();
  if (!note) return;

  const boxPad = Math.min(22, Math.round(w * 0.08));
  const innerW = Math.max(80, w - boxPad * 2 - 24);
  ctx.font = '500 13px "Manrope", system-ui, sans-serif';
  const labelReserve = formatLabel ? 24 : 0;
  const maxLines = Math.max(3, Math.floor((h - 90 - labelReserve) / 18));
  const lines = wrapTextLines(ctx, note, innerW, maxLines);
  const lineH = 18;
  const contentH = 26 + lines.length * lineH + 24;
  const boxW = Math.min(w - boxPad * 2, 360);
  const boxH = Math.min(h - 32 - labelReserve, Math.max(76, contentH));
  const totalBlockH = boxH + labelReserve;
  const bx = x + (w - boxW) / 2;
  const by = y + (h - totalBlockH) / 2 + offsetY;

  drawRoundedRect(ctx, bx, by, boxW, boxH, 12);
  ctx.fillStyle = darkSurface ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.92)';
  ctx.fill();
  ctx.strokeStyle = darkSurface ? 'rgba(223,207,175,0.45)' : '#D9D2C5';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = darkSurface ? '#DFCFAF' : '#8F6D2E';
  ctx.font = '700 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('ПЛАНИРАНЕ', bx + 14, by + 22);

  ctx.fillStyle = darkSurface ? '#FFFFFF' : '#132238';
  ctx.font = '500 13px "Manrope", system-ui, sans-serif';
  let ty = by + 42;
  for (const line of lines) {
    if (ty > by + boxH - 10) break;
    if (line) {
      ctx.fillText(line, bx + 14, ty);
    }
    ty += lineH;
  }

  if (formatLabel) {
    ctx.fillStyle = darkSurface ? 'rgba(255,255,255,0.72)' : '#5A6577';
    ctx.font = '500 11.5px "Manrope", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(formatLabel, x + w / 2, by + boxH + 18);
  }
}

export async function exportFacebookMockupPng(state: FbMockupExportState): Promise<void> {
  const scale = 2;
  const avatarImg = await loadImage(state.pageAvatarUrl || '/assets/landmark-logo.png');

  if (state.adType === 'story') {
    const w = 360;
    const h = 640;
    const pad = 20;
    const canvas = document.createElement('canvas');
    canvas.width = (w + pad * 2) * scale;
    canvas.height = (h + pad * 2) * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(scale, scale);
    ctx.fillStyle = state.darkMode ? '#18191A' : '#F0F2F5';
    ctx.fillRect(0, 0, w + pad * 2, h + pad * 2);

    ctx.save();
    drawRoundedRect(ctx, pad, pad, w, h, 20);
    ctx.clip();

    const storyImg = state.singleImageUrl ? await loadImage(state.singleImageUrl) : null;
    if (storyImg) {
      drawImageCover(ctx, storyImg, pad, pad, w, h);
    } else {
      const grad = ctx.createLinearGradient(pad, pad, pad + w, pad + h);
      grad.addColorStop(0, '#132238');
      grad.addColorStop(1, '#263D5E');
      ctx.fillStyle = grad;
      ctx.fillRect(pad, pad, w, h);
      if (state.singlePlanNote?.trim()) {
        drawPlanNoteBox(
          ctx,
          pad,
          pad + 84,
          w,
          h - 220,
          state.singlePlanNote,
          true,
          'Story (9:16) · 1080 × 1920 px'
        );
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.font = '500 14px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Визия за Facebook Story (9:16)', pad + w / 2, pad + h / 2);
      }
    }

    // Top scrim
    const topScrim = ctx.createLinearGradient(0, pad, 0, pad + 110);
    topScrim.addColorStop(0, 'rgba(0,0,0,0.62)');
    topScrim.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(pad, pad, w, 110);

    // Bottom scrim + full caption (scales smoothly to fit full Story text)
    ctx.font = '500 13px "Manrope", system-ui, sans-serif';
    const captionLines = state.primaryText.trim()
      ? wrapTextLines(ctx, state.primaryText.trim(), w - 40)
      : [];
    const captionLineH = 18;
    const captionBlockH = captionLines.length * captionLineH;
    const botScrimH = Math.min(h - 90, Math.max(190, captionBlockH + 110));

    const botScrim = ctx.createLinearGradient(0, pad + h - botScrimH, 0, pad + h);
    botScrim.addColorStop(0, 'rgba(0,0,0,0)');
    botScrim.addColorStop(0.35, 'rgba(0,0,0,0.52)');
    botScrim.addColorStop(1, 'rgba(0,0,0,0.82)');
    ctx.fillStyle = botScrim;
    ctx.fillRect(pad, pad + h - botScrimH, w, botScrimH);

    // Progress bar
    drawRoundedRect(ctx, pad + 12, pad + 12, w - 24, 3, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.fill();

    // Header
    drawAvatar(ctx, avatarImg, state.pageName, pad + 32, pad + 44, 18);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 13px "Manrope", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(state.pageName || 'Landmark Creek Hotel & Wellness', pad + 58, pad + 41);
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '400 11px "Manrope", system-ui, sans-serif';
    ctx.fillText(state.sponsoredLabel || 'Спонсорирано', pad + 58, pad + 56);

    // Full caption
    if (captionLines.length > 0) {
      ctx.font = '500 13px "Manrope", system-ui, sans-serif';
      const hasStoryCta = Boolean(state.singleCta && state.singleCta !== 'Без бутон');
      const bottomBaseline = pad + h - (hasStoryCta ? 74 : 28);
      let cy = Math.max(pad + 92, bottomBaseline - (captionLines.length - 1) * captionLineH);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      for (const line of captionLines) {
        if (line) {
          ctx.fillText(line, pad + w / 2, cy);
        }
        cy += captionLineH;
      }
    }

    // Story CTA Pill
    if (state.singleCta && state.singleCta !== 'Без бутон') {
      ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
      const ctaText = state.singleCta;
      const ctaW = Math.min(w - 64, Math.max(136, ctx.measureText(ctaText).width + 44));
      const ctaH = 38;
      const ctaX = pad + (w - ctaW) / 2;
      const ctaY = pad + h - 56;
      drawRoundedRect(ctx, ctaX, ctaY, ctaW, ctaH, 19);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.fillStyle = '#1C1E21';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ctaText, pad + w / 2, ctaY + ctaH / 2 + 0.5);
    }

    ctx.restore();
    triggerPngDownload(canvas, 'facebook-story-mockup.png');
    return;
  }

  // NEWS FEED (Single Image or Carousel)
  const cardWidth = state.device === 'mobile' ? 360 : 500;
  const outerPad = 24;
  const innerPad = 16;

  // Measure full primary text height using temporary context (no line truncation)
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return;
  mctx.font = '400 14px "Manrope", system-ui, sans-serif';
  const primaryLineHeight = 20;
  const primaryLines = wrapTextLines(mctx, state.primaryText.trim(), cardWidth - innerPad * 2);
  const primaryTextHeight =
    primaryLines.length > 0 ? primaryLines.length * primaryLineHeight + 14 : 6;

  const headerHeight = 64;
  const reactionsHeight = 40;
  const actionsHeight = 42;

  let mediaBlockHeight = 0;
  let totalCanvasWidth = cardWidth + outerPad * 2;

  const carouselCardW = state.device === 'mobile' ? 236 : 284;
  const carouselGap = 12;

  // Pre-measure Single Image footer lines so full headline & description always fit
  const singleHasCta = Boolean(state.singleCta && state.singleCta !== 'Без бутон');
  let singleCtaW = 0;
  if (singleHasCta) {
    mctx.font = '600 13px "Manrope", system-ui, sans-serif';
    singleCtaW = Math.min(148, Math.max(88, mctx.measureText(state.singleCta).width + 26));
  }
  const singleTextMaxW = cardWidth - innerPad * 2 - (singleHasCta ? singleCtaW + 14 : 0);
  mctx.font = '700 15px "Manrope", system-ui, sans-serif';
  const singleHeadlineLines = wrapTextLines(
    mctx,
    state.singleHeadline || 'Заглавие на рекламата',
    singleTextMaxW
  );
  mctx.font = '400 13px "Manrope", system-ui, sans-serif';
  const singleDescLines = state.singleDescription.trim()
    ? wrapTextLines(mctx, state.singleDescription.trim(), singleTextMaxW)
    : [];
  const singleLinkBarH = Math.max(
    76,
    28 + singleHeadlineLines.length * 20 + (singleDescLines.length > 0 ? 4 + singleDescLines.length * 17 : 0) + 12
  );

  // Pre-measure Carousel cards so full headline & description always fit
  const cardsToDraw =
    state.feedFormat === 'carousel'
      ? state.showAllCarousel
        ? state.carouselCards
        : state.carouselCards.slice(0, 2)
      : [];
  const measuredCarouselCards = cardsToDraw.map((card) => {
    const hasCta = Boolean(card.ctaLabel && card.ctaLabel !== 'Без бутон');
    let cW = 0;
    if (hasCta) {
      mctx.font = '600 12px "Manrope", system-ui, sans-serif';
      cW = Math.min(118, Math.max(76, mctx.measureText(card.ctaLabel).width + 20));
    }
    const maxTextW = carouselCardW - 24 - (hasCta ? cW + 10 : 0);
    mctx.font = '700 13.5px "Manrope", system-ui, sans-serif';
    const hlLines = wrapTextLines(mctx, card.headline || 'Заглавие', maxTextW);
    mctx.font = '400 12px "Manrope", system-ui, sans-serif';
    const descLines = card.description.trim()
      ? wrapTextLines(mctx, card.description.trim(), maxTextW)
      : [];
    const neededH = Math.max(
      82,
      14 + hlLines.length * 17 + (descLines.length > 0 ? 4 + descLines.length * 15 : 0) + 12
    );
    return { card, hasCta, cW, hlLines, descLines, neededH };
  });
  const carouselFooterH =
    measuredCarouselCards.length > 0
      ? Math.max(82, ...measuredCarouselCards.map((m) => m.neededH))
      : 82;

  if (state.feedFormat === 'single' || state.feedFormat === 'video') {
    const ratioNum =
      state.aspectRatio === '4:5' ? 0.8 : state.aspectRatio === '1.91:1' ? 1.91 : 1;
    const imgH = Math.round(cardWidth / ratioNum);
    mediaBlockHeight = imgH + singleLinkBarH;
  } else {
    mediaBlockHeight = carouselCardW + carouselFooterH + 12;
    if (state.showAllCarousel && state.carouselCards.length > 1) {
      const stripWidth =
        innerPad * 2 +
        state.carouselCards.length * carouselCardW +
        (state.carouselCards.length - 1) * carouselGap;
      totalCanvasWidth = Math.max(cardWidth, stripWidth) + outerPad * 2;
    }
  }

  const cardHeight =
    headerHeight + primaryTextHeight + mediaBlockHeight + reactionsHeight + actionsHeight;
  const totalCanvasHeight = cardHeight + outerPad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = totalCanvasWidth * scale;
  canvas.height = totalCanvasHeight * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);

  const bgCanvas = state.darkMode ? '#18191A' : '#F0F2F5';
  const bgCard = state.darkMode ? '#242526' : '#FFFFFF';
  const bgSubtle = state.darkMode ? '#3A3B3C' : '#F0F2F5';
  const borderCol = state.darkMode ? '#3E4042' : '#DADDE1';
  const textMain = state.darkMode ? '#E4E6EB' : '#050505';
  const textMuted = state.darkMode ? '#B0B3B8' : '#65676B';
  const ctaBg = state.darkMode ? '#4E4F50' : '#E4E6EB';

  ctx.fillStyle = bgCanvas;
  ctx.fillRect(0, 0, totalCanvasWidth, totalCanvasHeight);

  const cardX = outerPad;
  const cardY = outerPad;

  // Main Facebook card container
  drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 10);
  ctx.fillStyle = bgCard;
  ctx.fill();
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 1;
  ctx.stroke();

  // Header
  drawAvatar(ctx, avatarImg, state.pageName, cardX + innerPad + 20, cardY + 32, 20);
  ctx.fillStyle = textMain;
  ctx.font = '600 14px "Manrope", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(
    state.pageName || 'Landmark Creek Hotel & Wellness',
    cardX + innerPad + 50,
    cardY + 29
  );
  ctx.fillStyle = textMuted;
  ctx.font = '400 12px "Manrope", system-ui, sans-serif';
  ctx.fillText(
    `${state.sponsoredLabel || 'Спонсорирано'} · 🌐`,
    cardX + innerPad + 50,
    cardY + 46
  );

  // Full Primary text (zero truncation)
  let cursorY = cardY + headerHeight;
  if (primaryLines.length > 0) {
    ctx.fillStyle = textMain;
    ctx.font = '400 14px "Manrope", system-ui, sans-serif';
    for (const line of primaryLines) {
      if (line) {
        ctx.fillText(line, cardX + innerPad, cursorY + 14);
      }
      cursorY += primaryLineHeight;
    }
    cursorY += 14;
  } else {
    cursorY += 6;
  }

  // Media section
  if (state.feedFormat === 'single' || state.feedFormat === 'video') {
    const ratioNum =
      state.aspectRatio === '4:5' ? 0.8 : state.aspectRatio === '1.91:1' ? 1.91 : 1;
    const imgH = Math.round(cardWidth / ratioNum);
    const singleImg = state.singleImageUrl ? await loadImage(state.singleImageUrl) : null;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cardX + 1, cursorY, cardWidth - 2, imgH);
    ctx.clip();
    if (singleImg) {
      drawImageCover(ctx, singleImg, cardX, cursorY, cardWidth, imgH);
    } else {
      ctx.fillStyle = state.darkMode ? '#1C1E21' : state.feedFormat === 'video' ? '#132238' : '#E7ECF3';
      ctx.fillRect(cardX, cursorY, cardWidth, imgH);
      if (state.singlePlanNote?.trim()) {
        drawPlanNoteBox(
          ctx,
          cardX,
          cursorY,
          cardWidth,
          imgH,
          state.singlePlanNote,
          state.darkMode || state.feedFormat === 'video',
          state.feedFormat === 'video'
            ? `MP4, MOV или WebM · Формат ${state.aspectRatio}`
            : `PNG, JPG или WebP · Формат ${state.aspectRatio}`
        );
      } else {
        ctx.fillStyle = state.feedFormat === 'video' ? 'rgba(255,255,255,0.65)' : textMuted;
        ctx.font = '500 14px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          state.feedFormat === 'video'
            ? `Видео реклама · Формат ${state.aspectRatio}`
            : `Рекламна визия · Формат ${state.aspectRatio}`,
          cardX + cardWidth / 2,
          cursorY + imgH / 2 + (state.feedFormat === 'video' ? 46 : 0)
        );
      }
    }

    if (state.feedFormat === 'video' && (singleImg || !state.singlePlanNote?.trim())) {
      const centerX = cardX + cardWidth / 2;
      const centerY = cursorY + imgH / 2;
      const playRadius = 32;

      ctx.beginPath();
      ctx.arc(centerX, centerY, playRadius, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(centerX - 8, centerY - 13);
      ctx.lineTo(centerX - 8, centerY + 13);
      ctx.lineTo(centerX + 14, centerY);
      ctx.closePath();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      const durationText = (state.videoDuration || '').trim();
      if (durationText) {
        ctx.font = '600 12px "Manrope", system-ui, sans-serif';
        const pillW = Math.max(42, ctx.measureText(durationText).width + 16);
        const pillH = 22;
        const pillX = cardX + cardWidth - pillW - 12;
        const pillY = cursorY + imgH - pillH - 12;
        drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(durationText, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
      }
    }

    ctx.restore();
    cursorY += imgH;

    // Link footer bar (expands cleanly for full headline & description)
    const linkBarH = singleLinkBarH;
    ctx.fillStyle = bgSubtle;
    ctx.fillRect(cardX + 1, cursorY, cardWidth - 2, linkBarH);

    if (singleHasCta) {
      ctx.font = '600 13px "Manrope", system-ui, sans-serif';
      drawRoundedRect(
        ctx,
        cardX + cardWidth - innerPad - singleCtaW,
        cursorY + (linkBarH - 34) / 2,
        singleCtaW,
        34,
        6
      );
      ctx.fillStyle = ctaBg;
      ctx.fill();
      ctx.fillStyle = textMain;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        state.singleCta,
        cardX + cardWidth - innerPad - singleCtaW / 2,
        cursorY + linkBarH / 2 + 0.5
      );
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = textMuted;
    ctx.font = '500 11px "Manrope", system-ui, sans-serif';
    ctx.fillText((state.websiteDomain || 'LANDMARKHOTEL.BG').toUpperCase(), cardX + innerPad, cursorY + 21);

    let footerTextY = cursorY + 41;
    ctx.fillStyle = textMain;
    ctx.font = '700 15px "Manrope", system-ui, sans-serif';
    for (const hlLine of singleHeadlineLines) {
      ctx.fillText(hlLine, cardX + innerPad, footerTextY);
      footerTextY += 20;
    }

    if (singleDescLines.length > 0) {
      footerTextY += 1;
      ctx.fillStyle = textMuted;
      ctx.font = '400 13px "Manrope", system-ui, sans-serif';
      for (const descLine of singleDescLines) {
        ctx.fillText(descLine, cardX + innerPad, footerTextY);
        footerTextY += 17;
      }
    }

    cursorY += linkBarH;
  } else {
    // Carousel cards
    const loadedImgs = await Promise.all(
      cardsToDraw.map((c) => (c.imageUrl ? loadImage(c.imageUrl) : Promise.resolve(null)))
    );

    ctx.save();
    if (!state.showAllCarousel) {
      ctx.beginPath();
      ctx.rect(cardX + 1, cursorY, cardWidth - 2, mediaBlockHeight);
      ctx.clip();
    }

    measuredCarouselCards.forEach(({ card, hasCta, cW, hlLines, descLines }, idx) => {
      const cx = cardX + innerPad + idx * (carouselCardW + carouselGap);
      const cy = cursorY;
      const ch = carouselCardW + carouselFooterH;

      drawRoundedRect(ctx, cx, cy, carouselCardW, ch, 10);
      ctx.fillStyle = bgCard;
      ctx.fill();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Card image (clipped top rounded)
      ctx.save();
      drawRoundedRect(ctx, cx, cy, carouselCardW, ch, 10);
      ctx.clip();
      const img = loadedImgs[idx];
      if (img) {
        drawImageCover(ctx, img, cx, cy, carouselCardW, carouselCardW);
      } else {
        ctx.fillStyle = state.darkMode ? '#1C1E21' : '#E7ECF3';
        ctx.fillRect(cx, cy, carouselCardW, carouselCardW);
        if (card.planNote?.trim()) {
          drawPlanNoteBox(
            ctx,
            cx,
            cy,
            carouselCardW,
            carouselCardW,
            card.planNote,
            state.darkMode,
            `Карта ${idx + 1} · Формат 1:1`
          );
        } else {
          ctx.fillStyle = textMuted;
          ctx.font = '500 13px "Manrope", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`Карта ${idx + 1} · Формат 1:1`, cx + carouselCardW / 2, cy + carouselCardW / 2);
        }
      }

      // Card footer
      const fy = cy + carouselCardW;
      ctx.fillStyle = bgSubtle;
      ctx.fillRect(cx, fy, carouselCardW, carouselFooterH);

      if (hasCta) {
        ctx.font = '600 12px "Manrope", system-ui, sans-serif';
        drawRoundedRect(ctx, cx + carouselCardW - 12 - cW, fy + (carouselFooterH - 32) / 2, cW, 32, 6);
        ctx.fillStyle = ctaBg;
        ctx.fill();
        ctx.fillStyle = textMain;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(card.ctaLabel, cx + carouselCardW - 12 - cW / 2, fy + carouselFooterH / 2 + 0.5);
      }

      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = textMain;
      ctx.font = '700 13.5px "Manrope", system-ui, sans-serif';
      let ty = fy + 24;
      for (const l of hlLines) {
        ctx.fillText(l, cx + 12, ty);
        ty += 17;
      }

      if (descLines.length > 0) {
        ty += 2;
        ctx.fillStyle = textMuted;
        ctx.font = '400 12px "Manrope", system-ui, sans-serif';
        for (const dLine of descLines) {
          ctx.fillText(dLine, cx + 12, ty);
          ty += 15;
        }
      }

      ctx.restore();
    });

    ctx.restore();
    cursorY += mediaBlockHeight;
  }

  // Reactions bar
  ctx.fillStyle = '#1877F2';
  ctx.beginPath();
  ctx.arc(cardX + innerPad + 9, cursorY + 20, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('👍', cardX + innerPad + 9, cursorY + 20.5);

  ctx.fillStyle = textMuted;
  ctx.font = '400 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(state.likesCount), cardX + innerPad + 24, cursorY + 20);

  ctx.textAlign = 'right';
  const rightMeta = [
    state.commentsCount > 0 ? `${state.commentsCount} коментара` : '',
    state.sharesCount > 0 ? `${state.sharesCount} споделяния` : '',
  ]
    .filter(Boolean)
    .join('   ');
  if (rightMeta) {
    ctx.fillText(rightMeta, cardX + cardWidth - innerPad, cursorY + 20);
  }
  cursorY += reactionsHeight;

  // Divider + Action Row
  ctx.strokeStyle = borderCol;
  ctx.beginPath();
  ctx.moveTo(cardX + innerPad, cursorY);
  ctx.lineTo(cardX + cardWidth - innerPad, cursorY);
  ctx.stroke();

  const actions = ['Харесване', 'Коментар', 'Споделяне'];
  ctx.fillStyle = textMuted;
  ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const colW = (cardWidth - innerPad * 2) / 3;
  actions.forEach((label, i) => {
    ctx.fillText(label, cardX + innerPad + colW * i + colW / 2, cursorY + actionsHeight / 2);
  });

  triggerPngDownload(
    canvas,
    state.feedFormat === 'carousel'
      ? 'facebook-carousel-ad-mockup.png'
      : state.feedFormat === 'video'
        ? 'facebook-video-ad-mockup.png'
        : 'facebook-single-ad-mockup.png'
  );
}

function triggerPngDownload(canvas: HTMLCanvasElement, filename: string) {
  const url = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
