import axios from 'axios';
import { OpenAIService } from '@/services/openai.service';
import { FileManager } from '@/utils/file-manager';
import { Logger } from '@/utils/logger';

export class ImageGenerator {
  constructor(private openaiService: OpenAIService) {}

  async generateAndSaveImage(
    description: string,
    style: string,
    width: number,
    height: number,
    tempDir: string,
    index: number
  ): Promise<string> {
    try {
      // Générer l'image avec OpenAI
      const imageUrl = await this.openaiService.generateImage(
        description,
        style,
        width,
        height,
        index
      );

      // Télécharger l'image
      const imageResponse = await axios.get(imageUrl, { 
        responseType: 'arraybuffer' 
      });

      // Sauvegarder l'image
      const imagePath = FileManager.getImagePath(tempDir, index);
      await FileManager.writeFile(imagePath, imageResponse.data);
      
      Logger.success(`✅ Image ${index + 1} sauvegardée`);
      return imagePath;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
      Logger.error(`Erreur lors de la génération/sauvegarde de l'image ${index + 1}: ${errorMessage}`);
      throw error;
    }
  }
}