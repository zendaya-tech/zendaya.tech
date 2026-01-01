import type { AudioResult } from '@/types';
export declare class ElevenLabsService {
    private client;
    constructor(apiKey: string);
    generateAudio(text: string, index: number): Promise<AudioResult>;
}
//# sourceMappingURL=elevenlabs.service.d.ts.map