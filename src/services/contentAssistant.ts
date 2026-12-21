export type SocialPlatform = 'tiktok' | 'instagram' | 'youtube' | 'facebook';
export type ContentTone = 'luxe' | 'dynamique' | 'educatif' | 'promo';

export interface AssistantInput {
  topic: string;
  platform: SocialPlatform;
  tone: ContentTone;
  audience: string;
  callToAction: string;
  format: 'short' | 'long' | 'post';
}

export interface AssistantResult {
  caption: string;
  description: string;
  hashtags: string[];
  videoScript: {
    title: string;
    hook: string;
    body: string[];
    outro: string;
    durationEstimate: string;
  };
  designTips: string[];
}

export async function generateWithServerAI(
  input: AssistantInput,
): Promise<{source: 'gemini'; data: AssistantResult}> {
  const response = await fetch('/api/assistant', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(input),
  });
  const json = await response.json();
  if (!response.ok) {
    throw new Error(json?.error || `Erreur serveur (${response.status})`);
  }
  return json as {source: 'gemini'; data: AssistantResult};
}

function normalizeKeywords(topic: string): string[] {
  return topic
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3)
    .slice(0, 5);
}

/**
 * Modèle structuré local utilisable hors-ligne lorsque Internet n'est pas disponible.
 */
export function generateOfflineTemplateCopy(input: AssistantInput): AssistantResult {
  const topic = input.topic.trim() || 'Votre nouvelle création';
  const audience = input.audience.trim() || 'votre audience';
  const cta = input.callToAction.trim() || 'Découvrez-le dès maintenant';

  const hooks: Record<ContentTone, string> = {
    luxe: `L’excellence se remarque dès le premier regard : voici ${topic}.`,
    dynamique: `Arrêtez de scroller : voici ce qui change tout avec ${topic}.`,
    educatif: `3 repères essentiels pour réussir ${topic} sans perdre de temps.`,
    promo: `Accès privilégié pour ${audience} : profitez de ${topic} dès aujourd’hui.`,
  };

  const captionMap: Record<SocialPlatform, string> = {
    tiktok: `${hooks[input.tone]}\n\nConçu pour ${audience}.\n${cta}`,
    instagram: `${hooks[input.tone]}\n\nChaque détail visuel renforce votre crédibilité auprès de ${audience}.\nEnregistrez cette publication pour vos prochains projets.\n${cta}`,
    youtube: `Dans cette vidéo : ${topic}.\nDestiné à ${audience}, avec des exemples concrets et immédiatement applicables.\n${cta}`,
    facebook: `${hooks[input.tone]}\n\nPartagez votre avis en commentaire et pensez à ${cta.toLowerCase()}.`,
  };

  const kw = normalizeKeywords(topic).map((w) => `#${w}`);
  const platformTags: Record<SocialPlatform, string[]> = {
    tiktok: ['#PourToi', '#Createur', '#AstuceVideo', '#Tendance'],
    instagram: ['#DesignLuxe', '#Branding', '#DirectionArtistique', '#Creation'],
    youtube: ['#Tutoriel', '#MiniatureYouTube', '#VideoPro', '#Conseils'],
    facebook: ['#Communaute', '#Entrepreneurs', '#MarketingDigital', '#Studio'],
  };

  return {
    caption: captionMap[input.platform],
    description: `${topic} — Présentation dédiée à ${audience}. Découvrez la méthode, les points clés et les coulisses visuelles pour obtenir un rendu professionnel.\n\nProchaine étape : ${cta}.`,
    hashtags: Array.from(new Set([...kw, ...platformTags[input.platform], '#ElginCreativeStudio'])),
    videoScript: {
      title: `${topic} — Script ${input.platform.toUpperCase()}`,
      hook: `[00:00 – 00:04] Plan serré, titre doré à l’écran : « ${hooks[input.tone]} »`,
      body: [
        `[00:05 – 00:15] Problème : Montrez le défi concret que rencontre ${audience} autour de ${topic}.`,
        `[00:16 – 00:35] Valeur : Enchaînez 2 ou 3 plans courts illustrant la transformation ou les détails clés.`,
        `[00:36 – 00:48] Résultat : Présentez le rendu final net avec un contraste élevé et une musique rythmée.`,
      ],
      outro: `[00:49 – 00:55] Écran de fin noir et or : « ${cta}. »`,
      durationEstimate: input.format === 'long' ? '4 à 6 min' : '45 à 55 secondes',
    },
    designTips: [
      'Conservez 3 mots forts maximum sur la miniature ou le visuel principal.',
      'Créez un contraste net entre l’arrière-plan sombre et la typographie claire.',
      'Réservez les marges hautes et basses pour les interfaces TikTok / Reels.',
    ],
  };
}
