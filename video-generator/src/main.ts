#!/usr/bin/env node

import 'dotenv/config';
import type { VideoScene, APIKeys, VideoParameters } from '@/types';
import { DEFAULT_CONFIG } from '@/config/constants';
import { Logger } from '@/utils/logger';
import { FileManager } from '@/utils/file-manager';
import { PromptManager } from '@/utils/prompts';
import { DeepSeekService } from '@/services/deepseek.service';
import { OpenAIService } from '@/services/openai.service';
import { ElevenLabsService } from '@/services/elevenlabs.service';
import { ImageGenerator } from '@/generators/image.generator';
import { VideoGenerator } from '@/generators/video.generator';

class VideoGeneratorApp {
  private deepseekService!: DeepSeekService;
  private openaiService!: OpenAIService;
  private elevenLabsService!: ElevenLabsService;
  private imageGenerator!: ImageGenerator;

  async initialize(): Promise<void> {
    Logger.title();

    // Obtenir les clés API
    const apiKeys: APIKeys = await PromptManager.getAPIKeys();

    // Initialiser les services
    this.deepseekService = new DeepSeekService(apiKeys.deepseek);
    this.openaiService = new OpenAIService(apiKeys.openai);
    this.elevenLabsService = new ElevenLabsService(apiKeys.elevenlabs);
    this.imageGenerator = new ImageGenerator(this.openaiService);

    // Créer les dossiers nécessaires
    await this.createDirectories();
  }

  private async createDirectories(): Promise<void> {
    const directories = [
      DEFAULT_CONFIG.OUTPUT_DIR,
      DEFAULT_CONFIG.TEMP_DIR,
      `${DEFAULT_CONFIG.TEMP_DIR}/images`,
      `${DEFAULT_CONFIG.TEMP_DIR}/audio`
    ];

    await FileManager.createDirectories(directories);
  }

  async run(): Promise<void> {
    try {
      await this.initialize();

      // Obtenir les paramètres de la vidéo
      const params: VideoParameters = await PromptManager.getVideoParameters();
      this.displayParameters(params);

      // Générer les scènes avec DeepSeek
      const scenes: VideoScene[] = await this.deepseekService.generateScenes(
        params.description,
        params.style.value,
        params.format.resolution
      );

      // Générer les images et audios pour chaque scène
      await this.generateScenesContent(scenes, params);

      // Créer la vidéo finale
      const videoPath = await VideoGenerator.createVideo(
        scenes,
        params.format.width,
        params.format.height,
        DEFAULT_CONFIG.OUTPUT_DIR,
        DEFAULT_CONFIG.TEMP_DIR
      );

      // Afficher le résultat
      this.displaySuccess(videoPath);

      // Demander si on veut nettoyer les fichiers temporaires
      const shouldCleanup = await PromptManager.confirmCleanup();
      if (shouldCleanup) {
        await this.cleanup();
      }

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
      Logger.error(`❌ Erreur lors de la génération: ${errorMessage}`);
      process.exit(1);
    }
  }

  private displayParameters(params: VideoParameters): void {
    Logger.cyan('\n📋 Paramètres de la vidéo:');
    Logger.gray(`Description: ${params.description}`);
    Logger.gray(`Format: ${params.format.resolution}`);
    Logger.gray(`Style: ${params.style.name}\n`);
  }

  private async generateScenesContent(
    scenes: VideoScene[],
    params: VideoParameters
  ): Promise<void> {
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i];
      if (!scene) {
        throw new Error(`Scène ${i + 1} non trouvée`);
      }
      
      Logger.progress(i + 1, scenes.length, `Traitement de la scène ${i + 1}`);

      // Générer l'image et l'audio en parallèle
      const [imagePath, audioResult] = await Promise.all([
        this.imageGenerator.generateAndSaveImage(
          scene.image,
          params.style.value,
          params.format.width,
          params.format.height,
          DEFAULT_CONFIG.TEMP_DIR,
          i
        ),
        this.elevenLabsService.generateAudio(scene.narration, i)
      ]);

      // Mettre à jour la scène avec les chemins et la durée
      scene.imagePath = imagePath;
      scene.audioPath = audioResult.audioPath;
      scene.duration = audioResult.duration;
    }
  }

  private displaySuccess(videoPath: string): void {
    Logger.success('\n🎉 Génération terminée avec succès!');
    Logger.cyan(`📁 Vidéo sauvegardée: ${videoPath}`);
  }

  private async cleanup(): Promise<void> {
    await FileManager.removeDirectory(DEFAULT_CONFIG.TEMP_DIR);
  }
}

// Lancer l'application
const app = new VideoGeneratorApp();
app.run().catch((error) => {
  Logger.error(`Erreur fatale: ${error instanceof Error ? error.message : 'Erreur inconnue'}`);
  process.exit(1);
});