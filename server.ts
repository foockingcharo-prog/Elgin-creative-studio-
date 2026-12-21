import 'dotenv/config';
import express, {Request, Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '4mb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Assistant IA rédactionnel : scripts vidéo, légendes, hashtags et descriptions
  app.post('/api/assistant', async (req: Request, res: Response) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          "La clé API du serveur n'est pas configurée. Utilisez le mode hors-ligne intégré ou configurez la clé dans les paramètres.",
      });
      return;
    }

    const {topic, platform, tone, audience, callToAction, format} = req.body ?? {};
    const cleanTopic = String(topic ?? '').trim().slice(0, 500);
    if (!cleanTopic) {
      res.status(400).json({error: 'Veuillez indiquer un sujet ou produit.'});
      return;
    }

    const cleanPlatform = String(platform ?? 'tiktok').slice(0, 40);
    const cleanTone = String(tone ?? 'luxe').slice(0, 40);
    const cleanAudience = String(audience ?? 'public francophone').slice(0, 200);
    const cleanCta = String(callToAction ?? 'Découvrez-le maintenant').slice(0, 200);
    const cleanFormat = String(format ?? 'short').slice(0, 40);

    try {
      const prompt = [
        `Sujet / Produit : ${cleanTopic}`,
        `Plateforme : ${cleanPlatform}`,
        `Ton : ${cleanTone}`,
        `Public cible : ${cleanAudience}`,
        `Appel à l'action : ${cleanCta}`,
        `Format vidéo souhaité : ${cleanFormat}`,
        'Rédige en français naturel, percutant et professionnel.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          "Tu es un directeur créatif senior spécialisé dans le branding de luxe et les réseaux sociaux francophones. Réponds uniquement en JSON valide selon le schéma demandé, sans markdown ni texte superflu.",
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              caption: {
                type: 'string',
                description:
                  'Légende engageante prête à publier sur la plateforme choisie.',
              },
              description: {
                type: 'string',
                description:
                  'Description structurée et optimisée pour YouTube, Facebook ou Instagram.',
              },
              hashtags: {
                type: 'array',
                items: {type: 'string'},
                description: 'Liste de 8 à 12 hashtags pertinents commençant par #.',
              },
              videoScript: {
                type: 'object',
                properties: {
                  title: {type: 'string'},
                  hook: {
                    type: 'string',
                    description: 'Accroche des 3 premières secondes avec indication visuelle.',
                  },
                  body: {
                    type: 'array',
                    items: {type: 'string'},
                    description: '3 à 5 séquences chronométrées avec voix-off et plan caméra.',
                  },
                  outro: {
                    type: 'string',
                    description: 'Conclusion et appel à l’action final.',
                  },
                  durationEstimate: {type: 'string'},
                },
                required: ['title', 'hook', 'body', 'outro', 'durationEstimate'],
              },
              designTips: {
                type: 'array',
                items: {type: 'string'},
                description: '3 conseils concrets pour le visuel ou la miniature.',
              },
            },
            required: [
              'caption',
              'description',
              'hashtags',
              'videoScript',
              'designTips',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({error: "Réponse vide du service IA."});
        return;
      }

      const parsed = JSON.parse(raw);
      res.json({source: 'gemini', data: parsed});
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Erreur serveur lors de la génération IA.';
      console.error('Assistant IA error:', message);
      res.status(502).json({
        error: `Impossible de contacter le service IA pour le moment (${message}).`,
      });
    }
  });

  if (!isProduction) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build introuvable.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ELGIN CREATIVE STUDIO running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
