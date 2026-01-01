import type { VideoScene } from '@/types';
export declare class DeepSeekService {
    private apiKey;
    constructor(apiKey: string);
    generateScenes(description: string, style: string, format: string): Promise<VideoScene[]>;
    private buildPrompt;
}
//# sourceMappingURL=deepseek.service.d.ts.map