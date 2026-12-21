import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  Download,
  FileText,
  Film,
  Heart,
  Image as ImageIcon,
  Layers,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CANVAS_PRESETS,
  HERO_STUDIO_IMAGE,
  STUDIO_TEMPLATES,
} from '../data/formatsAndTemplates';
import {triggerBlobDownload} from '../services/exportService';
import {
  CanvasPreset,
  DashboardTab,
  StoredExport,
  StoredImageAsset,
  StoredVideoProject,
  StudioProject,
  StudioTemplate,
} from '../types/studio';
import {PWAInstallButton} from './PWAInstallButton';

interface DashboardProps {
  projects: StudioProject[];
  images: StoredImageAsset[];
  videos: StoredVideoProject[];
  exportsList: StoredExport[];
  onCreateBlank: (preset: CanvasPreset) => void;
  onCreateFromTemplate: (tpl: StudioTemplate) => void;
  onOpenProject: (project: StudioProject) => void;
  onDeleteProject: (id: string) => void;
  onToggleFavorite: (project: StudioProject) => void;
  onDeleteImage: (id: string) => void;
  onDeleteVideo: (id: string) => void;
  onDeleteExport: (id: string) => void;
  onOpenVideoStudio: () => void;
  onOpenAssistant: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  projects,
  images,
  videos,
  exportsList,
  onCreateBlank,
  onCreateFromTemplate,
  onOpenProject,
  onDeleteProject,
  onToggleFavorite,
  onDeleteImage,
  onDeleteVideo,
  onDeleteExport,
  onOpenVideoStudio,
  onOpenAssistant,
}) => {
  const [tab, setTab] = useState<DashboardTab>('creations');
  const [query, setQuery] = useState('');

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = projects;
    if (tab === 'favorites') list = list.filter((p) => p.isFavorite);
    else if (tab === 'recent') list = list.slice(0, 8);
    if (!q) return list;
    return list.filter((p) => p.name.toLowerCase().includes(q));
  }, [projects, tab, query]);

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8 py-6 md:py-10 space-y-12 pb-24 md:pb-12">
      {/* Hero éditorial plein cadre */}
      <section className="relative rounded-2xl overflow-hidden border hairline-gold bg-[#0F1015] min-h-[290px] md:min-h-[340px] flex items-end md:items-center">
        <img
          src={HERO_STUDIO_IMAGE}
          alt="Atelier ELGIN CREATIVE STUDIO"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t md:bg-gradient-to-r from-[#07070A] via-[#07070A]/80 to-transparent" />
        <div className="relative z-10 p-6 md:p-10 lg:p-12 max-w-2xl space-y-4">
          <p className="text-xs tracking-[0.18em] uppercase text-[#E8D08B] font-medium">
            Studio graphique & multimédia
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold text-[#F4F2EC] leading-[1.12]"
            style={{textWrap: 'balance'}}
          >
            Concevez des visuels d’exception depuis votre écran
          </h1>
          <p className="text-sm sm:text-base text-[#C9C5BB] leading-relaxed max-w-xl">
            Affiches, logos, miniatures YouTube, stories 9:16, retouche photo avec
            détourage, montage vidéo et CV PDF — rapides sur Android et sauvegardés
            localement hors-ligne.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={() => onCreateBlank(CANVAS_PRESETS[0])}
              className="gold-gradient-bg text-[#07070A] font-semibold text-sm h-11 px-5 rounded-lg inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] transition-transform"
            >
              <Plus size={17} />
              <span>Nouvelle création</span>
            </button>
            <button
              onClick={onOpenVideoStudio}
              className="bg-[#0F1015]/85 backdrop-blur-sm border hairline-gold text-[#F4F2EC] font-medium text-sm h-11 px-5 rounded-lg inline-flex items-center gap-2 hover:bg-[#161820] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Film size={16} className="text-[#D4AF37]" />
              <span>Montage vidéo</span>
            </button>
            <PWAInstallButton />
          </div>
        </div>
      </section>

      {/* Formats automatiques */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4 border-b hairline-soft pb-3">
          <div>
            <h2 className="font-display text-xl md:text-2xl text-[#F4F2EC]">
              Formats automatiques
            </h2>
            <p className="text-xs text-[#9E9B93] mt-0.5">
              Sélectionnez une dimension prête à l’emploi pour ouvrir l’éditeur.
            </p>
          </div>
        </div>
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
          {CANVAS_PRESETS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => onCreateBlank(preset)}
              className="shrink-0 w-[168px] text-left p-4 rounded-xl bg-[#0F1015] border hairline-soft hover:border-[#D4AF37]/70 transition-colors flex flex-col justify-between gap-3 cursor-pointer"
            >
              <div className="text-xs font-mono-nums text-[#E8D08B]">
                {preset.ratioLabel}
              </div>
              <div>
                <div className="text-sm font-semibold text-[#F4F2EC] truncate">
                  {preset.name}
                </div>
                <div className="text-xs font-mono-nums text-[#9E9B93] mt-0.5">
                  {preset.width} × {preset.height}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Accès rapide aux studios */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          onClick={() => onCreateFromTemplate(STUDIO_TEMPLATES[5])}
          className="text-left p-5 rounded-xl bg-[#0F1015] border hairline-soft hover:border-[#D4AF37]/60 transition-colors flex items-start justify-between gap-4 cursor-pointer"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#F4F2EC]">Documents PDF & CV</h3>
            <p className="text-xs text-[#9E9B93] leading-relaxed">
              Modèle A4 exécutif exportable directement en PDF haute qualité.
            </p>
          </div>
          <FileText size={20} className="text-[#D4AF37] shrink-0 mt-0.5" />
        </button>

        <button
          onClick={onOpenVideoStudio}
          className="text-left p-5 rounded-xl bg-[#0F1015] border hairline-soft hover:border-[#D4AF37]/60 transition-colors flex items-start justify-between gap-4 cursor-pointer"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#F4F2EC]">Atelier vidéo</h3>
            <p className="text-xs text-[#9E9B93] leading-relaxed">
              Découpage, transitions, textes, musique et export vidéo depuis le navigateur.
            </p>
          </div>
          <Film size={20} className="text-[#D4AF37] shrink-0 mt-0.5" />
        </button>

        <button
          onClick={onOpenAssistant}
          className="text-left p-5 rounded-xl bg-[#0F1015] border hairline-soft hover:border-[#D4AF37]/60 transition-colors flex items-start justify-between gap-4 cursor-pointer"
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#F4F2EC]">
              Assistant scripts & légendes
            </h3>
            <p className="text-xs text-[#9E9B93] leading-relaxed">
              Scripts vidéo chronométrés, descriptions et hashtags en français.
            </p>
          </div>
          <ArrowRight size={20} className="text-[#D4AF37] shrink-0 mt-0.5" />
        </button>
      </section>

      {/* Modèles modifiables */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4 border-b hairline-soft pb-3">
          <div>
            <h2 className="font-display text-xl md:text-2xl text-[#F4F2EC]">
              Modèles prêts à personnaliser
            </h2>
            <p className="text-xs text-[#9E9B93] mt-0.5">
              Chaque texte, calque, couleur et photo reste intégralement modifiable.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {STUDIO_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              onClick={() => onCreateFromTemplate(tpl)}
              className="group text-left rounded-xl overflow-hidden bg-[#0F1015] border hairline-soft hover:border-[#D4AF37]/70 transition-colors flex flex-col cursor-pointer"
            >
              <div className="relative h-48 w-full overflow-hidden bg-[#07070A]">
                {tpl.previewImage ? (
                  <img
                    src={tpl.previewImage}
                    alt={tpl.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center"
                    style={{backgroundColor: tpl.backgroundColor}}
                  >
                    <span
                      className={`font-display text-3xl font-semibold ${
                        tpl.backgroundColor.toLowerCase().startsWith('#f')
                          ? 'text-[#0E0F14]'
                          : 'text-[#D4AF37]'
                      }`}
                    >
                      {tpl.category === 'logo' ? 'ELGIN' : 'CV A4'}
                    </span>
                  </div>
                )}
              </div>
              <div className="p-4 space-y-1">
                <div className="text-xs text-[#9E9B93] font-mono-nums">
                  {tpl.width} × {tpl.height} px
                </div>
                <h3 className="text-sm font-semibold text-[#F4F2EC]">{tpl.title}</h3>
                <p className="text-xs text-[#9E9B93]">{tpl.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Espace personnel */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b hairline-soft pb-3">
          <div>
            <h2 className="font-display text-xl md:text-2xl text-[#F4F2EC]">
              Espace personnel
            </h2>
            <p className="text-xs text-[#9E9B93] mt-0.5">
              Stockage local persistant · disponible hors-ligne sur votre appareil.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9E9B93]"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher une création…"
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#0F1015] border hairline-soft text-xs text-[#F4F2EC] placeholder:text-[#9E9B93]"
            />
          </div>
        </div>

        {/* Onglets segmentés */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              ['creations', `Créations (${projects.length})`],
              ['recent', 'Récents'],
              ['favorites', 'Favoris'],
              ['images', `Images (${images.length})`],
              ['videos', `Vidéos (${videos.length})`],
              ['exports', `Exports (${exportsList.length})`],
            ] as Array<[DashboardTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8D08B]'
                  : 'bg-[#0F1015] hairline-soft text-[#9E9B93] hover:text-[#F4F2EC]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {(tab === 'creations' || tab === 'recent' || tab === 'favorites') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredProjects.length === 0 ? (
              <div className="col-span-full py-14 px-6 rounded-2xl border border-dashed hairline-gold text-center space-y-3">
                <Layers size={24} className="mx-auto text-[#D4AF37]" />
                <p className="text-sm text-[#F4F2EC]">
                  Aucun projet enregistré dans cette section.
                </p>
                <p className="text-xs text-[#9E9B93]">
                  Choisissez un format automatique ou un modèle ci-dessus pour démarrer.
                </p>
              </div>
            ) : (
              filteredProjects.map((proj) => (
                <div
                  key={proj.id}
                  className="rounded-xl overflow-hidden bg-[#0F1015] border hairline-soft hover:border-[#D4AF37]/60 transition-colors"
                >
                  <button
                    onClick={() => onOpenProject(proj)}
                    className="block w-full h-40 bg-[#07070A] overflow-hidden cursor-pointer"
                  >
                    {proj.thumbnailDataUrl ? (
                      <img
                        src={proj.thumbnailDataUrl}
                        alt={proj.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs font-mono-nums text-[#9E9B93]">
                        {proj.width} × {proj.height}
                      </div>
                    )}
                  </button>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <button
                      onClick={() => onOpenProject(proj)}
                      className="min-w-0 text-left cursor-pointer"
                    >
                      <div className="text-sm font-medium text-[#F4F2EC] truncate">
                        {proj.name}
                      </div>
                      <div className="text-[11px] font-mono-nums text-[#9E9B93]">
                        {proj.width} × {proj.height}
                      </div>
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        onClick={() => onToggleFavorite(proj)}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/5 cursor-pointer ${
                          proj.isFavorite ? 'text-[#D4AF37]' : 'text-[#9E9B93]'
                        }`}
                        title="Favori"
                      >
                        <Heart
                          size={14}
                          fill={proj.isFavorite ? 'currentColor' : 'none'}
                        />
                      </button>
                      <button
                        onClick={() => onDeleteProject(proj.id)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-[#9E9B93] hover:text-red-300 hover:bg-white/5 cursor-pointer"
                        title="Supprimer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'images' && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {images.length === 0 ? (
              <div className="col-span-full py-12 text-center rounded-2xl border border-dashed hairline-soft space-y-2">
                <ImageIcon size={22} className="mx-auto text-[#D4AF37]" />
                <p className="text-xs text-[#9E9B93]">
                  Vos photos importées dans l’éditeur apparaîtront ici hors-ligne.
                </p>
              </div>
            ) : (
              images.map((img) => (
                <div
                  key={img.id}
                  className="rounded-xl overflow-hidden bg-[#0F1015] border hairline-soft"
                >
                  <img
                    src={img.dataUrl}
                    alt={img.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-32 object-cover"
                  />
                  <div className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#F4F2EC] truncate">
                        {img.name}
                      </div>
                      <div className="text-[11px] font-mono-nums text-[#9E9B93]">
                        {img.width}×{img.height}
                      </div>
                    </div>
                    <button
                      onClick={() => onDeleteImage(img.id)}
                      className="w-7 h-7 flex items-center justify-center text-[#9E9B93] hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'videos' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {videos.length === 0 ? (
              <div className="col-span-full py-12 text-center rounded-2xl border border-dashed hairline-soft space-y-3">
                <Film size={22} className="mx-auto text-[#D4AF37]" />
                <p className="text-xs text-[#9E9B93]">
                  Aucun montage exporté pour l’instant.
                </p>
                <button
                  onClick={onOpenVideoStudio}
                  className="text-xs font-medium text-[#E8D08B] hover:underline cursor-pointer"
                >
                  Ouvrir le studio vidéo
                </button>
              </div>
            ) : (
              videos.map((v) => (
                <div
                  key={v.id}
                  className="rounded-xl overflow-hidden bg-[#0F1015] border hairline-soft"
                >
                  <div className="h-36 bg-[#07070A] flex items-center justify-center overflow-hidden">
                    {v.previewDataUrl ? (
                      <img
                        src={v.previewDataUrl}
                        alt={v.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Film size={24} className="text-[#D4AF37]" />
                    )}
                  </div>
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F4F2EC] truncate">
                        {v.name}
                      </div>
                      <div className="text-[11px] font-mono-nums text-[#9E9B93]">
                        {v.aspectRatio} · {v.clips.length} clips
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {v.exportedBlob && (
                        <button
                          onClick={() =>
                            triggerBlobDownload(
                              v.exportedBlob!,
                              `${v.name}.${v.exportedMime?.includes('mp4') ? 'mp4' : 'webm'}`,
                            )
                          }
                          className="w-8 h-8 flex items-center justify-center text-[#E8D08B] cursor-pointer"
                          title="Télécharger"
                        >
                          <Download size={15} />
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteVideo(v.id)}
                        className="w-8 h-8 flex items-center justify-center text-[#9E9B93] hover:text-red-300 cursor-pointer"
                        title="Supprimer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'exports' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {exportsList.length === 0 ? (
              <div className="col-span-full py-12 text-center rounded-2xl border border-dashed hairline-soft space-y-2">
                <Download size={22} className="mx-auto text-[#D4AF37]" />
                <p className="text-xs text-[#9E9B93]">
                  Vos fichiers exportés (PNG, JPG, PDF, vidéo) seront archivés ici.
                </p>
              </div>
            ) : (
              exportsList.map((exp) => (
                <div
                  key={exp.id}
                  className="rounded-xl overflow-hidden bg-[#0F1015] border hairline-soft"
                >
                  <img
                    src={exp.previewDataUrl}
                    alt={exp.projectName}
                    className="w-full h-36 object-cover bg-[#07070A]"
                  />
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#F4F2EC] truncate">
                        {exp.projectName}.{exp.format}
                      </div>
                      <div className="text-[11px] font-mono-nums text-[#9E9B93]">
                        {exp.width}×{exp.height} · {Math.round(exp.sizeBytes / 1024)} Ko
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        onClick={() =>
                          triggerBlobDownload(
                            exp.blob,
                            `${exp.projectName}.${exp.format}`,
                          )
                        }
                        className="w-8 h-8 flex items-center justify-center text-[#E8D08B] cursor-pointer"
                        title="Télécharger"
                      >
                        <Download size={14} />
                      </button>
                      <button
                        onClick={() => onDeleteExport(exp.id)}
                        className="w-8 h-8 flex items-center justify-center text-[#9E9B93] hover:text-red-300 cursor-pointer"
                        title="Supprimer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
};
