/**
 * Suppression d'arrière-plan locale 100% hors-ligne (optimisée Android modeste).
 * - Mode "auto-corners" : détecte la couleur de fond aux 4 coins et applique un flood-fill connecté.
 * - Mode "color-key" : supprime une couleur cible choisie (fond blanc, noir, vert, etc.) partout.
 */
export interface CutoutOptions {
  mode: 'auto-corners' | 'color-key';
  targetHex?: string;
  tolerance: number; // 8..120
  feather: number; // 0..35
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function colorDist(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number,
): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export async function removeImageBackground(
  src: string,
  options: CutoutOptions,
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Impossible de lire l’image source.'));
    el.src = src;
  });

  // Limite pour garder une vitesse fluide sur Android modeste
  const maxSide = 1200;
  const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * ratio));
  const h = Math.max(1, Math.round(img.naturalHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  if (!ctx) {
    throw new Error('Contexte graphique indisponible.');
  }
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  const {tolerance, feather} = options;
  const softLimit = tolerance + feather;

  if (options.mode === 'color-key') {
    const [tr, tg, tb] = hexToRgb(options.targetHex || '#FFFFFF');
    for (let i = 0; i < data.length; i += 4) {
      const dist = colorDist(data[i], data[i + 1], data[i + 2], tr, tg, tb);
      if (dist <= tolerance) {
        data[i + 3] = 0;
      } else if (feather > 0 && dist < softLimit) {
        const factor = (dist - tolerance) / feather;
        data[i + 3] = Math.round(data[i + 3] * factor);
      }
    }
  } else {
    // Échantillonnage des 4 coins pour le flood-fill intelligent
    const sampleCoords: Array<[number, number]> = [
      [1, 1],
      [w - 2, 1],
      [1, h - 2],
      [w - 2, h - 2],
    ];
    let avgR = 0;
    let avgG = 0;
    let avgB = 0;
    let count = 0;
    for (const [cx, cy] of sampleCoords) {
      const idx = (Math.max(0, cy) * w + Math.max(0, cx)) * 4;
      avgR += data[idx];
      avgG += data[idx + 1];
      avgB += data[idx + 2];
      count++;
    }
    const refR = avgR / count;
    const refG = avgG / count;
    const refB = avgB / count;

    const visited = new Uint8Array(w * h);
    const stack: number[] = [];

    const seed = (x: number, y: number) => {
      const p = y * w + x;
      if (visited[p]) return;
      const idx = p * 4;
      const dist = colorDist(data[idx], data[idx + 1], data[idx + 2], refR, refG, refB);
      if (dist <= softLimit) {
        visited[p] = 1;
        stack.push(p);
      }
    };

    for (let x = 0; x < w; x++) {
      seed(x, 0);
      seed(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      seed(0, y);
      seed(w - 1, y);
    }

    while (stack.length > 0) {
      const p = stack.pop()!;
      const idx = p * 4;
      const dist = colorDist(data[idx], data[idx + 1], data[idx + 2], refR, refG, refB);
      if (dist <= tolerance) {
        data[idx + 3] = 0;
      } else if (feather > 0 && dist < softLimit) {
        const factor = (dist - tolerance) / feather;
        data[idx + 3] = Math.round(data[idx + 3] * factor);
      }

      const x = p % w;
      const y = (p - x) / w;
      if (x > 0) seed(x - 1, y);
      if (x < w - 1) seed(x + 1, y);
      if (y > 0) seed(x, y - 1);
      if (y < h - 1) seed(x, y + 1);
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}
