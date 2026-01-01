import ffmpeg from 'fluent-ffmpeg';
export class AudioUtils {
    static async getAudioDuration(audioPath) {
        return new Promise((resolve, reject) => {
            ffmpeg.ffprobe(audioPath, (err, metadata) => {
                if (err) {
                    reject(new Error(`Erreur lors de l'analyse audio: ${err.message}`));
                }
                else {
                    const duration = metadata.format.duration;
                    if (typeof duration === 'number') {
                        resolve(duration);
                    }
                    else {
                        reject(new Error('Durée audio non disponible'));
                    }
                }
            });
        });
    }
}
//# sourceMappingURL=audio-utils.js.map