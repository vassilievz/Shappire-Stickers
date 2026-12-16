import { WHATSAPP_LIMITS } from '@/config/whatsapp';
import { createSurface, disposeCanvas } from '@/services/imaging/canvas';
import type { StageTransform } from '../hooks/useGestureTransform';
import type {
  CreatorOverlay,
  CreatorStroke,
  StickerShapeMask,
} from '../state/creatorStore';

export interface CompositeRenderOptions {
  size?: number;
  transform: StageTransform;
  shapeMask: StickerShapeMask;
  whiteOutline: boolean;
  overlays: readonly CreatorOverlay[];
  strokes: readonly CreatorStroke[];
}

function applyShapeClip(ctx: CanvasRenderingContext2D, size: number, mask: StickerShapeMask): void {
  if (mask === 'none') return;
  const pad = Math.round(size * 0.04);
  const inner = size - pad * 2;
  const cx = size / 2;
  const cy = size / 2;
  const r = inner / 2;

  ctx.beginPath();
  if (mask === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (mask === 'rounded') {
    const radius = inner * 0.22;
    ctx.roundRect(pad, pad, inner, inner, radius);
  } else if (mask === 'hexagon') {
    for (let i = 0; i < 6; i += 1) {
      const angle = (Math.PI / 3) * i - Math.PI / 2;
      const px = cx + r * Math.cos(angle);
      const py = cy + r * Math.sin(angle);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (mask === 'star') {
    const spikes = 5;
    const outerR = r;
    const innerR = r * 0.48;
    for (let i = 0; i < spikes * 2; i += 1) {
      const rad = i % 2 === 0 ? outerR : innerR;
      const angle = (Math.PI / spikes) * i - Math.PI / 2;
      const px = cx + rad * Math.cos(angle);
      const py = cy + rad * Math.sin(angle);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (mask === 'heart') {
    const topCurve = inner * 0.3;
    ctx.moveTo(cx, pad + topCurve);
    ctx.bezierCurveTo(cx, pad, pad, pad, pad, pad + topCurve);
    ctx.bezierCurveTo(pad, pad + inner * 0.65, cx, pad + inner * 0.85, cx, pad + inner);
    ctx.bezierCurveTo(cx, pad + inner * 0.85, pad + inner, pad + inner * 0.65, pad + inner, pad + topCurve);
    ctx.bezierCurveTo(pad + inner, pad, cx, pad, cx, pad + topCurve);
    ctx.closePath();
  }
  ctx.clip();
}

function drawWhiteOutlineAroundLayer(
  sourceCanvas: HTMLCanvasElement,
  targetCtx: CanvasRenderingContext2D,
  outlineWidth: number,
): void {
  const size = sourceCanvas.width;
  const { canvas: silhouette, ctx: silCtx } = createSurface(size, size);
  try {
    silCtx.drawImage(sourceCanvas, 0, 0);
    silCtx.globalCompositeOperation = 'source-in';
    silCtx.fillStyle = WHATSAPP_LIMITS.RECOMMENDED_STROKE_COLOR;
    silCtx.fillRect(0, 0, size, size);

    const steps = 16;
    for (let i = 0; i < steps; i += 1) {
      const angle = (Math.PI * 2 * i) / steps;
      const ox = Math.cos(angle) * outlineWidth;
      const oy = Math.sin(angle) * outlineWidth;
      targetCtx.drawImage(silhouette, ox, oy);
    }
  } finally {
    disposeCanvas(silhouette);
  }
}

export function renderCompositeFrame(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  options: CompositeRenderOptions,
): HTMLCanvasElement {
  const size = options.size ?? WHATSAPP_LIMITS.STICKER_DIMENSION;
  const outlineWidth = options.whiteOutline ? WHATSAPP_LIMITS.RECOMMENDED_STROKE_WIDTH : 0;
  const { canvas: mediaCanvas, ctx: mediaCtx } = createSurface(size, size);
  const { canvas: finalCanvas, ctx: finalCtx } = createSurface(size, size);

  try {
    // 1. Render media with transform + shape mask (slightly inset if white outline enabled)
    mediaCtx.save();
    if (outlineWidth > 0) {
      const insetScale = (size - outlineWidth * 2) / size;
      mediaCtx.translate(size / 2, size / 2);
      mediaCtx.scale(insetScale, insetScale);
      mediaCtx.translate(-size / 2, -size / 2);
    }
    applyShapeClip(mediaCtx, size, options.shapeMask);

    const { x, y, scale, rotation, fit } = options.transform;
    mediaCtx.translate(size / 2 + x * size, size / 2 + y * size);
    mediaCtx.rotate((rotation * Math.PI) / 180);
    mediaCtx.scale(scale, scale);

    const sw = Math.max(1, sourceWidth);
    const sh = Math.max(1, sourceHeight);
    const baseScale = fit === 'cover' ? Math.max(size / sw, size / sh) : Math.min(size / sw, size / sh);
    const drawW = sw * baseScale;
    const drawH = sh * baseScale;
    mediaCtx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
    mediaCtx.restore();

    // 2. Apply recommended 8px white WhatsApp sticker outline
    if (outlineWidth > 0) {
      drawWhiteOutlineAroundLayer(mediaCanvas, finalCtx, outlineWidth);
    }
    finalCtx.drawImage(mediaCanvas, 0, 0);

    // 3. Freehand strokes
    for (const stroke of options.strokes) {
      if (stroke.points.length < 2) continue;
      finalCtx.save();
      finalCtx.strokeStyle = stroke.color;
      finalCtx.lineWidth = stroke.width;
      finalCtx.lineCap = 'round';
      finalCtx.lineJoin = 'round';
      finalCtx.beginPath();
      const first = stroke.points[0]!;
      finalCtx.moveTo(first.x * size, first.y * size);
      for (let i = 1; i < stroke.points.length; i += 1) {
        const pt = stroke.points[i]!;
        finalCtx.lineTo(pt.x * size, pt.y * size);
      }
      finalCtx.stroke();
      finalCtx.restore();
    }

    // 4. Text & emoji overlays
    for (const overlay of options.overlays) {
      if (!overlay.text.trim()) continue;
      finalCtx.save();
      finalCtx.translate(size / 2 + overlay.x * size, size / 2 + overlay.y * size);
      finalCtx.rotate((overlay.rotation * Math.PI) / 180);
      finalCtx.scale(overlay.scale, overlay.scale);
      finalCtx.textAlign = 'center';
      finalCtx.textBaseline = 'middle';

      const baseFontSize = overlay.kind === 'emoji' ? 92 : 48;
      finalCtx.font =
        overlay.kind === 'emoji'
          ? `${baseFontSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`
          : `800 ${baseFontSize}px ${overlay.fontFamily}`;

      const lines = overlay.text.split('\n');
      const lineHeight = baseFontSize * 1.15;
      const startY = -((lines.length - 1) * lineHeight) / 2;

      for (let idx = 0; idx < lines.length; idx += 1) {
        const line = lines[idx]!;
        const ly = startY + idx * lineHeight;
        if (overlay.kind === 'text' && overlay.strokeColor && overlay.strokeColor !== 'transparent') {
          finalCtx.lineWidth = 8;
          finalCtx.lineJoin = 'round';
          finalCtx.strokeStyle = overlay.strokeColor;
          finalCtx.strokeText(line, 0, ly);
        }
        finalCtx.fillStyle = overlay.color;
        finalCtx.fillText(line, 0, ly);
      }
      finalCtx.restore();
    }

    return finalCanvas;
  } finally {
    disposeCanvas(mediaCanvas);
  }
}
