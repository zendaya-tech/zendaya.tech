import axios from 'axios';
import { FileManager } from '@/utils/file-manager';
import { Logger } from '@/utils/logger';
export class ImageGenerator {
    openaiService;
    constructor(openaiService) {
        this.openaiService = openaiService;
    }
    async generateAndSaveImage(description, style, width, height, tempDir, index) {
        try {
            // Générer l'image avec OpenAI
            const imageUrl = await this.openaiService.generateImage(description, style, width, height, index);
            // Télécharger l'image
            const imageResponse = await axios.get(imageUrl, {
                responseType: 'arraybuffer'
            });
            // Sauvegarder l'image
            const imagePath = FileManager.getImagePath(tempDir, index);
            await FileManager.writeFile(imagePath, imageResponse.data);
            Logger.success(`✅ Image ${index + 1} sauvegardée`);
            return imagePath;
        }
        catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
            Logger.error(`Erreur lors de la génération/sauvegarde de l'image ${index + 1}: ${errorMessage}`);
            throw error;
        }
    }
}
//# sourceMappingURL=image.generator.js.map