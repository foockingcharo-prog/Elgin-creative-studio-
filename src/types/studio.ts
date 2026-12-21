export type AppView = 'dashboard' | 'editor' | 'video' | 'assistant';

export type FormatCategory =
  | 'social'
  | 'video-thumb'
  | 'print'
  | 'logo'
  | 'document';

export interface CanvasPreset {
  id: string;
  name: string;
  ratioLabel: string;
  width: number;
  height: number;
  category: FormatCategory;
}

export type LayerType = 'text' | 'shape' | 'image';

export type ShapeKind =
  | 'rect'
  | 'circle'
  | 'line'
  | 'star'
  | 'badge'
  | 'diamond'
  | 'triangle'
  | 'heart'
  | 'crown';

export interface BaseLayer {
  id: string;
  name: string;
  type: LayerType;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  visible: boolean;
  locked: boolean;
}

export interface TextLayer extends BaseLayer {
  type: 'text';
  text: string;
  fontSize: number;
  fontFamily: string;
  color: string;
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  letterSpacing?: number;
  lineHeight?: number;
  shadow?: boolean;
}

export interface ShapeLayer extends BaseLayer {
  type: 'shape';
  shapeKind: ShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
  borderRadius: number;
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  assetId: string;
  src: string;
  originalSrc?: string;
  brightness: number; // 50..150
  contrast: number; // 50..150
  saturation: number; // 0..200
  blur: number; // 0..12
  sepia: number; // 0..100
  grayscale: boolean;
  objectFit?: 'cover' | 'contain' | 'fill';
}

export type StudioLayer = TextLayer | ShapeLayer | ImageLayer;

export interface StudioProject {
  id: string;
  name: string;
  formatId: string;
  category: FormatCategory;
  width: number;
  height: number;
  backgroundColor: string;
  layers: StudioLayer[];
  thumbnailDataUrl?: string;
  isFavorite?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface StudioTemplate {
  id: string;
  title: string;
  subtitle: string;
  category: FormatCategory;
  formatId: string;
  width: number;
  height: number;
  backgroundColor: string;
  previewImage?: string;
  layers: StudioLayer[];
}

export interface StoredImageAsset {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  createdAt: number;
}

export type ExportFormat = 'png' | 'jpg' | 'pdf';

export interface StoredExport {
  id: string;
  projectId: string;
  projectName: string;
  format: ExportFormat | 'webm' | 'mp4';
  width: number;
  height: number;
  sizeBytes: number;
  previewDataUrl: string;
  blob: Blob;
  createdAt: number;
}

export type VideoTransition = 'none' | 'fade' | 'slide' | 'zoom';

export interface VideoClip {
  id: string;
  name: string;
  mediaType: 'image' | 'video';
  src: string;
  sourceDuration: number; // seconds
  trimStart: number; // seconds
  trimEnd: number; // seconds
  overlayText: string;
  textPosition: 'top' | 'center' | 'bottom';
  textColor: string;
  transition: VideoTransition;
}

export interface StoredVideoProject {
  id: string;
  name: string;
  aspectRatio: '9:16' | '16:9' | '1:1';
  clips: VideoClip[];
  audioName?: string;
  audioVolume: number;
  previewDataUrl?: string;
  exportedBlob?: Blob;
  exportedMime?: string;
  createdAt: number;
  updatedAt: number;
}

export type DashboardTab =
  | 'creations'
  | 'recent'
  | 'favorites'
  | 'images'
  | 'videos'
  | 'exports';
