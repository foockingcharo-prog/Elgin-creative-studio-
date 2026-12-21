import React, {useState} from 'react';
import {ArrowLeft, Check, Copy, Loader2, WifiOff} from 'lucide-react';
import {
  AssistantResult,
  ContentTone,
  generateOfflineTemplateCopy,
  generateWithServerAI,
  SocialPlatform,
} from '../services/contentAssistant';

interface AssistantViewProps {
  isOnline: boolean;
  onBack: () => void;
  onCreateDesignForPlatform: (platform: SocialPlatform) => void;
}

export const AssistantView: React.FC<AssistantViewProps> = ({
  isOnline,
  onBack,
  onCreateDesignForPlatform,
}) => {
  const [topic, setTopic] = useState('');
  const [platform, setPlatform] = useState<SocialPlatform>('tiktok');
  const [tone, setTone] = useState<ContentTone>('luxe');
  const [audience, setAudience] = useState('');
  const [callToAction, setCallToAction] = useState('');
  const [format, setFormat] = useState<'short' | 'long' | 'post'>('short');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultSource, setResultSource] = useState<'gemini' | 'offline' | null>(null);
  const [result, setResult] = useState<AssistantResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleGenerate = async (forceOffline = false) => {
    setErrorMsg(null);
    const input = {topic, platform, tone, audience, callToAction, format};

    if (forceOffline || !isOnline) {
      setResult(generateOfflineTemplateCopy(input));
      setResultSource('offline');
      return;
    }

    if (!topic.trim()) {
      setErrorMsg('Indiquez un sujet, produit ou thème pour générer avec l’IA.');
      return;
    }

    setLoading(true);
    try {
      const response = await generateWithServerAI(input);
      setResult(response.data);
      setResultSource('gemini');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de générer le contenu IA pour le moment.',
      );
    } finally {
      setLoading(false);
    }
  };

  const copyBlock = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const scriptText = result
    ? [
        result.videoScript.title,
        `Durée estimée : ${result.videoScript.durationEstimate}`,
        '',
        `ACCROCHE : ${result.videoScript.hook}`,
        '',
        ...result.videoScript.body,
        '',
        `CONCLUSION : ${result.videoScript.outro}`,
      ].join('\n')
    : '';

  return (
    <div className="min-h-[100dvh] bg-[#07070A] flex flex-col">
      <header className="shrink-0 h-14 px-3 md:px-6 bg-[#0F1015] border-b hairline-gold flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onBack}
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[#E8D08B] hover:bg-white/5 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-base sm:text-lg font-semibold text-[#F4F2EC] truncate">
            Assistant créatif IA
          </h1>
        </div>
        {!isOnline && (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#E8D08B]">
            <WifiOff size={14} /> Mode hors-ligne
          </span>
        )}
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Formulaire */}
        <section className="lg:col-span-5 bg-[#0F1015] border hairline-soft rounded-2xl p-5 md:p-6 space-y-4">
          <div>
            <h2 className="font-display text-xl text-[#F4F2EC]">
              Scripts, légendes et hashtags
            </h2>
            <p className="text-xs text-[#9E9B93] mt-1 leading-relaxed">
              Rédigez des scripts vidéo prêts à tourner et des publications optimisées
              pour chaque réseau social.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9E9B93]">Sujet, produit ou idée</label>
            <textarea
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Ex : Lancement d'une collection de montres noires et or pour entrepreneurs"
              className="w-full rounded-lg bg-[#07070A] border hairline-soft px-3 py-2.5 text-sm text-[#F4F2EC]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs text-[#9E9B93]">Plateforme</label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as SocialPlatform)}
                className="w-full rounded-lg bg-[#07070A] border hairline-soft px-3 py-2.5 text-sm text-[#F4F2EC]"
              >
                <option value="tiktok">TikTok (9:16)</option>
                <option value="instagram">Instagram</option>
                <option value="youtube">YouTube (16:9)</option>
                <option value="facebook">Facebook</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#9E9B93]">Ton éditorial</label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as ContentTone)}
                className="w-full rounded-lg bg-[#07070A] border hairline-soft px-3 py-2.5 text-sm text-[#F4F2EC]"
              >
                <option value="luxe">Luxe & Prestige</option>
                <option value="dynamique">Dynamique</option>
                <option value="educatif">Éducatif</option>
                <option value="promo">Promotionnel</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs text-[#9E9B93]">Format</label>
              <select
                value={format}
                onChange={(e) =>
                  setFormat(e.target.value as 'short' | 'long' | 'post')
                }
                className="w-full rounded-lg bg-[#07070A] border hairline-soft px-3 py-2.5 text-sm text-[#F4F2EC]"
              >
                <option value="short">Vidéo courte (&lt; 60s)</option>
                <option value="long">Vidéo longue (YouTube)</option>
                <option value="post">Publication statique</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs text-[#9E9B93]">Public cible</label>
              <input
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="Ex : créateurs, PME"
                className="w-full rounded-lg bg-[#07070A] border hairline-soft px-3 py-2.5 text-sm text-[#F4F2EC]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs text-[#9E9B93]">Appel à l’action</label>
            <input
              value={callToAction}
              onChange={(e) => setCallToAction(e.target.value)}
              placeholder="Ex : Lien en bio pour réserver"
              className="w-full rounded-lg bg-[#07070A] border hairline-soft px-3 py-2.5 text-sm text-[#F4F2EC]"
            />
          </div>

          {errorMsg && (
            <p className="text-xs text-red-300 bg-[#2A1414] border border-red-500/30 rounded-lg px-3 py-2.5">
              {errorMsg}
            </p>
          )}

          <div className="flex flex-col gap-2.5 pt-2">
            <button
              onClick={() => handleGenerate(false)}
              disabled={loading}
              className="w-full h-11 rounded-lg gold-gradient-bg text-[#07070A] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading && <Loader2 size={16} className="animate-spin" />}
              <span>{loading ? 'Rédaction en cours…' : 'Générer avec l’IA'}</span>
            </button>
            <button
              onClick={() => handleGenerate(true)}
              className="w-full h-10 rounded-lg bg-[#161820] border hairline-soft text-xs font-medium text-[#E8D08B] hover:border-[#D4AF37]/50 cursor-pointer"
            >
              Utiliser le générateur structuré hors-ligne
            </button>
          </div>
        </section>

        {/* Résultats */}
        <section className="lg:col-span-7 space-y-5">
          {!result ? (
            <div className="bg-[#0F1015] border border-dashed hairline-gold rounded-2xl p-10 text-center space-y-3">
              <p className="font-display text-lg text-[#E8D08B]">
                Votre atelier rédactionnel est prêt
              </p>
              <p className="text-sm text-[#9E9B93] max-w-md mx-auto">
                Décrivez votre sujet à gauche pour obtenir un script vidéo complet, une
                légende prête à publier, une description, des hashtags et des conseils de
                mise en page.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9E9B93]">
                <span>
                  {resultSource === 'gemini'
                    ? 'Rédigé par l’IA du studio'
                    : 'Modèle structuré hors-ligne'}
                  {' · '}
                  {platform.toUpperCase()}
                </span>
                <button
                  onClick={() => onCreateDesignForPlatform(platform)}
                  className="text-[#E8D08B] font-medium hover:underline cursor-pointer"
                >
                  Ouvrir un visuel {platform} dans l’éditeur
                </button>
              </div>

              {/* Script Vidéo */}
              <div className="bg-[#0F1015] border hairline-soft rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg text-[#F4F2EC]">
                      {result.videoScript.title}
                    </h3>
                    <p className="text-xs text-[#9E9B93] font-mono-nums">
                      Durée estimée · {result.videoScript.durationEstimate}
                    </p>
                  </div>
                  <button
                    onClick={() => copyBlock('script', scriptText)}
                    className="h-9 px-3 rounded-lg bg-[#161820] border hairline-soft text-xs inline-flex items-center gap-1.5 text-[#E8D08B] cursor-pointer"
                  >
                    {copiedKey === 'script' ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedKey === 'script' ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>
                <div className="space-y-2.5 text-sm leading-relaxed text-[#F4F2EC]/90">
                  <p>
                    <strong className="text-[#E8D08B]">Accroche — </strong>
                    {result.videoScript.hook}
                  </p>
                  {result.videoScript.body.map((step, i) => (
                    <p key={i} className="text-[#F4F2EC]/85">
                      {step}
                    </p>
                  ))}
                  <p>
                    <strong className="text-[#E8D08B]">Conclusion — </strong>
                    {result.videoScript.outro}
                  </p>
                </div>
              </div>

              {/* Légende & Hashtags */}
              <div className="bg-[#0F1015] border hairline-soft rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg text-[#F4F2EC]">
                    Légende & hashtags
                  </h3>
                  <button
                    onClick={() =>
                      copyBlock(
                        'caption',
                        `${result.caption}\n\n${result.hashtags.join(' ')}`,
                      )
                    }
                    className="h-9 px-3 rounded-lg bg-[#161820] border hairline-soft text-xs inline-flex items-center gap-1.5 text-[#E8D08B] cursor-pointer"
                  >
                    {copiedKey === 'caption' ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedKey === 'caption' ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>
                <p className="text-sm whitespace-pre-line text-[#F4F2EC]/90 leading-relaxed">
                  {result.caption}
                </p>
                <p className="text-xs text-[#E8D08B] leading-relaxed">
                  {result.hashtags.join(' ')}
                </p>
              </div>

              {/* Description & Conseils visuels */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#0F1015] border hairline-soft rounded-2xl p-5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#F4F2EC]">
                      Description complète
                    </h3>
                    <button
                      onClick={() => copyBlock('desc', result.description)}
                      className="text-xs text-[#E8D08B] hover:underline cursor-pointer"
                    >
                      {copiedKey === 'desc' ? 'Copié' : 'Copier'}
                    </button>
                  </div>
                  <p className="text-xs text-[#9E9B93] whitespace-pre-line leading-relaxed">
                    {result.description}
                  </p>
                </div>

                <div className="bg-[#0F1015] border hairline-soft rounded-2xl p-5 space-y-2.5">
                  <h3 className="text-sm font-semibold text-[#F4F2EC]">
                    Conseils direction artistique
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[#9E9B93] leading-relaxed">
                    {result.designTips.map((tip, i) => (
                      <li key={i}>— {tip}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
};
