import { OpenAIService } from '@/services/openai.service';
export declare class ImageGenerator {
    private openaiService;
    constructor(openaiService: OpenAIService);
    generateAndSaveImage(description: string, style: string, width: number, height: number, tempDir: string, index: number): Promise<string>;
}
//# sourceMappingURL=image.generator.d.ts.map