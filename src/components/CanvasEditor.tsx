import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  Crown,
  Diamond,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Heart,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Star,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {STUDIO_FONTS} from '../data/formatsAndTemplates';
import {removeImageBackground} from '../services/backgroundRemoval';
import {
  generateProjectThumbnail,
  renderLayerWithCache,
  renderProjectToOffscreenCanvas,
} from '../services/exportService';
import {
  compressImageFileForAndroid,
  saveImageAsset,
  saveProject,
} from '../services/storage';
import {
  ImageLayer,
  ShapeKind,
  ShapeLayer,
  StoredImageAsset,
  StudioLayer,
  StudioProject,
  TextLayer,
} from '../types/studio';

interface CanvasEditorProps {
  initialProject: StudioProject;
  availableImages: StoredImageAsset[];
  onImageAdded: (asset: StoredImageAsset) => void;
  onProjectSaved: (project: StudioProject) => void;
  onOpenExport: (project: StudioProject) => void;
  onBack: () => void;
}

type ToolSheet = 'none' | 'add' | 'media' | 'props' | 'layers';

interface DragSession {
  layerId: string;
  mode: 'move' | 'resize';
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  originW: number;
  originH: number;
  moved: boolean;
}

const SHAPE_OPTIONS: Array<{kind: ShapeKind; label: string; icon: React.ReactNode}> = [
  {kind: 'rect', label: 'Rectangle', icon: <Square size={17} />},
  {kind: 'circle', label: 'Cercle', icon: <Circle size={17} />},
  {kind: 'badge', label: 'Cartouche', icon: <Minus size={17} />},
  {kind: 'star', label: 'Étoile', icon: <Star size={17} />},
  {kind: 'diamond', label: 'Losange', icon: <Diamond size={17} />},
  {kind: 'triangle', label: 'Triangle', icon: <Triangle size={17} />},
  {kind: 'heart', label: 'Cœur', icon: <Heart size={17} />},
  {kind: 'crown', label: 'Couronne', icon: <Crown size={17} />},
  {kind: 'line', label: 'Filet', icon: <Minus size={17} />},
];

const COLOR_SWATCHES = [
  '#D4AF37',
  '#E8D08B',
  '#9C7A24',
  '#F4F2EC',
  '#07070A',
  '#1A1D26',
  '#9E9B93',
  '#B83A3A',
];

export const CanvasEditor: React.FC<CanvasEditorProps> = ({
  initialProject,
  availableImages,
  onImageAdded,
  onProjectSaved,
  onOpenExport,
  onBack,
}) => {
  const [project, setProject] = useState<StudioProject>(initialProject);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialProject.layers[initialProject.layers.length - 1]?.id ?? null,
  );
  const [history, setHistory] = useState<StudioLayer[][]>([initialProject.layers]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [activeSheet, setActiveSheet] = useState<ToolSheet>('props');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [cutoutBusy, setCutoutBusy] = useState(false);
  const [cutoutMode, setCutoutMode] = useState<'auto-corners' | 'color-key'>('auto-corners');
  const [cutoutColor, setCutoutColor] = useState('#FFFFFF');
  const [cutoutTolerance, setCutoutTolerance] = useState(38);
  const [cutoutFeather, setCutoutFeather] = useState(12);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fitScale, setFitScale] = useState(0.35);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const dragRef = useRef<DragSession | null>(null);

  const selectedLayer = useMemo(
    () => project.layers.find((l) => l.id === selectedId) ?? null,
    [project.layers, selectedId],
  );

  // Sur petit écran Android, fermer le tiroir par défaut pour laisser le canevas respirer
  useEffect(() => {
    if (window.innerWidth < 900) {
      setActiveSheet('none');
    }
  }, []);

  useEffect(() => {
    const computeFit = () => {
      const el = stageRef.current;
      if (!el) return;
      const availW = Math.max(200, el.clientWidth - 36);
      const availH = Math.max(200, el.clientHeight - 48);
      setFitScale(Math.min(availW / project.width, availH / project.height));
    };
    computeFit();
    const ro = new ResizeObserver(computeFit);
    if (stageRef.current) ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, [project.width, project.height]);

  const displayScale = fitScale * zoom;

  const commitLayers = useCallback(
    (nextLayers: StudioLayer[]) => {
      setProject((prev) => ({
        ...prev,
        layers: nextLayers,
        updatedAt: Date.now(),
      }));
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const next = [...sliced, nextLayers].slice(-25);
        setHistoryIndex(next.length - 1);
        return next;
      });
    },
    [historyIndex],
  );

  const handleUndo = () => {
    if (historyIndex <= 0) return;
    const idx = historyIndex - 1;
    setHistoryIndex(idx);
    setProject((prev) => ({...prev, layers: history[idx], updatedAt: Date.now()}));
  };

  const handleRedo = () => {
    if (historyIndex >= history.length - 1) return;
    const idx = historyIndex + 1;
    setHistoryIndex(idx);
    setProject((prev) => ({...prev, layers: history[idx], updatedAt: Date.now()}));
  };

  // Sauvegarde automatique locale dans IndexedDB
  useEffect(() => {
    setSaveState('saving');
    const timer = window.setTimeout(async () => {
      try {
        const thumb = await generateProjectThumbnail(project);
        const saved: StudioProject = {
          ...project,
          thumbnailDataUrl: thumb,
          updatedAt: Date.now(),
        };
        await saveProject(saved);
        onProjectSaved(saved);
      } finally {
        setSaveState('saved');
      }
    }, 750);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.layers, project.backgroundColor, project.name, project.isFavorite]);

  const drawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = Math.max(1, Math.round(project.width * displayScale));
    const cssH = Math.max(1, Math.round(project.height * displayScale));

    if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr * displayScale, 0, 0, dpr * displayScale, 0, 0);
    ctx.clearRect(0, 0, project.width, project.height);
    ctx.fillStyle = project.backgroundColor;
    ctx.fillRect(0, 0, project.width, project.height);

    for (const layer of project.layers) {
      if (layer.type === 'image' && !imageCacheRef.current.has(layer.src)) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => drawCanvas();
        img.src = layer.src;
        imageCacheRef.current.set(layer.src, img);
      }
      renderLayerWithCache(ctx, layer, imageCacheRef.current);
    }

    if (selectedLayer && selectedLayer.visible) {
      const inv = 1 / Math.max(0.08, displayScale);
      ctx.save();
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 2 * inv;
      ctx.setLineDash([6 * inv, 4 * inv]);
      ctx.strokeRect(
        selectedLayer.x,
        selectedLayer.y,
        selectedLayer.width,
        selectedLayer.height,
      );

      if (!selectedLayer.locked) {
        const hs = 18 * inv;
        ctx.setLineDash([]);
        ctx.fillStyle = '#07070A';
        ctx.strokeStyle = '#E8D08B';
        ctx.lineWidth = 2 * inv;
        ctx.fillRect(
          selectedLayer.x + selectedLayer.width - hs / 2,
          selectedLayer.y + selectedLayer.height - hs / 2,
          hs,
          hs,
        );
        ctx.strokeRect(
          selectedLayer.x + selectedLayer.width - hs / 2,
          selectedLayer.y + selectedLayer.height - hs / 2,
          hs,
          hs,
        );
      }
      ctx.restore();
    }

    ctx.restore();
  }, [project, displayScale, selectedLayer]);

  useEffect(() => {
    const raf = requestAnimationFrame(drawCanvas);
    return () => cancelAnimationFrame(raf);
  }, [drawCanvas]);

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return {x: 0, y: 0};
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) / displayScale,
      y: (clientY - rect.top) / displayScale,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = toCanvasCoords(e.clientX, e.clientY);
    const hitTol = 26 / Math.max(0.08, displayScale);

    if (selectedLayer && selectedLayer.visible && !selectedLayer.locked) {
      const hx = selectedLayer.x + selectedLayer.width;
      const hy = selectedLayer.y + selectedLayer.height;
      if (Math.abs(pt.x - hx) <= hitTol && Math.abs(pt.y - hy) <= hitTol) {
        dragRef.current = {
          layerId: selectedLayer.id,
          mode: 'resize',
          startX: pt.x,
          startY: pt.y,
          originX: selectedLayer.x,
          originY: selectedLayer.y,
          originW: selectedLayer.width,
          originH: selectedLayer.height,
          moved: false,
        };
        return;
      }
    }

    for (let i = project.layers.length - 1; i >= 0; i--) {
      const l = project.layers[i];
      if (!l.visible) continue;
      if (
        pt.x >= l.x - 8 &&
        pt.x <= l.x + l.width + 8 &&
        pt.y >= l.y - 8 &&
        pt.y <= l.y + l.height + 8
      ) {
        setSelectedId(l.id);
        if (!l.locked) {
          dragRef.current = {
            layerId: l.id,
            mode: 'move',
            startX: pt.x,
            startY: pt.y,
            originX: l.x,
            originY: l.y,
            originW: l.width,
            originH: l.height,
            moved: false,
          };
        }
        return;
      }
    }
    setSelectedId(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = dragRef.current;
    if (!s) return;
    const pt = toCanvasCoords(e.clientX, e.clientY);
    const dx = pt.x - s.startX;
    const dy = pt.y - s.startY;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) s.moved = true;

    setProject((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => {
        if (l.id !== s.layerId) return l;
        if (s.mode === 'move') {
          return {
            ...l,
            x: Math.round(s.originX + dx),
            y: Math.round(s.originY + dy),
          };
        }
        return {
          ...l,
          width: Math.max(40, Math.round(s.originW + dx)),
          height: Math.max(28, Math.round(s.originH + dy)),
        };
      }),
    }));
  };

  const handlePointerUp = () => {
    const s = dragRef.current;
    dragRef.current = null;
    if (s && s.moved) {
      commitLayers(project.layers);
    }
  };

  const updateSelected = (updater: (l: StudioLayer) => StudioLayer) => {
    if (!selectedId) return;
    commitLayers(project.layers.map((l) => (l.id === selectedId ? updater(l) : l)));
  };

  const addTextLayer = () => {
    const layer: TextLayer = {
      id: `txt_${Date.now()}`,
      name: 'Nouveau texte',
      type: 'text',
      text: 'Votre titre ici',
      x: Math.round(project.width * 0.12),
      y: Math.round(project.height * 0.42),
      width: Math.round(project.width * 0.76),
      height: Math.round(project.height * 0.16),
      fontSize: Math.max(42, Math.round(project.width * 0.068)),
      fontFamily: STUDIO_FONTS[0].value,
      color: '#F4F2EC',
      bold: true,
      italic: false,
      align: 'center',
      shadow: true,
      opacity: 1,
      visible: true,
      locked: false,
    };
    commitLayers([...project.layers, layer]);
    setSelectedId(layer.id);
    setActiveSheet('props');
  };

  const addShapeLayer = (kind: ShapeKind) => {
    const size = Math.round(Math.min(project.width, project.height) * 0.24);
    const layer: ShapeLayer = {
      id: `shp_${Date.now()}`,
      name: SHAPE_OPTIONS.find((o) => o.kind === kind)?.label ?? 'Forme',
      type: 'shape',
      shapeKind: kind,
      x: Math.round((project.width - size) / 2),
      y: Math.round((project.height - (kind === 'line' ? 12 : size)) / 2),
      width: size,
      height:
        kind === 'line' ? 10 : kind === 'badge' ? Math.round(size * 0.34) : size,
      fill: '#D4AF37',
      stroke: '#E8D08B',
      strokeWidth: kind === 'line' ? 6 : 2,
      borderRadius: 12,
      opacity: 1,
      visible: true,
      locked: false,
    };
    commitLayers([...project.layers, layer]);
    setSelectedId(layer.id);
    setActiveSheet('props');
  };

  const addImageAsset = (asset: StoredImageAsset) => {
    const maxW = project.width * 0.65;
    const r = Math.min(1, maxW / asset.width);
    const w = Math.round(asset.width * r);
    const h = Math.round(asset.height * r);
    const layer: ImageLayer = {
      id: `imgl_${Date.now()}`,
      name: asset.name,
      type: 'image',
      assetId: asset.id,
      src: asset.dataUrl,
      originalSrc: asset.dataUrl,
      x: Math.round((project.width - w) / 2),
      y: Math.round((project.height - h) / 2),
      width: w,
      height: h,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      blur: 0,
      sepia: 0,
      grayscale: false,
      objectFit: 'contain',
      opacity: 1,
      visible: true,
      locked: false,
    };
    commitLayers([...project.layers, layer]);
    setSelectedId(layer.id);
    setActiveSheet('props');
  };

  const handleImportPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const asset = await compressImageFileForAndroid(file);
      await saveImageAsset(asset);
      onImageAdded(asset);
      addImageAsset(asset);
    } catch {
      setErrorMsg("Impossible d'importer cette image.");
    }
  };

  const handleRemoveBackground = async () => {
    if (!selectedLayer || selectedLayer.type !== 'image') return;
    setCutoutBusy(true);
    setErrorMsg(null);
    try {
      const source = selectedLayer.originalSrc || selectedLayer.src;
      const transparentUrl = await removeImageBackground(source, {
        mode: cutoutMode,
        targetHex: cutoutColor,
        tolerance: cutoutTolerance,
        feather: cutoutFeather,
      });
      imageCacheRef.current.delete(transparentUrl);
      updateSelected((l) =>
        l.type === 'image'
          ? {
              ...l,
              originalSrc: l.originalSrc || l.src,
              src: transparentUrl,
            }
          : l,
      );
    } catch {
      setErrorMsg('Le détourage a échoué sur cette image.');
    } finally {
      setCutoutBusy(false);
    }
  };

  const handleRestoreOriginalImage = () => {
    if (!selectedLayer || selectedLayer.type !== 'image' || !selectedLayer.originalSrc)
      return;
    updateSelected((l) =>
      l.type === 'image'
        ? {
            ...l,
            src: l.originalSrc || l.src,
            brightness: 100,
            contrast: 100,
            saturation: 100,
            blur: 0,
            sepia: 0,
            grayscale: false,
          }
        : l,
    );
  };

  const duplicateSelected = () => {
    if (!selectedLayer) return;
    const copy: StudioLayer = {
      ...selectedLayer,
      id: `${selectedLayer.type}_${Date.now()}`,
      name: `${selectedLayer.name} (copie)`,
      x: selectedLayer.x + 24,
      y: selectedLayer.y + 24,
    };
    commitLayers([...project.layers, copy]);
    setSelectedId(copy.id);
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    const next = project.layers.filter((l) => l.id !== selectedId);
    commitLayers(next);
    setSelectedId(next[next.length - 1]?.id ?? null);
  };

  const moveOrder = (id: string, dir: 'up' | 'down') => {
    const idx = project.layers.findIndex((l) => l.id === id);
    if (idx < 0) return;
    const target = dir === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= project.layers.length) return;
    const copy = [...project.layers];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    commitLayers(copy);
  };

  return (
    <div className="flex flex-col h-[100dvh] bg-[#07070A] overflow-hidden">
      {/* Top Bar de l'éditeur */}
      <header className="shrink-0 h-14 px-3 md:px-4 bg-[#0F1015] border-b hairline-gold flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onBack}
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#E8D08B] hover:bg-white/5 transition-colors cursor-pointer"
            aria-label="Retour au tableau de bord"
          >
            <ArrowLeft size={20} />
          </button>
          <input
            value={project.name}
            onChange={(e) => setProject((p) => ({...p, name: e.target.value}))}
            aria-label="Nom du projet"
            className="bg-transparent border border-transparent hover:border-white/10 focus:border-[#D4AF37] rounded-lg px-2 py-1 text-sm font-semibold text-[#F4F2EC] truncate max-w-[140px] sm:max-w-[240px]"
          />
          <span className="hidden lg:inline text-xs text-[#9E9B93] font-mono-nums whitespace-nowrap shrink-0">
            {project.width} × {project.height} px
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1 text-xs text-[#9E9B93] mr-2 whitespace-nowrap">
            {saveState === 'saving' ? (
              'Sauvegarde…'
            ) : (
              <>
                <Check size={13} className="text-[#D4AF37]" /> Enregistré
              </>
            )}
          </span>
          <button
            onClick={handleUndo}
            disabled={historyIndex <= 0}
            className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-[#F4F2EC] hover:bg-white/5 disabled:opacity-30 cursor-pointer"
            title="Annuler"
          >
            <Undo2 size={17} />
          </button>
          <button
            onClick={handleRedo}
            disabled={historyIndex >= history.length - 1}
            className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-[#F4F2EC] hover:bg-white/5 disabled:opacity-30 cursor-pointer"
            title="Rétablir"
          >
            <Redo2 size={17} />
          </button>
          <button
            onClick={() =>
              setProject((p) => ({...p, isFavorite: !p.isFavorite, updatedAt: Date.now()}))
            }
            className={`min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center hover:bg-white/5 cursor-pointer ${
              project.isFavorite ? 'text-[#D4AF37]' : 'text-[#9E9B93]'
            }`}
            title="Favori"
          >
            <Heart size={17} fill={project.isFavorite ? 'currentColor' : 'none'} />
          </button>
          <button
            onClick={() => setPreviewOpen(true)}
            className="hidden sm:flex min-w-[38px] min-h-[38px] rounded-lg items-center justify-center text-[#F4F2EC] hover:bg-white/5 cursor-pointer"
            title="Aperçu plein écran"
          >
            <Maximize2 size={17} />
          </button>
          <button
            onClick={() => onOpenExport(project)}
            className="gold-gradient-bg text-[#07070A] font-semibold text-xs sm:text-sm px-3.5 sm:px-4 h-9 sm:h-10 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] transition-transform"
          >
            <Download size={15} />
            <span>Exporter</span>
          </button>
        </div>
      </header>

      {/* Workspace central */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Rail d'outils desktop */}
        <aside className="hidden md:flex flex-col w-20 bg-[#0F1015] border-r hairline-soft py-3 gap-1 items-center shrink-0">
          {[
            {id: 'add' as ToolSheet, label: 'Éléments', icon: <Plus size={20} />},
            {id: 'media' as ToolSheet, label: 'Images', icon: <ImageIcon size={20} />},
            {
              id: 'props' as ToolSheet,
              label: 'Style',
              icon: <SlidersHorizontal size={20} />,
            },
            {id: 'layers' as ToolSheet, label: 'Calques', icon: <Layers size={20} />},
          ].map((tool) => (
            <button
              key={tool.id}
              onClick={() => setActiveSheet((cur) => (cur === tool.id ? 'none' : tool.id))}
              className={`w-16 py-2.5 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                activeSheet === tool.id
                  ? 'bg-[#D4AF37]/15 text-[#E8D08B]'
                  : 'text-[#9E9B93] hover:text-[#F4F2EC] hover:bg-white/5'
              }`}
            >
              {tool.icon}
              <span>{tool.label}</span>
            </button>
          ))}
        </aside>

        {/* Scène Canevas */}
        <main
          ref={stageRef}
          className="flex-1 min-w-0 relative flex items-center justify-center overflow-hidden bg-[#07070A] canvas-checkerboard"
        >
          {errorMsg && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-[#2A1414] border border-red-500/40 text-red-200 text-xs px-3 py-2 rounded-lg flex items-center gap-2">
              <span>{errorMsg}</span>
              <button onClick={() => setErrorMsg(null)} className="cursor-pointer">
                <X size={14} />
              </button>
            </div>
          )}

          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="touch-none shadow-[0_24px_80px_rgba(0,0,0,0.8)] border border-white/10"
          />

          {/* Contrôle Zoom */}
          <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-[#0F1015]/95 border hairline-gold rounded-lg px-2 py-1 backdrop-blur-md">
            <button
              onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
              className="w-8 h-8 flex items-center justify-center text-[#F4F2EC] hover:text-[#E8D08B] cursor-pointer"
              aria-label="Zoom arrière"
            >
              <ZoomOut size={15} />
            </button>
            <button
              onClick={() => setZoom(1)}
              className="text-xs font-mono-nums text-[#E8D08B] min-w-[44px] text-center cursor-pointer"
              title="Ajuster à l'écran"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
              className="w-8 h-8 flex items-center justify-center text-[#F4F2EC] hover:text-[#E8D08B] cursor-pointer"
              aria-label="Zoom avant"
            >
              <ZoomIn size={15} />
            </button>
          </div>
        </main>

        {/* Panneau inspecteur / Bottom sheet mobile */}
        {activeSheet !== 'none' && (
          <aside className="absolute inset-x-0 bottom-0 max-h-[60dvh] md:static md:max-h-none md:w-80 bg-[#0F1015] border-t md:border-t-0 md:border-l hairline-gold rounded-t-2xl md:rounded-none flex flex-col z-20 shrink-0">
            <div className="md:hidden w-10 h-1 bg-white/20 rounded-full mx-auto mt-2.5" />
            <div className="flex items-center justify-between px-4 py-3 border-b hairline-soft">
              <h2 className="text-sm font-semibold text-[#E8D08B]">
                {activeSheet === 'add' && 'Ajouter un élément'}
                {activeSheet === 'media' && 'Bibliothèque d’images'}
                {activeSheet === 'props' && 'Propriétés & Retouche'}
                {activeSheet === 'layers' && `Calques (${project.layers.length})`}
              </h2>
              <button
                onClick={() => setActiveSheet('none')}
                className="w-8 h-8 flex items-center justify-center rounded-lg text-[#9E9B93] hover:text-[#F4F2EC] cursor-pointer"
                aria-label="Fermer le panneau"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeSheet === 'add' && (
                <div className="space-y-4">
                  <button
                    onClick={addTextLayer}
                    className="w-full h-11 rounded-lg gold-gradient-bg text-[#07070A] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Type size={17} /> Ajouter un texte
                  </button>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full h-11 rounded-lg bg-[#161820] border hairline-gold text-[#E8D08B] font-medium text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ImageIcon size={17} /> Importer une photo
                  </button>
                  <div className="pt-2 border-t hairline-soft">
                    <p className="text-xs font-medium text-[#9E9B93] mb-3">
                      Formes & icônes vectorielles
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {SHAPE_OPTIONS.map((opt) => (
                        <button
                          key={opt.kind}
                          onClick={() => addShapeLayer(opt.kind)}
                          className="h-16 rounded-lg bg-[#161820] border hairline-soft hover:border-[#D4AF37]/60 flex flex-col items-center justify-center gap-1.5 text-xs text-[#F4F2EC] cursor-pointer"
                        >
                          <span className="text-[#D4AF37]">{opt.icon}</span>
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeSheet === 'media' && (
                <div className="space-y-3">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full h-11 rounded-lg gold-gradient-bg text-[#07070A] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Plus size={17} /> Importer depuis l’appareil
                  </button>
                  {availableImages.length === 0 ? (
                    <p className="text-xs text-[#9E9B93] text-center py-6">
                      Aucune image locale enregistrée. Les photos importées sont
                      redimensionnées automatiquement pour préserver la mémoire.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      {availableImages.map((img) => (
                        <button
                          key={img.id}
                          onClick={() => addImageAsset(img)}
                          className="rounded-lg overflow-hidden bg-[#161820] border hairline-soft hover:border-[#D4AF37] text-left cursor-pointer"
                        >
                          <img
                            src={img.dataUrl}
                            alt={img.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-24 object-cover"
                          />
                          <p className="px-2 py-1.5 text-[11px] truncate text-[#F4F2EC]">
                            {img.name}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeSheet === 'layers' && (
                <div className="space-y-2">
                  {[...project.layers].reverse().map((layer) => (
                    <div
                      key={layer.id}
                      onClick={() => setSelectedId(layer.id)}
                      className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border cursor-pointer ${
                        layer.id === selectedId
                          ? 'bg-[#D4AF37]/12 border-[#D4AF37]'
                          : 'bg-[#161820] hairline-soft hover:border-white/20'
                      }`}
                    >
                      <span className="text-xs font-medium truncate text-[#F4F2EC]">
                        {layer.name}
                      </span>
                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => moveOrder(layer.id, 'up')}
                          className="w-7 h-7 flex items-center justify-center rounded hover:bg-white/10 text-[#9E9B93] cursor-pointer"
                          title="Monter"
                        >
                          <ChevronUp size={14} />
                        </button>
                        <button
                          onClick={() => moveOrder(layer.id, 'down')}
                          className="w-7 h-7 flex items-center justify-center rounded hover:bg-white/10 text-[#9E9B93] cursor-pointer"
                          title="Descendre"
                        >
                          <ChevronDown size={14} />
                        </button>
                        <button
                          onClick={() =>
                            commitLayers(
                              project.layers.map((l) =>
                                l.id === layer.id ? {...l, visible: !l.visible} : l,
                              ),
                            )
                          }
                          className="w-7 h-7 flex items-center justify-center rounded hover:bg-white/10 text-[#9E9B93] cursor-pointer"
                          title="Visibilité"
                        >
                          {layer.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                        </button>
                        <button
                          onClick={() =>
                            commitLayers(
                              project.layers.map((l) =>
                                l.id === layer.id ? {...l, locked: !l.locked} : l,
                              ),
                            )
                          }
                          className="w-7 h-7 flex items-center justify-center rounded hover:bg-white/10 text-[#9E9B93] cursor-pointer"
                          title="Verrouiller"
                        >
                          {layer.locked ? <Lock size={14} /> : <Unlock size={14} />}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeSheet === 'props' && (
                <div className="space-y-4">
                  {/* Fond du projet */}
                  <div className="space-y-2 pb-3 border-b hairline-soft">
                    <label className="text-xs text-[#9E9B93] block">Fond du canevas</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={project.backgroundColor}
                        onChange={(e) =>
                          setProject((p) => ({...p, backgroundColor: e.target.value}))
                        }
                        className="w-10 h-9 rounded border hairline-soft bg-transparent cursor-pointer"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {COLOR_SWATCHES.slice(0, 6).map((hex) => (
                          <button
                            key={hex}
                            onClick={() =>
                              setProject((p) => ({...p, backgroundColor: hex}))
                            }
                            style={{backgroundColor: hex}}
                            className="w-6 h-6 rounded border border-white/20 cursor-pointer"
                            aria-label={`Fond ${hex}`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {!selectedLayer ? (
                    <p className="text-xs text-[#9E9B93] py-4">
                      Sélectionnez un élément sur le canevas ou via l’onglet Calques pour
                      le personnaliser.
                    </p>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={duplicateSelected}
                          className="flex-1 h-9 rounded-lg bg-[#161820] border hairline-soft text-xs font-medium flex items-center justify-center gap-1.5 hover:border-[#D4AF37]/60 cursor-pointer"
                        >
                          <Copy size={14} /> Dupliquer
                        </button>
                        <button
                          onClick={deleteSelected}
                          className="flex-1 h-9 rounded-lg bg-[#2A1414] border border-red-500/30 text-red-300 text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-red-500/20 cursor-pointer"
                        >
                          <Trash2 size={14} /> Supprimer
                        </button>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between text-xs text-[#9E9B93]">
                          <span>Opacité</span>
                          <span className="font-mono-nums">
                            {Math.round(selectedLayer.opacity * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.05}
                          value={selectedLayer.opacity}
                          onChange={(e) =>
                            updateSelected((l) => ({
                              ...l,
                              opacity: Number(e.target.value),
                            }))
                          }
                          className="w-full accent-[#D4AF37]"
                        />
                      </div>

                      {selectedLayer.type === 'text' && (
                        <div className="space-y-3 pt-2 border-t hairline-soft">
                          <div className="space-y-1.5">
                            <label className="text-xs text-[#9E9B93]">Texte</label>
                            <textarea
                              rows={3}
                              value={selectedLayer.text}
                              onChange={(e) =>
                                updateSelected((l) =>
                                  l.type === 'text' ? {...l, text: e.target.value} : l,
                                )
                              }
                              className="w-full rounded-lg bg-[#07070A] border hairline-soft px-3 py-2 text-sm text-[#F4F2EC]"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs text-[#9E9B93]">Police</label>
                            <select
                              value={selectedLayer.fontFamily}
                              onChange={(e) =>
                                updateSelected((l) =>
                                  l.type === 'text'
                                    ? {...l, fontFamily: e.target.value}
                                    : l,
                                )
                              }
                              className="w-full rounded-lg bg-[#07070A] border hairline-soft px-3 py-2 text-xs text-[#F4F2EC]"
                            >
                              {STUDIO_FONTS.map((f) => (
                                <option key={f.value} value={f.value}>
                                  {f.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex justify-between text-xs text-[#9E9B93]">
                              <span>Taille</span>
                              <span className="font-mono-nums">
                                {selectedLayer.fontSize} px
                              </span>
                            </div>
                            <input
                              type="range"
                              min={16}
                              max={340}
                              value={selectedLayer.fontSize}
                              onChange={(e) =>
                                updateSelected((l) =>
                                  l.type === 'text'
                                    ? {...l, fontSize: Number(e.target.value)}
                                    : l,
                                )
                              }
                              className="w-full accent-[#D4AF37]"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs text-[#9E9B93]">Couleur</label>
                            <div className="flex items-center gap-2">
                              <input
                                type="color"
                                value={selectedLayer.color}
                                onChange={(e) =>
                                  updateSelected((l) =>
                                    l.type === 'text' ? {...l, color: e.target.value} : l,
                                  )
                                }
                                className="w-10 h-9 rounded border hairline-soft bg-transparent cursor-pointer"
                              />
                              <div className="flex flex-wrap gap-1.5">
                                {COLOR_SWATCHES.map((hex) => (
                                  <button
                                    key={hex}
                                    onClick={() =>
                                      updateSelected((l) =>
                                        l.type === 'text' ? {...l, color: hex} : l,
                                      )
                                    }
                                    style={{backgroundColor: hex}}
                                    className="w-6 h-6 rounded border border-white/20 cursor-pointer"
                                  />
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              onClick={() =>
                                updateSelected((l) =>
                                  l.type === 'text' ? {...l, bold: !l.bold} : l,
                                )
                              }
                              className={`h-9 rounded-lg text-xs font-semibold border cursor-pointer ${
                                selectedLayer.bold
                                  ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E8D08B]'
                                  : 'bg-[#161820] hairline-soft text-[#9E9B93]'
                              }`}
                            >
                              Gras
                            </button>
                            <button
                              onClick={() =>
                                updateSelected((l) =>
                                  l.type === 'text' ? {...l, italic: !l.italic} : l,
                                )
                              }
                              className={`h-9 rounded-lg text-xs italic border cursor-pointer ${
                                selectedLayer.italic
                                  ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E8D08B]'
                                  : 'bg-[#161820] hairline-soft text-[#9E9B93]'
                              }`}
                            >
                              Italique
                            </button>
                            <button
                              onClick={() =>
                                updateSelected((l) =>
                                  l.type === 'text' ? {...l, shadow: !l.shadow} : l,
                                )
                              }
                              className={`h-9 rounded-lg text-xs border cursor-pointer ${
                                selectedLayer.shadow
                                  ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E8D08B]'
                                  : 'bg-[#161820] hairline-soft text-[#9E9B93]'
                              }`}
                            >
                              Ombre
                            </button>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            {(
                              [
                                ['left', 'Gauche'],
                                ['center', 'Centre'],
                                ['right', 'Droite'],
                              ] as const
                            ).map(([al, lbl]) => (
                              <button
                                key={al}
                                onClick={() =>
                                  updateSelected((l) =>
                                    l.type === 'text' ? {...l, align: al} : l,
                                  )
                                }
                                className={`h-9 rounded-lg text-xs border cursor-pointer ${
                                  selectedLayer.align === al
                                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E8D08B]'
                                    : 'bg-[#161820] hairline-soft text-[#9E9B93]'
                                }`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {selectedLayer.type === 'shape' && (
                        <div className="space-y-3 pt-2 border-t hairline-soft">
                          <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                              <label className="text-xs text-[#9E9B93]">Remplissage</label>
                              <input
                                type="color"
                                value={
                                  selectedLayer.fill === 'transparent'
                                    ? '#07070A'
                                    : selectedLayer.fill
                                }
                                onChange={(e) =>
                                  updateSelected((l) =>
                                    l.type === 'shape' ? {...l, fill: e.target.value} : l,
                                  )
                                }
                                className="w-full h-9 rounded border hairline-soft bg-transparent cursor-pointer"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs text-[#9E9B93]">Contour</label>
                              <input
                                type="color"
                                value={
                                  selectedLayer.stroke === 'transparent'
                                    ? '#D4AF37'
                                    : selectedLayer.stroke
                                }
                                onChange={(e) =>
                                  updateSelected((l) =>
                                    l.type === 'shape'
                                      ? {...l, stroke: e.target.value}
                                      : l,
                                  )
                                }
                                className="w-full h-9 rounded border hairline-soft bg-transparent cursor-pointer"
                              />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <div className="flex justify-between text-xs text-[#9E9B93]">
                              <span>Épaisseur contour</span>
                              <span className="font-mono-nums">
                                {selectedLayer.strokeWidth} px
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={28}
                              value={selectedLayer.strokeWidth}
                              onChange={(e) =>
                                updateSelected((l) =>
                                  l.type === 'shape'
                                    ? {...l, strokeWidth: Number(e.target.value)}
                                    : l,
                                )
                              }
                              className="w-full accent-[#D4AF37]"
                            />
                          </div>
                          <button
                            onClick={() =>
                              updateSelected((l) =>
                                l.type === 'shape'
                                  ? {
                                      ...l,
                                      fill:
                                        l.fill === 'transparent'
                                          ? '#D4AF37'
                                          : 'transparent',
                                    }
                                  : l,
                              )
                            }
                            className="w-full h-9 rounded-lg bg-[#161820] border hairline-soft text-xs cursor-pointer"
                          >
                            {selectedLayer.fill === 'transparent'
                              ? 'Activer le remplissage'
                              : 'Rendre le fond transparent'}
                          </button>
                        </div>
                      )}

                      {selectedLayer.type === 'image' && (
                        <div className="space-y-4 pt-2 border-t hairline-soft">
                          <div className="space-y-2.5">
                            <p className="text-xs font-semibold text-[#E8D08B]">
                              Retouche photo
                            </p>
                            {(
                              [
                                ['brightness', 'Luminosité', 40, 160, '%'],
                                ['contrast', 'Contraste', 40, 160, '%'],
                                ['saturation', 'Saturation', 0, 200, '%'],
                                ['sepia', 'Ton chaud (Sépia)', 0, 100, '%'],
                                ['blur', 'Flou doux', 0, 10, 'px'],
                              ] as const
                            ).map(([field, label, min, max, unit]) => (
                              <div key={field} className="space-y-1">
                                <div className="flex justify-between text-xs text-[#9E9B93]">
                                  <span>{label}</span>
                                  <span className="font-mono-nums">
                                    {selectedLayer[field] ?? 0}
                                    {unit}
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={min}
                                  max={max}
                                  value={selectedLayer[field] ?? (field === 'saturation' ? 100 : 0)}
                                  onChange={(e) =>
                                    updateSelected((l) =>
                                      l.type === 'image'
                                        ? {...l, [field]: Number(e.target.value)}
                                        : l,
                                    )
                                  }
                                  className="w-full accent-[#D4AF37]"
                                />
                              </div>
                            ))}
                            <button
                              onClick={() =>
                                updateSelected((l) =>
                                  l.type === 'image'
                                    ? {...l, grayscale: !l.grayscale}
                                    : l,
                                )
                              }
                              className={`w-full h-9 rounded-lg text-xs border cursor-pointer ${
                                selectedLayer.grayscale
                                  ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E8D08B]'
                                  : 'bg-[#161820] hairline-soft text-[#9E9B93]'
                              }`}
                            >
                              Noir et blanc
                            </button>
                          </div>

                          {/* Suppression d'arrière-plan locale */}
                          <div className="space-y-2.5 pt-3 border-t hairline-soft">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-semibold text-[#E8D08B] inline-flex items-center gap-1.5">
                                <Eraser size={14} /> Suppression d’arrière-plan
                              </p>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                onClick={() => setCutoutMode('auto-corners')}
                                className={`h-8 rounded-lg text-[11px] border cursor-pointer ${
                                  cutoutMode === 'auto-corners'
                                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E8D08B]'
                                    : 'bg-[#161820] hairline-soft text-[#9E9B93]'
                                }`}
                              >
                                Contour auto
                              </button>
                              <button
                                onClick={() => setCutoutMode('color-key')}
                                className={`h-8 rounded-lg text-[11px] border cursor-pointer ${
                                  cutoutMode === 'color-key'
                                    ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E8D08B]'
                                    : 'bg-[#161820] hairline-soft text-[#9E9B93]'
                                }`}
                              >
                                Couleur unie
                              </button>
                            </div>

                            {cutoutMode === 'color-key' && (
                              <div className="flex items-center justify-between gap-2 text-xs text-[#9E9B93]">
                                <span>Couleur à retirer</span>
                                <input
                                  type="color"
                                  value={cutoutColor}
                                  onChange={(e) => setCutoutColor(e.target.value)}
                                  className="w-10 h-8 rounded border hairline-soft bg-transparent cursor-pointer"
                                />
                              </div>
                            )}

                            <div className="space-y-1">
                              <div className="flex justify-between text-xs text-[#9E9B93]">
                                <span>Tolérance</span>
                                <span className="font-mono-nums">{cutoutTolerance}</span>
                              </div>
                              <input
                                type="range"
                                min={10}
                                max={110}
                                value={cutoutTolerance}
                                onChange={(e) => setCutoutTolerance(Number(e.target.value))}
                                className="w-full accent-[#D4AF37]"
                              />
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-xs text-[#9E9B93]">
                                <span>Adoucissement bords</span>
                                <span className="font-mono-nums">{cutoutFeather}</span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={30}
                                value={cutoutFeather}
                                onChange={(e) => setCutoutFeather(Number(e.target.value))}
                                className="w-full accent-[#D4AF37]"
                              />
                            </div>

                            <div className="flex gap-2">
                              <button
                                onClick={handleRemoveBackground}
                                disabled={cutoutBusy}
                                className="flex-1 h-9 rounded-lg gold-gradient-bg text-[#07070A] font-semibold text-xs cursor-pointer disabled:opacity-50"
                              >
                                {cutoutBusy ? 'Traitement…' : 'Retirer le fond'}
                              </button>
                              {selectedLayer.originalSrc && (
                                <button
                                  onClick={handleRestoreOriginalImage}
                                  className="h-9 px-3 rounded-lg bg-[#161820] border hairline-soft text-[#9E9B93] hover:text-[#F4F2EC] cursor-pointer"
                                  title="Restaurer l'image originale"
                                >
                                  <RotateCcw size={14} />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Barre inférieure Android tactile */}
      <nav className="md:hidden shrink-0 h-16 pb-[env(safe-area-inset-bottom)] bg-[#0F1015] border-t hairline-gold grid grid-cols-4">
        {[
          {id: 'add' as ToolSheet, label: 'Ajouter', icon: <Plus size={20} />},
          {id: 'media' as ToolSheet, label: 'Photos', icon: <ImageIcon size={20} />},
          {
            id: 'props' as ToolSheet,
            label: 'Retouche',
            icon: <SlidersHorizontal size={20} />,
          },
          {id: 'layers' as ToolSheet, label: 'Calques', icon: <Layers size={20} />},
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveSheet((cur) => (cur === item.id ? 'none' : item.id))}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
              activeSheet === item.id
                ? 'text-[#E8D08B] bg-[#D4AF37]/10'
                : 'text-[#9E9B93]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleImportPhoto}
      />

      {previewOpen && (
        <PreviewModal project={project} onClose={() => setPreviewOpen(false)} />
      )}
    </div>
  );
};

const PreviewModal: React.FC<{project: StudioProject; onClose: () => void}> = ({
  project,
  onClose,
}) => {
  const [url, setUrl] = useState('');

  useEffect(() => {
    let active = true;
    renderProjectToOffscreenCanvas(project, 0.75, false).then((c) => {
      if (active) setUrl(c.toDataURL('image/png'));
    });
    return () => {
      active = false;
    };
  }, [project]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl bg-[#0F1015] border hairline-gold rounded-2xl p-4 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-semibold text-[#F4F2EC]">{project.name}</span>
            <span className="text-[#9E9B93] font-mono-nums">
              {project.width} × {project.height} px
            </span>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-white/10 cursor-pointer"
          >
            <X size={19} />
          </button>
        </div>
        <div className="flex items-center justify-center max-h-[75dvh] overflow-hidden rounded-xl bg-[#07070A] p-2">
          {url ? (
            <img
              src={url}
              alt={project.name}
              className="max-h-[72dvh] w-auto object-contain rounded"
            />
          ) : (
            <p className="text-xs text-[#9E9B93] py-12">Préparation de l’aperçu…</p>
          )}
        </div>
      </div>
    </div>
  );
};
