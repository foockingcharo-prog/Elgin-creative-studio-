import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Music,
  Pause,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {TEMPLATE_IMAGES} from '../data/formatsAndTemplates';
import {triggerBlobDownload} from '../services/exportService';
import {saveExportRecord, saveVideoProject} from '../services/storage';
import {
  StoredExport,
  StoredVideoProject,
  VideoClip,
  VideoTransition,
} from '../types/studio';

interface VideoStudioProps {
  onBack: () => void;
  onVideoSaved: (video: StoredVideoProject) => void;
  onExported: (record: StoredExport) => void;
}

const ASPECT_DIMS: Record<'9:16' | '16:9' | '1:1', {w: number; h: number; label: string}> = {
  '9:16': {w: 720, h: 1280, label: 'TikTok / Story 9:16'},
  '16:9': {w: 1280, h: 720, label: 'YouTube 16:9'},
  '1:1': {w: 720, h: 720, label: 'Carré 1:1'},
};

export const VideoStudio: React.FC<VideoStudioProps> = ({
  onBack,
  onVideoSaved,
  onExported,
}) => {
  const [name, setName] = useState('Mon montage Elgin');
  const [aspect, setAspect] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [clips, setClips] = useState<VideoClip[]>([
    {
      id: 'clip_intro',
      name: 'Ouverture Parfum',
      mediaType: 'image',
      src: TEMPLATE_IMAGES.story,
      sourceDuration: 4,
      trimStart: 0,
      trimEnd: 3.5,
      overlayText: 'MAISON ELGIN',
      textPosition: 'center',
      textColor: '#F4F2EC',
      transition: 'fade',
    },
    {
      id: 'clip_second',
      name: 'Détail Gala',
      mediaType: 'image',
      src: TEMPLATE_IMAGES.gala,
      sourceDuration: 4,
      trimStart: 0,
      trimEnd: 3.5,
      overlayText: 'Nouvelle Collection 2026',
      textPosition: 'bottom',
      textColor: '#E8D08B',
      transition: 'zoom',
    },
  ]);
  const [selectedClipId, setSelectedClipId] = useState<string>('clip_intro');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string>('');
  const [audioVolume, setAudioVolume] = useState(0.8);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const videoCacheRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const playRafRef = useRef<number | null>(null);

  const dims = ASPECT_DIMS[aspect];

  const totalDuration = useMemo(
    () =>
      clips.reduce(
        (sum, c) => sum + Math.max(0.5, c.trimEnd - c.trimStart),
        0,
      ),
    [clips],
  );

  const selectedClip = useMemo(
    () => clips.find((c) => c.id === selectedClipId) ?? clips[0] ?? null,
    [clips, selectedClipId],
  );

  // Locate clip and local progress at timestamp t
  const getClipAtTime = useCallback(
    (t: number) => {
      let acc = 0;
      for (let i = 0; i < clips.length; i++) {
        const c = clips[i];
        const dur = Math.max(0.5, c.trimEnd - c.trimStart);
        if (t <= acc + dur || i === clips.length - 1) {
          return {clip: c, index: i, localTime: Math.max(0, t - acc), duration: dur};
        }
        acc += dur;
      }
      return null;
    },
    [clips],
  );

  const renderFrame = useCallback(
    (t: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#07070A';
      ctx.fillRect(0, 0, dims.w, dims.h);

      const entry = getClipAtTime(t);
      if (!entry) return;
      const {clip, localTime, duration} = entry;
      const progress = Math.max(0, Math.min(1, localTime / duration));
      const fadeZone = Math.min(0.6, duration * 0.25);

      let alpha = 1;
      let scale = 1;
      let offsetX = 0;

      if (clip.transition === 'fade') {
        if (localTime < fadeZone) alpha = localTime / fadeZone;
        else if (duration - localTime < fadeZone)
          alpha = (duration - localTime) / fadeZone;
      } else if (clip.transition === 'zoom') {
        scale = 1 + progress * 0.08;
      } else if (clip.transition === 'slide') {
        if (localTime < fadeZone) {
          offsetX = (1 - localTime / fadeZone) * dims.w * 0.25;
          alpha = localTime / fadeZone;
        }
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(dims.w / 2 + offsetX, dims.h / 2);
      ctx.scale(scale, scale);

      const drawCover = (
        el: HTMLImageElement | HTMLVideoElement,
        nw: number,
        nh: number,
      ) => {
        if (!nw || !nh) return;
        const srcR = nw / nh;
        const dstR = dims.w / dims.h;
        let sx = 0;
        let sy = 0;
        let sw = nw;
        let sh = nh;
        if (srcR > dstR) {
          sw = nh * dstR;
          sx = (nw - sw) / 2;
        } else {
          sh = nw / dstR;
          sy = (nh - sh) / 2;
        }
        ctx.drawImage(el, sx, sy, sw, sh, -dims.w / 2, -dims.h / 2, dims.w, dims.h);
      };

      if (clip.mediaType === 'image') {
        let img = imgCacheRef.current.get(clip.src);
        if (!img) {
          img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => renderFrame(currentTime);
          img.src = clip.src;
          imgCacheRef.current.set(clip.src, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          drawCover(img, img.naturalWidth, img.naturalHeight);
        }
      } else {
        const vid = videoCacheRef.current.get(clip.src);
        if (vid && vid.readyState >= 2) {
          const targetTime = clip.trimStart + localTime;
          if (!isPlaying && !isExporting && Math.abs(vid.currentTime - targetTime) > 0.15) {
            vid.currentTime = targetTime;
          }
          drawCover(vid, vid.videoWidth, vid.videoHeight);
        }
      }

      ctx.restore();

      // Subtle contrast scrim + overlay text
      if (clip.overlayText.trim()) {
        ctx.save();
        const fontSize = Math.round(dims.w * 0.068);
        ctx.font = `700 ${fontSize}px "Playfair Display", Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const y =
          clip.textPosition === 'top'
            ? dims.h * 0.18
            : clip.textPosition === 'bottom'
              ? dims.h * 0.8
              : dims.h * 0.5;

        const grad = ctx.createLinearGradient(0, y - fontSize * 1.6, 0, y + fontSize * 1.6);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.5, 'rgba(7,7,10,0.68)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, y - fontSize * 1.6, dims.w, fontSize * 3.2);

        ctx.shadowColor = 'rgba(0,0,0,0.75)';
        ctx.shadowBlur = 14;
        ctx.fillStyle = clip.textColor;
        ctx.fillText(clip.overlayText, dims.w / 2, y, dims.w * 0.86);
        ctx.restore();
      }
    },
    [dims, getClipAtTime, currentTime, isPlaying, isExporting],
  );

  useEffect(() => {
    renderFrame(currentTime);
  }, [renderFrame, currentTime, clips, aspect]);

  useEffect(() => {
    if (!isPlaying) {
      if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
      audioElRef.current?.pause();
      return;
    }

    const startWall = performance.now() - currentTime * 1000;
    if (audioElRef.current && audioUrl) {
      audioElRef.current.volume = audioVolume;
      audioElRef.current.currentTime = currentTime;
      audioElRef.current.play().catch(() => {});
    }

    const tick = (now: number) => {
      const elapsed = (now - startWall) / 1000;
      if (elapsed >= totalDuration) {
        setCurrentTime(0);
        setIsPlaying(false);
        return;
      }
      const active = getClipAtTime(elapsed);
      if (active?.clip.mediaType === 'video') {
        const vid = videoCacheRef.current.get(active.clip.src);
        if (vid && vid.paused) {
          vid.currentTime = active.clip.trimStart + active.localTime;
          vid.play().catch(() => {});
        }
      }
      setCurrentTime(elapsed);
      playRafRef.current = requestAnimationFrame(tick);
    };
    playRafRef.current = requestAnimationFrame(tick);

    return () => {
      if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, totalDuration]);

  const handleImportMedia = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const url = URL.createObjectURL(file);
    if (file.type.startsWith('video/')) {
      const vid = document.createElement('video');
      vid.src = url;
      vid.muted = true;
      vid.playsInline = true;
      await new Promise<void>((resolve) => {
        vid.onloadedmetadata = () => resolve();
        vid.onerror = () => resolve();
      });
      videoCacheRef.current.set(url, vid);
      const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 5;
      const newClip: VideoClip = {
        id: `clip_${Date.now()}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        mediaType: 'video',
        src: url,
        sourceDuration: Number(dur.toFixed(1)),
        trimStart: 0,
        trimEnd: Number(Math.min(dur, 10).toFixed(1)),
        overlayText: '',
        textPosition: 'bottom',
        textColor: '#F4F2EC',
        transition: 'fade',
      };
      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
    } else {
      const newClip: VideoClip = {
        id: `clip_${Date.now()}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        mediaType: 'image',
        src: url,
        sourceDuration: 10,
        trimStart: 0,
        trimEnd: 3.5,
        overlayText: '',
        textPosition: 'bottom',
        textColor: '#F4F2EC',
        transition: 'zoom',
      };
      setClips((prev) => [...prev, newClip]);
      setSelectedClipId(newClip.id);
    }
  };

  const handleImportAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    const url = URL.createObjectURL(file);
    setAudioUrl(url);
    setAudioName(file.name.replace(/\.[^.]+$/, ''));
  };

  const updateClip = (id: string, patch: Partial<VideoClip>) => {
    setClips((prev) => prev.map((c) => (c.id === id ? {...c, ...patch} : c)));
  };

  const moveClip = (id: string, dir: -1 | 1) => {
    setClips((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const removeClip = (id: string) => {
    if (clips.length <= 1) return;
    setClips((prev) => prev.filter((c) => c.id !== id));
    if (selectedClipId === id) {
      const remaining = clips.find((c) => c.id !== id);
      if (remaining) setSelectedClipId(remaining.id);
    }
  };

  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || clips.length === 0) return;
    setIsPlaying(false);
    setIsExporting(true);
    setExportProgress(0);
    setExportError(null);

    try {
      if (typeof MediaRecorder === 'undefined') {
        throw new Error(
          'L’enregistrement vidéo intégré n’est pas pris en charge par ce navigateur.',
        );
      }

      const stream = canvas.captureStream(25);
      // Try native MP4 first, fall back to WebM cleanly
      const candidates = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp9',
        'video/webm',
      ];
      const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
      const isMp4 = mimeType.includes('mp4');
      const ext = isMp4 ? 'mp4' : 'webm';

      const recorder = new MediaRecorder(
        stream,
        mimeType ? {mimeType, videoBitsPerSecond: 2_500_000} : undefined,
      );
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () =>
          resolve(new Blob(chunks, {type: mimeType || 'video/webm'}));
      });

      recorder.start();
      const fps = 25;
      const stepMs = 1000 / fps;
      const startTime = performance.now();

      await new Promise<void>((resolve) => {
        const timer = window.setInterval(() => {
          const elapsed = (performance.now() - startTime) / 1000;
          if (elapsed >= totalDuration) {
            window.clearInterval(timer);
            renderFrame(totalDuration - 0.01);
            setExportProgress(100);
            resolve();
            return;
          }
          renderFrame(elapsed);
          setExportProgress(Math.min(99, Math.round((elapsed / totalDuration) * 100)));
        }, stepMs);
      });

      recorder.stop();
      const blob = await donePromise;
      const previewDataUrl = canvas.toDataURL('image/jpeg', 0.72);
      const safeName =
        name
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/gi, '-')
          .replace(/^-|-$/g, '') || 'elgin-video';

      const now = Date.now();
      const videoRecord: StoredVideoProject = {
        id: `vid_${now}`,
        name,
        aspectRatio: aspect,
        clips,
        audioName: audioName || undefined,
        audioVolume,
        previewDataUrl,
        exportedBlob: blob,
        exportedMime: mimeType || 'video/webm',
        createdAt: now,
        updatedAt: now,
      };
      await saveVideoProject(videoRecord);
      onVideoSaved(videoRecord);

      const exportRecord: StoredExport = {
        id: `exp_${now}`,
        projectId: videoRecord.id,
        projectName: name,
        format: ext,
        width: dims.w,
        height: dims.h,
        sizeBytes: blob.size,
        previewDataUrl,
        blob,
        createdAt: now,
      };
      await saveExportRecord(exportRecord);
      onExported(exportRecord);

      triggerBlobDownload(blob, `${safeName}.${ext}`);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error ? err.message : 'Erreur lors de l’export vidéo.',
      );
    } finally {
      setIsExporting(false);
      setExportProgress(0);
    }
  };

  return (
    <div className="flex flex-col min-h-[100dvh] bg-[#07070A]">
      <header className="shrink-0 h-14 px-3 md:px-6 bg-[#0F1015] border-b hairline-gold flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onBack}
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#E8D08B] hover:bg-white/5 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="bg-transparent border border-transparent focus:border-[#D4AF37] rounded-lg px-2 py-1 text-sm font-semibold text-[#F4F2EC] truncate max-w-[160px] sm:max-w-[260px]"
            aria-label="Nom du montage vidéo"
          />
        </div>
        <button
          onClick={handleExportVideo}
          disabled={isExporting}
          className="gold-gradient-bg text-[#07070A] font-semibold text-xs sm:text-sm px-4 h-9 sm:h-10 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Download size={15} />
          <span>{isExporting ? `Export ${exportProgress}%` : 'Exporter vidéo'}</span>
        </button>
      </header>

      <div className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Moniteur vidéo */}
        <section className="lg:col-span-7 flex flex-col items-center gap-4 bg-[#0F1015] border hairline-soft rounded-2xl p-4">
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(['9:16', '16:9', '1:1'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setAspect(r)}
                  className={`px-3 h-8 rounded-lg text-xs font-medium border whitespace-nowrap cursor-pointer ${
                    aspect === r
                      ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8D08B]'
                      : 'bg-[#161820] hairline-soft text-[#9E9B93]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono-nums text-[#9E9B93]">
              {currentTime.toFixed(1)}s / {totalDuration.toFixed(1)}s
            </span>
          </div>

          <div className="w-full flex justify-center bg-[#07070A] rounded-xl p-3 max-h-[54dvh] overflow-hidden">
            <canvas
              ref={canvasRef}
              width={dims.w}
              height={dims.h}
              className="max-h-[48dvh] w-auto rounded-lg border border-white/10"
            />
          </div>

          {exportError && (
            <p className="text-xs text-red-300 bg-[#2A1414] border border-red-500/30 rounded-lg px-3 py-2 w-full">
              {exportError}
            </p>
          )}

          {/* Transport lecture */}
          <div className="w-full flex items-center gap-3">
            <button
              onClick={() => setIsPlaying((p) => !p)}
              className="w-11 h-11 rounded-lg gold-gradient-bg text-[#07070A] flex items-center justify-center shrink-0 cursor-pointer"
              aria-label={isPlaying ? 'Pause' : 'Lecture'}
            >
              {isPlaying ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <input
              type="range"
              min={0}
              max={Math.max(0.5, totalDuration)}
              step={0.05}
              value={currentTime}
              onChange={(e) => {
                setIsPlaying(false);
                setCurrentTime(Number(e.target.value));
              }}
              className="flex-1 accent-[#D4AF37]"
            />
          </div>

          {/* Timeline des séquences */}
          <div className="w-full space-y-2 pt-2 border-t hairline-soft">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#E8D08B] inline-flex items-center gap-1.5">
                <Film size={14} /> Séquences ({clips.length})
              </span>
              <button
                onClick={() => mediaInputRef.current?.click()}
                className="text-xs font-medium text-[#E8D08B] inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                <Plus size={14} /> Ajouter clip / photo
              </button>
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {clips.map((clip, i) => {
                const dur = Math.max(0.5, clip.trimEnd - clip.trimStart);
                return (
                  <button
                    key={clip.id}
                    onClick={() => setSelectedClipId(clip.id)}
                    className={`shrink-0 w-36 rounded-lg p-2 border text-left transition-colors cursor-pointer ${
                      selectedClip?.id === clip.id
                        ? 'bg-[#D4AF37]/15 border-[#D4AF37]'
                        : 'bg-[#161820] hairline-soft'
                    }`}
                  >
                    <div className="text-[11px] font-semibold truncate text-[#F4F2EC]">
                      {i + 1}. {clip.name}
                    </div>
                    <div className="text-[11px] font-mono-nums text-[#9E9B93] mt-0.5">
                      {dur.toFixed(1)}s · {clip.transition}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Panneau d'édition du clip & musique */}
        <aside className="lg:col-span-5 bg-[#0F1015] border hairline-soft rounded-2xl p-5 space-y-5">
          {selectedClip && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b hairline-soft">
                <h2 className="text-sm font-semibold text-[#E8D08B] truncate">
                  Clip : {selectedClip.name}
                </h2>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => moveClip(selectedClip.id, -1)}
                    className="w-8 h-8 rounded-lg bg-[#161820] flex items-center justify-center text-[#F4F2EC] cursor-pointer"
                    title="Avancer"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    onClick={() => moveClip(selectedClip.id, 1)}
                    className="w-8 h-8 rounded-lg bg-[#161820] flex items-center justify-center text-[#F4F2EC] cursor-pointer"
                    title="Reculer"
                  >
                    <ChevronRight size={15} />
                  </button>
                  <button
                    onClick={() => removeClip(selectedClip.id)}
                    disabled={clips.length <= 1}
                    className="w-8 h-8 rounded-lg bg-[#2A1414] text-red-300 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    title="Supprimer le clip"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[#9E9B93]">
                  <span>Durée du clip (découpage fin)</span>
                  <span className="font-mono-nums">
                    {(selectedClip.trimEnd - selectedClip.trimStart).toFixed(1)} s
                  </span>
                </div>
                <input
                  type="range"
                  min={selectedClip.trimStart + 0.5}
                  max={Math.max(selectedClip.sourceDuration, 12)}
                  step={0.1}
                  value={selectedClip.trimEnd}
                  onChange={(e) =>
                    updateClip(selectedClip.id, {trimEnd: Number(e.target.value)})
                  }
                  className="w-full accent-[#D4AF37]"
                />
              </div>

              {selectedClip.mediaType === 'video' && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-[#9E9B93]">
                    <span>Point d’entrée vidéo</span>
                    <span className="font-mono-nums">
                      {selectedClip.trimStart.toFixed(1)} s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, selectedClip.trimEnd - 0.5)}
                    step={0.1}
                    value={selectedClip.trimStart}
                    onChange={(e) =>
                      updateClip(selectedClip.id, {trimStart: Number(e.target.value)})
                    }
                    className="w-full accent-[#D4AF37]"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs text-[#9E9B93] block">Transition</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['none', 'Coupe'],
                      ['fade', 'Fondu'],
                      ['zoom', 'Zoom'],
                      ['slide', 'Glisse'],
                    ] as Array<[VideoTransition, string]>
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      onClick={() => updateClip(selectedClip.id, {transition: val})}
                      className={`h-9 rounded-lg text-xs border cursor-pointer ${
                        selectedClip.transition === val
                          ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#E8D08B]'
                          : 'bg-[#161820] hairline-soft text-[#9E9B93]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs text-[#9E9B93] block">Texte à l’écran</label>
                <input
                  value={selectedClip.overlayText}
                  onChange={(e) =>
                    updateClip(selectedClip.id, {overlayText: e.target.value})
                  }
                  placeholder="Titre ou sous-titre du plan"
                  className="w-full rounded-lg bg-[#07070A] border hairline-soft px-3 py-2 text-sm text-[#F4F2EC]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs text-[#9E9B93]">Position texte</label>
                  <select
                    value={selectedClip.textPosition}
                    onChange={(e) =>
                      updateClip(selectedClip.id, {
                        textPosition: e.target.value as 'top' | 'center' | 'bottom',
                      })
                    }
                    className="w-full rounded-lg bg-[#07070A] border hairline-soft px-3 py-2 text-xs text-[#F4F2EC]"
                  >
                    <option value="top">Haut</option>
                    <option value="center">Centre</option>
                    <option value="bottom">Bas</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-[#9E9B93]">Couleur texte</label>
                  <input
                    type="color"
                    value={selectedClip.textColor}
                    onChange={(e) =>
                      updateClip(selectedClip.id, {textColor: e.target.value})
                    }
                    className="w-full h-9 rounded border hairline-soft bg-transparent cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Piste audio / musique */}
          <div className="pt-4 border-t hairline-soft space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E8D08B] inline-flex items-center gap-1.5">
                <Music size={14} /> Musique de fond
              </span>
              <button
                onClick={() => audioInputRef.current?.click()}
                className="text-xs text-[#E8D08B] hover:underline cursor-pointer"
              >
                {audioName ? 'Changer' : 'Importer audio'}
              </button>
            </div>
            {audioName ? (
              <div className="space-y-2">
                <p className="text-xs text-[#F4F2EC] truncate">{audioName}</p>
                <div className="flex justify-between text-xs text-[#9E9B93]">
                  <span>Volume</span>
                  <span className="font-mono-nums">{Math.round(audioVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audioVolume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setAudioVolume(v);
                    if (audioElRef.current) audioElRef.current.volume = v;
                  }}
                  className="w-full accent-[#D4AF37]"
                />
              </div>
            ) : (
              <p className="text-xs text-[#9E9B93]">
                Importez un fichier MP3 ou WAV pour synchroniser la bande-son pendant la
                lecture.
              </p>
            )}
          </div>

          <p className="text-xs text-[#9E9B93] pt-2 border-t hairline-soft leading-relaxed">
            L’export enregistre directement le flux vidéo au format MP4 si pris en charge
            par votre navigateur, sinon en WebM haute qualité.
          </p>
        </aside>
      </div>

      <input
        ref={mediaInputRef}
        type="file"
        accept="video/*,image/*"
        className="hidden"
        onChange={handleImportMedia}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={handleImportAudio}
      />
      {audioUrl && <audio ref={audioElRef} src={audioUrl} className="hidden" />}
    </div>
  );
};
