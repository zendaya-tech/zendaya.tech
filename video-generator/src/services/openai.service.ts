import axios from 'axios';
import type { OpenAIImageResponse } from '@/types';
import { API_ENDPOINTS, DALLE_SIZES } from '@/config/constants';
import { Logger } from '@/utils/logger';

export class OpenAIService {
  constructor(private apiKey: string) {}

  async generateImage(
    description: string,
    style: string,
    width: number,
    height: number,
    index: number
  ): Promise<string> {
    Logger.info(`🎨 Génération de l'image ${index + 1}...`);

    const size = this.getDalleSize(width, height);
    const enhancedPrompt = `${style} style, ${description}, high quality, detailed, cinematic lighting, professional composition`;

    try {
      const response = await axios.post<OpenAIImageResponse>(
        API_ENDPOINTS.OPENAI_IMAGES,
        {
          model: "dall-e-3",
          prompt: enhancedPrompt,
          size: size,
          quality: "hd",
          n: 1
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      const imageUrl = response.data.data[0]?.url;
      if (!imageUrl) {
        throw new Error('URL d\'image non reçue d\'OpenAI');
      }

      Logger.success(`✅ Image ${index + 1} générée`);
      return imageUrl;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
      Logger.error(`Erreur lors de la génération de l'image ${index + 1}: ${errorMessage}`);
      throw error;
    }
  }

  private getDalleSize(width: number, height: number): string {
    if (width >= height) {
      return DALLE_SIZES.LANDSCAPE;
    } else if (height > width) {
      return DALLE_SIZES.PORTRAIT;
    } else {
      return DALLE_SIZES.SQUARE;
    }
  }
}