import React, {useState} from 'react';
import {Download, X} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{className?: string}> = ({className = ''}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border hairline-gold bg-[#161820] text-[#E8D08B] text-xs font-medium hover:bg-[#D4AF37]/15 whitespace-nowrap shrink-0 cursor-pointer ${className}`}
      >
        <Download size={14} />
        <span>Installer</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg border hairline-gold bg-[#161820] text-[#E8D08B] text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${className}`}
        >
          <Download size={14} />
          <span>Installer</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm bg-[#0F1015] border hairline-gold rounded-2xl p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg text-[#F4F2EC]">
                  Installer sur iPhone / iPad
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="w-8 h-8 flex items-center justify-center text-[#9E9B93] cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="text-sm text-[#9E9B93] leading-relaxed">
                1. Touchez le bouton <strong className="text-[#F4F2EC]">Partager</strong>{' '}
                dans la barre Safari.
                <br />
                2. Sélectionnez{' '}
                <strong className="text-[#F4F2EC]">Sur l’écran d’accueil</strong>.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-10 rounded-lg gold-gradient-bg text-[#07070A] font-semibold text-sm cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
