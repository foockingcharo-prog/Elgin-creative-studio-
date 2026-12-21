import {jsPDF} from 'jspdf';
import {
  ExportFormat,
  ImageLayer,
  ShapeLayer,
  StudioLayer,
  StudioProject,
  TextLayer,
} from '../types/studio';

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image inaccessible'));
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number,
): void {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
}

function strokeAndFill(
  ctx: CanvasRenderingContext2D,
  fill: string,
  stroke: string,
  strokeWidth: number,
): void {
  if (fill && fill !== 'transparent') {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (strokeWidth > 0 && stroke && stroke !== 'transparent') {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = strokeWidth;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

export function drawShapeLayer(
  ctx: CanvasRenderingContext2D,
  layer: ShapeLayer,
): void {
  const {x, y, width, height, fill, stroke, strokeWidth, borderRadius, shapeKind} =
    layer;
  ctx.save();

  if (shapeKind === 'rect' || shapeKind === 'badge') {
    const r = shapeKind === 'badge' ? Math.min(width, height) / 2 : borderRadius;
    drawRoundedRect(ctx, x, y, width, height, r);
    strokeAndFill(ctx, fill, stroke, strokeWidth);
  } else if (shapeKind === 'circle') {
    ctx.beginPath();
    ctx.ellipse(
      x + width / 2,
      y + height / 2,
      Math.max(1, width / 2),
      Math.max(1, height / 2),
      0,
      0,
      Math.PI * 2,
    );
    strokeAndFill(ctx, fill, stroke, strokeWidth);
  } else if (shapeKind === 'line') {
    ctx.beginPath();
    ctx.moveTo(x, y + height / 2);
    ctx.lineTo(x + width, y + height / 2);
    ctx.strokeStyle = stroke !== 'transparent' ? stroke : fill;
    ctx.lineWidth = Math.max(2, strokeWidth || height);
    ctx.lineCap = 'round';
    ctx.stroke();
  } else if (shapeKind === 'star') {
    const outer = Math.min(width, height) / 2;
    drawStar(ctx, x + width / 2, y + height / 2, 5, outer, outer * 0.44);
    strokeAndFill(ctx, fill, stroke, strokeWidth);
  } else if (shapeKind === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(x + width / 2, y);
    ctx.lineTo(x + width, y + height / 2);
    ctx.lineTo(x + width / 2, y + height);
    ctx.lineTo(x, y + height / 2);
    ctx.closePath();
    strokeAndFill(ctx, fill, stroke, strokeWidth);
  } else if (shapeKind === 'triangle') {
    ctx.beginPath();
    ctx.moveTo(x + width / 2, y);
    ctx.lineTo(x + width, y + height);
    ctx.lineTo(x, y + height);
    ctx.closePath();
    strokeAndFill(ctx, fill, stroke, strokeWidth);
  } else if (shapeKind === 'heart') {
    ctx.beginPath();
    const topCurveHeight = height * 0.3;
    ctx.moveTo(x + width / 2, y + topCurveHeight);
    ctx.bezierCurveTo(x + width / 2, y, x, y, x, y + topCurveHeight);
    ctx.bezierCurveTo(
      x,
      y + (height + topCurveHeight) / 2,
      x + width / 2,
      y + (height + topCurveHeight) / 1.4,
      x + width / 2,
      y + height,
    );
    ctx.bezierCurveTo(
      x + width / 2,
      y + (height + topCurveHeight) / 1.4,
      x + width,
      y + (height + topCurveHeight) / 2,
      x + width,
      y + topCurveHeight,
    );
    ctx.bezierCurveTo(x + width, y, x + width / 2, y, x + width / 2, y + topCurveHeight);
    ctx.closePath();
    strokeAndFill(ctx, fill, stroke, strokeWidth);
  } else if (shapeKind === 'crown') {
    ctx.beginPath();
    ctx.moveTo(x, y + height * 0.85);
    ctx.lineTo(x, y + height * 0.22);
    ctx.lineTo(x + width * 0.26, y + height * 0.52);
    ctx.lineTo(x + width * 0.5, y + height * 0.12);
    ctx.lineTo(x + width * 0.74, y + height * 0.52);
    ctx.lineTo(x + width, y + height * 0.22);
    ctx.lineTo(x + width, y + height * 0.85);
    ctx.closePath();
    strokeAndFill(ctx, fill, stroke, strokeWidth);
  }

  ctx.restore();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const result: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    if (!para) {
      result.push('');
      continue;
    }
    const words = para.split(' ');
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        result.push(current);
        current = words[i];
      }
    }
    result.push(current);
  }
  return result;
}

export function drawTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
): void {
  ctx.save();
  const prefix = `${layer.italic ? 'italic ' : ''}${layer.bold ? '700 ' : '400 '}`;
  ctx.font = `${prefix}${layer.fontSize}px ${layer.fontFamily}`;
  ctx.fillStyle = layer.color;
  ctx.textBaseline = 'top';
  ctx.textAlign = layer.align;

  if (layer.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.68)';
    ctx.shadowBlur = Math.max(8, layer.fontSize * 0.16);
    ctx.shadowOffsetY = Math.max(2, layer.fontSize * 0.05);
  }

  const lines = wrapTextLines(ctx, layer.text, Math.max(40, layer.width));
  const lineH = layer.fontSize * (layer.lineHeight ?? 1.2);
  const anchorX =
    layer.align === 'center'
      ? layer.x + layer.width / 2
      : layer.align === 'right'
        ? layer.x + layer.width
        : layer.x;

  ctx.beginPath();
  ctx.rect(layer.x - 24, layer.y - 16, layer.width + 48, layer.height + 40);
  ctx.clip();

  lines.forEach((line, idx) => {
    ctx.fillText(line, anchorX, layer.y + idx * lineH);
  });

  ctx.restore();
}

export function drawImageLayer(
  ctx: CanvasRenderingContext2D,
  layer: ImageLayer,
  img: HTMLImageElement,
): void {
  ctx.save();
  const filters = [
    `brightness(${layer.brightness}%)`,
    `contrast(${layer.contrast}%)`,
    `saturate(${layer.saturation ?? 100}%)`,
    layer.blur ? `blur(${layer.blur}px)` : '',
    layer.sepia ? `sepia(${layer.sepia}%)` : '',
    layer.grayscale ? 'grayscale(100%)' : '',
  ]
    .filter(Boolean)
    .join(' ');
  ctx.filter = filters || 'none';

  const fit = layer.objectFit ?? 'fill';
  if (fit === 'cover' && img.naturalWidth > 0 && img.naturalHeight > 0) {
    const srcRatio = img.naturalWidth / img.naturalHeight;
    const dstRatio = layer.width / layer.height;
    let sx = 0;
    let sy = 0;
    let sw = img.naturalWidth;
    let sh = img.naturalHeight;
    if (srcRatio > dstRatio) {
      sw = img.naturalHeight * dstRatio;
      sx = (img.naturalWidth - sw) / 2;
    } else {
      sh = img.naturalWidth / dstRatio;
      sy = (img.naturalHeight - sh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, layer.x, layer.y, layer.width, layer.height);
  } else {
    ctx.drawImage(img, layer.x, layer.y, layer.width, layer.height);
  }
  ctx.restore();
}

export function renderLayerWithCache(
  ctx: CanvasRenderingContext2D,
  layer: StudioLayer,
  imageCache: Map<string, HTMLImageElement>,
): void {
  if (!layer.visible) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));

  if (layer.type === 'shape') {
    drawShapeLayer(ctx, layer);
  } else if (layer.type === 'text') {
    drawTextLayer(ctx, layer);
  } else if (layer.type === 'image') {
    const img = imageCache.get(layer.src);
    if (img && img.complete && img.naturalWidth > 0) {
      drawImageLayer(ctx, layer, img);
    }
  }

  ctx.restore();
}

export async function renderProjectToOffscreenCanvas(
  project: StudioProject,
  scale = 1,
  transparentBg = false,
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(project.width * scale));
  canvas.height = Math.max(1, Math.round(project.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexte graphique indisponible.');
  }

  ctx.save();
  ctx.scale(scale, scale);

  if (!transparentBg) {
    ctx.fillStyle = project.backgroundColor;
    ctx.fillRect(0, 0, project.width, project.height);
  }

  const cache = new Map<string, HTMLImageElement>();
  const imageLayers = project.layers.filter((l) => l.type === 'image' && l.visible);
  await Promise.all(
    imageLayers.map(async (layer) => {
      if (layer.type === 'image' && !cache.has(layer.src)) {
        try {
          const el = await loadImageElement(layer.src);
          cache.set(layer.src, el);
        } catch {
          // Skip unloadable image gracefully
        }
      }
    }),
  );

  for (const layer of project.layers) {
    renderLayerWithCache(ctx, layer, cache);
  }

  ctx.restore();
  return canvas;
}

export async function generateProjectThumbnail(
  project: StudioProject,
): Promise<string> {
  const scale = Math.min(0.28, 320 / Math.max(project.width, project.height));
  const canvas = await renderProjectToOffscreenCanvas(project, scale, false);
  return canvas.toDataURL('image/jpeg', 0.78);
}

export async function exportProjectFile(
  project: StudioProject,
  format: ExportFormat,
  options: {scale: number; jpgQuality: number; transparentPng: boolean},
): Promise<{
  blob: Blob;
  previewDataUrl: string;
  filename: string;
  width: number;
  height: number;
}> {
  const safeName =
    project.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9-_]+/gi, '-')
      .replace(/^-|-$/g, '') || 'elgin-creation';

  const transparent = format === 'png' && options.transparentPng;
  const canvas = await renderProjectToOffscreenCanvas(
    project,
    options.scale,
    transparent,
  );
  const previewDataUrl = canvas.toDataURL('image/jpeg', 0.75);

  if (format === 'png') {
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Échec PNG'))),
        'image/png',
      );
    });
    return {
      blob,
      previewDataUrl,
      filename: `${safeName}.png`,
      width: canvas.width,
      height: canvas.height,
    };
  }

  if (format === 'jpg') {
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Échec JPG'))),
        'image/jpeg',
        options.jpgQuality,
      );
    });
    return {
      blob,
      previewDataUrl,
      filename: `${safeName}.jpg`,
      width: canvas.width,
      height: canvas.height,
    };
  }

  const orientation = canvas.width >= canvas.height ? 'l' : 'p';
  const doc = new jsPDF({
    orientation,
    unit: 'px',
    format: [canvas.width, canvas.height],
    hotfixes: ['px_scaling'],
  });
  const imgData = canvas.toDataURL('image/jpeg', 0.94);
  doc.addImage(imgData, 'JPEG', 0, 0, canvas.width, canvas.height);
  const blob = doc.output('blob');

  return {
    blob,
    previewDataUrl,
    filename: `${safeName}.pdf`,
    width: canvas.width,
    height: canvas.height,
  };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1800);
}
