export interface VideoScene {
    image: string;
    narration: string;
    imagePath?: string;
    audioPath?: string;
    duration?: number;
}
export interface VideoParameters {
    description: string;
    format: VideoFormat;
    style: ImageStyle;
}
export interface VideoFormat {
    name: string;
    resolution: string;
    width: number;
    height: number;
}
export interface ImageStyle {
    name: string;
    value: string;
}
export interface APIKeys {
    deepseek: string;
    openai: string;
    elevenlabs: string;
}
export interface AudioResult {
    audioPath: string;
    duration: number;
}
export interface DeepSeekResponse {
    scenes: VideoScene[];
}
export interface OpenAIImageResponse {
    data: Array<{
        url: string;
    }>;
}
export interface GeneratorConfig {
    outputDir: string;
    tempDir: string;
    maxScenes: number;
    minScenes: number;
}
export type VideoFormats = '1920x1080' | '1080x1920' | '1080x1080' | '1024x768';
export type ImageStyles = 'photorealistic' | 'illustration' | 'cartoon' | 'sketch' | 'watercolor' | 'oil painting' | 'digital art' | 'minimalist' | 'vintage' | 'cyberpunk';
export interface FFmpegProgress {
    frames?: number;
    currentFps?: number;
    currentKbps?: number;
    targetSize?: number;
    timemark?: string;
    percent?: number;
}
//# sourceMappingURL=index.d.ts.map