import React, {useEffect, useState} from 'react';
import {Film, LayoutGrid, Plus, Sparkles, WifiOff} from 'lucide-react';
import {AssistantView} from './components/AssistantView';
import {CanvasEditor} from './components/CanvasEditor';
import {Dashboard} from './components/Dashboard';
import {ExportModal} from './components/ExportModal';
import {VideoStudio} from './components/VideoStudio';
import {CANVAS_PRESETS} from './data/formatsAndTemplates';
import {useOnlineStatus} from './hooks/usePWAInstall';
import {SocialPlatform} from './services/contentAssistant';
import {
  deleteExportRecord,
  deleteImageAsset,
  deleteProject,
  deleteVideoProject,
  listExports,
  listImages,
  listProjects,
  listVideoProjects,
  saveProject,
} from './services/storage';
import {
  AppView,
  CanvasPreset,
  StoredExport,
  StoredImageAsset,
  StoredVideoProject,
  StudioProject,
  StudioTemplate,
} from './types/studio';

export const App: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [view, setView] = useState<AppView>('dashboard');

  const [projects, setProjects] = useState<StudioProject[]>([]);
  const [images, setImages] = useState<StoredImageAsset[]>([]);
  const [videos, setVideos] = useState<StoredVideoProject[]>([]);
  const [exportsList, setExportsList] = useState<StoredExport[]>([]);

  const [activeProject, setActiveProject] = useState<StudioProject | null>(null);
  const [exportTarget, setExportTarget] = useState<StudioProject | null>(null);

  useEffect(() => {
    Promise.all([
      listProjects(),
      listImages(),
      listVideoProjects(),
      listExports(),
    ])
      .then(([p, imgs, vids, exps]) => {
        setProjects(p);
        setImages(imgs);
        setVideos(vids);
        setExportsList(exps);
      })
      .catch((err) => {
        console.error('IndexedDB hydration error:', err);
      });
  }, []);

  const handleCreateBlank = async (preset: CanvasPreset) => {
    const now = Date.now();
    const project: StudioProject = {
      id: `proj_${now}`,
      name: preset.name,
      formatId: preset.id,
      category: preset.category,
      width: preset.width,
      height: preset.height,
      backgroundColor: '#0A0A0E',
      layers: [
        {
          id: `frame_${now}`,
          name: 'Cadre doré',
          type: 'shape',
          shapeKind: 'rect',
          x: Math.round(preset.width * 0.05),
          y: Math.round(preset.height * 0.05),
          width: Math.round(preset.width * 0.9),
          height: Math.round(preset.height * 0.9),
          fill: 'transparent',
          stroke: '#D4AF37',
          strokeWidth: 4,
          borderRadius: 12,
          opacity: 0.75,
          visible: true,
          locked: false,
        },
        {
          id: `txt_${now}`,
          name: 'Titre principal',
          type: 'text',
          text: 'ELGIN STUDIO',
          x: Math.round(preset.width * 0.1),
          y: Math.round(preset.height * 0.42),
          width: Math.round(preset.width * 0.8),
          height: Math.round(preset.height * 0.18),
          fontSize: Math.max(48, Math.round(preset.width * 0.085)),
          fontFamily: '"Playfair Display", Georgia, serif',
          color: '#F4F2EC',
          bold: true,
          italic: false,
          align: 'center',
          shadow: true,
          opacity: 1,
          visible: true,
          locked: false,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    await saveProject(project);
    setProjects((prev) => [project, ...prev]);
    setActiveProject(project);
    setView('editor');
  };

  const handleCreateFromTemplate = async (tpl: StudioTemplate) => {
    const now = Date.now();
    const project: StudioProject = {
      id: `proj_${now}`,
      name: tpl.title,
      formatId: tpl.formatId,
      category: tpl.category,
      width: tpl.width,
      height: tpl.height,
      backgroundColor: tpl.backgroundColor,
      layers: tpl.layers.map((l, idx) => ({
        ...l,
        id: `${l.id}_${now}_${idx}`,
      })),
      createdAt: now,
      updatedAt: now,
    };
    await saveProject(project);
    setProjects((prev) => [project, ...prev]);
    setActiveProject(project);
    setView('editor');
  };

  const handleCreateForPlatform = (platform: SocialPlatform) => {
    const map: Record<SocialPlatform, string> = {
      tiktok: 'tiktok-story',
      instagram: 'ig-portrait',
      youtube: 'yt-thumb',
      facebook: 'fb-post',
    };
    const preset =
      CANVAS_PRESETS.find((p) => p.id === map[platform]) ?? CANVAS_PRESETS[0];
    handleCreateBlank(preset);
  };

  const handleProjectSaved = (updated: StudioProject) => {
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === updated.id);
      const next = exists
        ? prev.map((p) => (p.id === updated.id ? updated : p))
        : [updated, ...prev];
      return [...next].sort((a, b) => b.updatedAt - a.updatedAt);
    });
  };

  const handleToggleFavorite = async (project: StudioProject) => {
    const updated: StudioProject = {
      ...project,
      isFavorite: !project.isFavorite,
      updatedAt: Date.now(),
    };
    await saveProject(updated);
    handleProjectSaved(updated);
  };

  return (
    <div className="min-h-[100dvh] bg-[#07070A] text-[#F4F2EC]">
      {/* Barre supérieure 3 zones stricte uniquement sur le tableau de bord */}
      {view === 'dashboard' && (
        <header className="sticky top-0 z-30 h-14 px-4 md:px-6 lg:px-8 bg-[#07070A]/92 backdrop-blur-md border-b hairline-gold flex items-center justify-between gap-8">
          <button
            onClick={() => setView('dashboard')}
            className="font-display text-lg font-semibold tracking-[0.08em] gold-gradient-text whitespace-nowrap shrink-0 cursor-pointer"
          >
            ELGIN STUDIO
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9E9B93]">
            <button
              onClick={() => setView('dashboard')}
              className="text-[#F4F2EC] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Accueil
            </button>
            <button
              onClick={() => handleCreateBlank(CANVAS_PRESETS[0])}
              className="hover:text-[#F4F2EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Éditeur
            </button>
            <button
              onClick={() => setView('video')}
              className="hover:text-[#F4F2EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Vidéo
            </button>
            <button
              onClick={() => setView('assistant')}
              className="hover:text-[#F4F2EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Assistant IA
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              onClick={() => handleCreateBlank(CANVAS_PRESETS[1])}
              className="gold-gradient-bg text-[#07070A] font-semibold text-xs px-4 h-9 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus size={14} />
              <span>Créer</span>
            </button>
          </div>
        </header>
      )}

      {view === 'dashboard' && (
        <>
          <Dashboard
            projects={projects}
            images={images}
            videos={videos}
            exportsList={exportsList}
            onCreateBlank={handleCreateBlank}
            onCreateFromTemplate={handleCreateFromTemplate}
            onOpenProject={(proj) => {
              setActiveProject(proj);
              setView('editor');
            }}
            onDeleteProject={async (id) => {
              await deleteProject(id);
              setProjects((prev) => prev.filter((p) => p.id !== id));
            }}
            onToggleFavorite={handleToggleFavorite}
            onDeleteImage={async (id) => {
              await deleteImageAsset(id);
              setImages((prev) => prev.filter((i) => i.id !== id));
            }}
            onDeleteVideo={async (id) => {
              await deleteVideoProject(id);
              setVideos((prev) => prev.filter((v) => v.id !== id));
            }}
            onDeleteExport={async (id) => {
              await deleteExportRecord(id);
              setExportsList((prev) => prev.filter((e) => e.id !== id));
            }}
            onOpenVideoStudio={() => setView('video')}
            onOpenAssistant={() => setView('assistant')}
          />

          {/* Navigation inférieure Android compacte */}
          <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 pb-[env(safe-area-inset-bottom)] bg-[#0F1015]/95 backdrop-blur-md border-t hairline-gold grid grid-cols-4">
            <button
              onClick={() => setView('dashboard')}
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#E8D08B] cursor-pointer"
            >
              <LayoutGrid size={19} />
              <span>Studio</span>
            </button>
            <button
              onClick={() => handleCreateBlank(CANVAS_PRESETS[0])}
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#9E9B93] cursor-pointer"
            >
              <Plus size={19} />
              <span>Design</span>
            </button>
            <button
              onClick={() => setView('video')}
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#9E9B93] cursor-pointer"
            >
              <Film size={19} />
              <span>Vidéo</span>
            </button>
            <button
              onClick={() => setView('assistant')}
              className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-[#9E9B93] cursor-pointer"
            >
              <Sparkles size={19} />
              <span>Assistant</span>
            </button>
          </nav>
        </>
      )}

      {view === 'editor' && activeProject && (
        <CanvasEditor
          key={activeProject.id}
          initialProject={activeProject}
          availableImages={images}
          onImageAdded={(asset) => setImages((prev) => [asset, ...prev])}
          onProjectSaved={handleProjectSaved}
          onOpenExport={(proj) => setExportTarget(proj)}
          onBack={() => setView('dashboard')}
        />
      )}

      {view === 'video' && (
        <VideoStudio
          onBack={() => setView('dashboard')}
          onVideoSaved={(vid) => setVideos((prev) => [vid, ...prev])}
          onExported={(rec) => setExportsList((prev) => [rec, ...prev])}
        />
      )}

      {view === 'assistant' && (
        <AssistantView
          isOnline={isOnline}
          onBack={() => setView('dashboard')}
          onCreateDesignForPlatform={handleCreateForPlatform}
        />
      )}

      {exportTarget && (
        <ExportModal
          project={exportTarget}
          onExported={(rec) => setExportsList((prev) => [rec, ...prev])}
          onClose={() => setExportTarget(null)}
        />
      )}

      {!isOnline && (
        <div className="fixed bottom-20 md:bottom-4 left-4 z-40 bg-[#1A160B] border hairline-gold text-[#E8D08B] text-xs px-3 py-2 rounded-lg inline-flex items-center gap-2 shadow-lg">
          <WifiOff size={14} />
          <span>Mode hors-ligne actif — vos projets restent disponibles</span>
        </div>
      )}
    </div>
  );
};

export default App;
