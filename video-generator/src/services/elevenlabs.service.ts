import ElevenLabs from 'elevenlabs-node';
import type { AudioResult } from '@/types';
import { DEFAULT_CONFIG } from '@/config/constants';
import { Logger } from '@/utils/logger';
import { AudioUtils } from '@/utils/audio-utils';

export class ElevenLabsService {
  private client: ElevenLabs;

  constructor(apiKey: string) {
    this.client = new ElevenLabs({ apiKey });
  }

  async generateAudio(text: string, index: number): Promise<AudioResult> {
    Logger.info(`🎵 Génération de l'audio ${index + 1}...`);

    try {
      const audioBuffer = await this.client.textToSpeech({
        voiceId: DEFAULT_CONFIG.ELEVENLABS_VOICE_ID,
        text: text,
        modelId: DEFAULT_CONFIG.ELEVENLABS_MODEL
      });

      if (!audioBuffer) {
        throw new Error('Buffer audio vide reçu d\'ElevenLabs');
      }

      const audioPath = `${DEFAULT_CONFIG.TEMP_DIR}/audio/scene_${index}.mp3`;
      
      // Sauvegarder le fichier audio
      await import('fs/promises').then(fs => fs.writeFile(audioPath, audioBuffer));
      
      // Obtenir la durée de l'audio
      const duration = await AudioUtils.getAudioDuration(audioPath);
      
      Logger.success(`✅ Audio ${index + 1} généré (${duration.toFixed(2)}s)`);
      
      return {
        audioPath,
        duration
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
      Logger.error(`Erreur lors de la génération de l'audio ${index + 1}: ${errorMessage}`);
      throw error;
    }
  }
}