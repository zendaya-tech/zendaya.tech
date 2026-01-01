export declare class OpenAIService {
    private apiKey;
    constructor(apiKey: string);
    generateImage(description: string, style: string, width: number, height: number, index: number): Promise<string>;
    private getDalleSize;
}
//# sourceMappingURL=openai.service.d.ts.map