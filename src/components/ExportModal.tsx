import React, {useState} from 'react';
import {Download, FileText, Image as ImageIcon, X} from 'lucide-react';
import {exportProjectFile, triggerBlobDownload} from '../services/exportService';
import {saveExportRecord} from '../services/storage';
import {ExportFormat, StoredExport, StudioProject} from '../types/studio';

interface ExportModalProps {
  project: StudioProject;
  onExported: (record: StoredExport) => void;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  onExported,
  onClose,
}) => {
  const [format, setFormat] = useState<ExportFormat>(
    project.category === 'document' ? 'pdf' : 'png',
  );
  const [scale, setScale] = useState(1);
  const [jpgQuality, setJpgQuality] = useState(0.9);
  const [transparentPng, setTransparentPng] = useState(
    project.category === 'logo',
  );
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleExport = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const result = await exportProjectFile(project, format, {
        scale,
        jpgQuality,
        transparentPng,
      });

      const record: StoredExport = {
        id: `exp_${Date.now()}`,
        projectId: project.id,
        projectName: project.name,
        format,
        width: result.width,
        height: result.height,
        sizeBytes: result.blob.size,
        previewDataUrl: result.previewDataUrl,
        blob: result.blob,
        createdAt: Date.now(),
      };
      await saveExportRecord(record);
      onExported(record);
      triggerBlobDownload(result.blob, result.filename);
      onClose();
    } catch {
      setErrorMsg("Une erreur est survenue lors de la génération du fichier.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#0F1015] border hairline-gold rounded-2xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F4F2EC]">
              Exporter la création
            </h2>
            <p className="text-xs text-[#9E9B93] mt-0.5">{project.name}</p>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#9E9B93] hover:text-[#F4F2EC] cursor-pointer"
          >
            <X size={19} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              ['png', 'PNG', <ImageIcon key="p" size={15} />],
              ['jpg', 'JPG', <ImageIcon key="j" size={15} />],
              ['pdf', 'PDF', <FileText key="d" size={15} />],
            ] as const
          ).map(([fmt, label, icon]) => (
            <button
              key={fmt}
              onClick={() => setFormat(fmt)}
              className={`h-11 rounded-lg text-sm font-medium border flex items-center justify-center gap-1.5 cursor-pointer ${
                format === fmt
                  ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8D08B]'
                  : 'bg-[#161820] hairline-soft text-[#9E9B93]'
              }`}
            >
              {icon}
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <div className="flex justify-between text-xs text-[#9E9B93]">
            <span>Résolution de sortie</span>
            <span className="font-mono-nums text-[#E8D08B]">
              {Math.round(project.width * scale)} × {Math.round(project.height * scale)} px
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              {s: 1, label: 'Standard 1x'},
              {s: 1.5, label: 'Élevée 1.5x'},
              {s: 2, label: 'HD 2x'},
            ].map((opt) => (
              <button
                key={opt.s}
                onClick={() => setScale(opt.s)}
                className={`h-9 rounded-lg text-xs border cursor-pointer ${
                  scale === opt.s
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37] text-[#E8D08B]'
                    : 'bg-[#161820] hairline-soft text-[#9E9B93]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {format === 'jpg' && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-[#9E9B93]">
              <span>Qualité de compression JPG</span>
              <span className="font-mono-nums">{Math.round(jpgQuality * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.45}
              max={1}
              step={0.05}
              value={jpgQuality}
              onChange={(e) => setJpgQuality(Number(e.target.value))}
              className="w-full accent-[#D4AF37]"
            />
          </div>
        )}

        {format === 'png' && (
          <label className="flex items-center justify-between text-xs text-[#F4F2EC] bg-[#161820] border hairline-soft rounded-lg px-3 py-2.5 cursor-pointer">
            <span>Arrière-plan transparent (idéal logos)</span>
            <input
              type="checkbox"
              checked={transparentPng}
              onChange={(e) => setTransparentPng(e.target.checked)}
              className="accent-[#D4AF37] w-4 h-4"
            />
          </label>
        )}

        {errorMsg && (
          <p className="text-xs text-red-300 bg-[#2A1414] border border-red-500/30 rounded-lg px-3 py-2">
            {errorMsg}
          </p>
        )}

        <button
          onClick={handleExport}
          disabled={busy}
          className="w-full h-11 rounded-lg gold-gradient-bg text-[#07070A] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Download size={17} />
          <span>{busy ? 'Génération en cours…' : `Télécharger en ${format.toUpperCase()}`}</span>
        </button>
      </div>
    </div>
  );
};
