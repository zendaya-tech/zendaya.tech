import fs from 'fs/promises';
import path from 'path';
import { Logger } from '@/utils/logger';
export class FileManager {
    static async createDirectories(dirs) {
        try {
            await Promise.all(dirs.map(dir => fs.mkdir(dir, { recursive: true })));
            Logger.gray('📁 Dossiers créés avec succès');
        }
        catch (error) {
            Logger.error(`Erreur lors de la création des dossiers: ${error.message}`);
            throw error;
        }
    }
    static async writeFile(filePath, data) {
        try {
            await fs.writeFile(filePath, data);
        }
        catch (error) {
            Logger.error(`Erreur lors de l'écriture du fichier ${filePath}: ${error.message}`);
            throw error;
        }
    }
    static async removeDirectory(dirPath) {
        try {
            await fs.rm(dirPath, { recursive: true, force: true });
            Logger.gray('🧹 Fichiers temporaires supprimés');
        }
        catch (error) {
            Logger.warning('Attention: Impossible de supprimer les fichiers temporaires');
        }
    }
    static async fileExists(filePath) {
        try {
            await fs.access(filePath);
            return true;
        }
        catch {
            return false;
        }
    }
    static getImagePath(tempDir, index) {
        return path.join(tempDir, 'images', `scene_${index}.png`);
    }
    static getAudioPath(tempDir, index) {
        return path.join(tempDir, 'audio', `scene_${index}.mp3`);
    }
    static getOutputPath(outputDir) {
        return path.join(outputDir, `video_${Date.now()}.mp4`);
    }
}
//# sourceMappingURL=file-manager.js.map