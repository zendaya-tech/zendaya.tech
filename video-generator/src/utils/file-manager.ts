import fs from 'fs/promises';
import path from 'path';
import { Logger } from '@/utils/logger';

export class FileManager {
  static async createDirectories(dirs: string[]): Promise<void> {
    try {
      await Promise.all(
        dirs.map(dir => fs.mkdir(dir, { recursive: true }))
      );
      Logger.gray('📁 Dossiers créés avec succès');
    } catch (error) {
      Logger.error(`Erreur lors de la création des dossiers: ${(error as Error).message}`);
      throw error;
    }
  }

  static async writeFile(filePath: string, data: Buffer | string): Promise<void> {
    try {
      await fs.writeFile(filePath, data);
    } catch (error) {
      Logger.error(`Erreur lors de l'écriture du fichier ${filePath}: ${(error as Error).message}`);
      throw error;
    }
  }

  static async removeDirectory(dirPath: string): Promise<void> {
    try {
      await fs.rm(dirPath, { recursive: true, force: true });
      Logger.gray('🧹 Fichiers temporaires supprimés');
    } catch (error) {
      Logger.warning('Attention: Impossible de supprimer les fichiers temporaires');
    }
  }

  static async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  static getImagePath(tempDir: string, index: number): string {
    return path.join(tempDir, 'images', `scene_${index}.png`);
  }

  static getAudioPath(tempDir: string, index: number): string {
    return path.join(tempDir, 'audio', `scene_${index}.mp3`);
  }

  static getOutputPath(outputDir: string): string {
    return path.join(outputDir, `video_${Date.now()}.mp4`);
  }
}