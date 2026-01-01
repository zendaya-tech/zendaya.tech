import ffmpeg from 'fluent-ffmpeg';
import ffmpegStatic from 'ffmpeg-static';
import { Logger } from '@/utils/logger';
import { FileManager } from '@/utils/file-manager';
// Configuration FFmpeg
if (ffmpegStatic) {
    ffmpeg.setFfmpegPath(ffmpegStatic);
}
export class VideoGenerator {
    static async createVideo(scenes, width, height, outputDir, tempDir) {
        Logger.info('🎬 Assemblage de la vidéo...');
        const outputPath = FileManager.getOutputPath(outputDir);
        return new Promise((resolve, reject) => {
            let command = ffmpeg();
            // Ajouter chaque scène
            scenes.forEach((scene, index) => {
                if (!scene.duration) {
                    throw new Error(`Durée manquante pour la scène ${index + 1}`);
                }
                command = command
                    .input(FileManager.getImagePath(tempDir, index))
                    .inputOptions(['-loop 1', `-t ${scene.duration}`])
                    .input(FileManager.getAudioPath(tempDir, index));
            });
            // Configuration de sortie
            command
                .complexFilter([
                // Redimensionner et ajuster les images
                ...scenes.map((_, i) => `[${i * 2}:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setpts=PTS-STARTPTS[v${i}]`),
                // Concaténer les vidéos
                `${scenes.map((_, i) => `[v${i}][${i * 2 + 1}:a]`).join('')}concat=n=${scenes.length}:v=1:a=1[outv][outa]`
            ])
                .outputOptions([
                '-map [outv]',
                '-map [outa]',
                '-c:v libx264',
                '-c:a aac',
                '-pix_fmt yuv420p',
                '-movflags +faststart'
            ])
                .output(outputPath)
                .on('start', (commandLine) => {
                Logger.gray(`Commande FFmpeg: ${commandLine}`);
            })
                .on('progress', (progress) => {
                if (progress.percent) {
                    Logger.info(`Progression: ${Math.round(progress.percent)}%`);
                }
            })
                .on('end', () => {
                Logger.success(`✅ Vidéo créée avec succès: ${outputPath}`);
                resolve(outputPath);
            })
                .on('error', (error) => {
                Logger.error(`Erreur FFmpeg: ${error.message}`);
                reject(error);
            })
                .run();
        });
    }
}
//# sourceMappingURL=video.generator.js.map