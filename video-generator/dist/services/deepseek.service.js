import axios from 'axios';
import { API_ENDPOINTS } from '@/config/constants';
import { Logger } from '@/utils/logger';
export class DeepSeekService {
    apiKey;
    constructor(apiKey) {
        this.apiKey = apiKey;
    }
    async generateScenes(description, style, format) {
        Logger.info('🤖 Génération des scènes avec DeepSeek...');
        const prompt = this.buildPrompt(description, style, format);
        try {
            const response = await axios.post(API_ENDPOINTS.DEEPSEEK, {
                model: "deepseek-chat",
                messages: [{ role: "user", content: prompt }],
                temperature: 0.7,
                max_tokens: 2000
            }, {
                headers: {
                    'Authorization': `Bearer ${this.apiKey}`,
                    'Content-Type': 'application/json'
                }
            });
            const content = response.data.choices[0]?.message?.content;
            if (!content) {
                throw new Error('Réponse vide de DeepSeek');
            }
            const parsedResponse = JSON.parse(content);
            if (!parsedResponse.scenes || !Array.isArray(parsedResponse.scenes)) {
                throw new Error('Format de réponse invalide de DeepSeek');
            }
            Logger.success(`✅ ${parsedResponse.scenes.length} scènes générées`);
            return parsedResponse.scenes;
        }
        catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
            Logger.error(`Erreur lors de la génération des scènes: ${errorMessage}`);
            throw error;
        }
    }
    buildPrompt(description, style, format) {
        return `
Tu es un expert en création de vidéos. À partir de la description suivante, génère un storyboard détaillé.

Description: "${description}"
Style d'image: ${style}
Format: ${format}

Réponds UNIQUEMENT avec un JSON valide contenant un tableau de scènes. Chaque scène doit avoir:
- "image": description détaillée pour générer l'image (en anglais, optimisée pour DALL-E)
- "narration": texte de narration en français (maximum 50 mots)

Génère entre 4 et 8 scènes pour une vidéo cohérente.

Format de réponse:
{
    "scenes": [
        {
            "image": "detailed image description in English",
            "narration": "texte de narration en français"
        }
    ]
}
    `.trim();
    }
}
//# sourceMappingURL=deepseek.service.js.map