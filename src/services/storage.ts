import {
  StoredExport,
  StoredImageAsset,
  StoredVideoProject,
  StudioProject,
} from '../types/studio';

const DB_NAME = 'elgin_creative_studio_v1';
const DB_VERSION = 2;

const STORE_PROJECTS = 'projects';
const STORE_IMAGES = 'images';
const STORE_EXPORTS = 'exports';
const STORE_VIDEOS = 'videos';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_IMAGES)) {
        db.createObjectStore(STORE_IMAGES, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_EXPORTS)) {
        db.createObjectStore(STORE_EXPORTS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_VIDEOS)) {
        db.createObjectStore(STORE_VIDEOS, {keyPath: 'id'});
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAll<T>(storeName: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function putOne<T>(storeName: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(value);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function deleteOne(storeName: string, id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function listProjects(): Promise<StudioProject[]> {
  const list = await getAll<StudioProject>(STORE_PROJECTS);
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveProject(project: StudioProject): Promise<void> {
  await putOne(STORE_PROJECTS, project);
}

export async function deleteProject(id: string): Promise<void> {
  await deleteOne(STORE_PROJECTS, id);
}

export async function listImages(): Promise<StoredImageAsset[]> {
  const list = await getAll<StoredImageAsset>(STORE_IMAGES);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveImageAsset(asset: StoredImageAsset): Promise<void> {
  await putOne(STORE_IMAGES, asset);
}

export async function deleteImageAsset(id: string): Promise<void> {
  await deleteOne(STORE_IMAGES, id);
}

export async function listExports(): Promise<StoredExport[]> {
  const list = await getAll<StoredExport>(STORE_EXPORTS);
  return list.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveExportRecord(record: StoredExport): Promise<void> {
  await putOne(STORE_EXPORTS, record);
}

export async function deleteExportRecord(id: string): Promise<void> {
  await deleteOne(STORE_EXPORTS, id);
}

export async function listVideoProjects(): Promise<StoredVideoProject[]> {
  const list = await getAll<StoredVideoProject>(STORE_VIDEOS);
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveVideoProject(video: StoredVideoProject): Promise<void> {
  await putOne(STORE_VIDEOS, video);
}

export async function deleteVideoProject(id: string): Promise<void> {
  await deleteOne(STORE_VIDEOS, id);
}

/**
 * Redimensionne l'image importée à 1600px max pour éviter les crashs mémoire sur Android modeste.
 */
export async function compressImageFileForAndroid(
  file: File,
  maxSide = 1600,
): Promise<StoredImageAsset> {
  let width = 0;
  let height = 0;
  let drawSource: ImageBitmap | HTMLImageElement;
  let cleanup: () => void = () => {};

  if ('createImageBitmap' in window) {
    const bitmap = await createImageBitmap(file);
    width = bitmap.width;
    height = bitmap.height;
    drawSource = bitmap;
    cleanup = () => bitmap.close();
  } else {
    const url = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image illisible'));
      el.src = url;
    });
    width = img.naturalWidth;
    height = img.naturalHeight;
    drawSource = img;
    cleanup = () => URL.revokeObjectURL(url);
  }

  const ratio = Math.min(1, maxSide / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * ratio));
  const targetHeight = Math.max(1, Math.round(height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    cleanup();
    throw new Error('Contexte graphique indisponible.');
  }
  ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);
  cleanup();

  const keepAlpha = file.type === 'image/png' || file.type === 'image/webp';
  const dataUrl = canvas.toDataURL(
    keepAlpha ? 'image/png' : 'image/jpeg',
    keepAlpha ? undefined : 0.88,
  );

  return {
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: file.name.replace(/\.[^.]+$/, '') || 'Photo importée',
    dataUrl,
    width: targetWidth,
    height: targetHeight,
    createdAt: Date.now(),
  };
}
