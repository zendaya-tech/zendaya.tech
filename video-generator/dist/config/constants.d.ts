import type { VideoFormat, ImageStyle } from '@/types';
export declare const VIDEO_FORMATS: VideoFormat[];
export declare const IMAGE_STYLES: ImageStyle[];
export declare const API_ENDPOINTS: {
    readonly DEEPSEEK: "https://api.deepseek.com/v1/chat/completions";
    readonly OPENAI_IMAGES: "https://api.openai.com/v1/images/generations";
};
export declare const DEFAULT_CONFIG: {
    readonly OUTPUT_DIR: "./output";
    readonly TEMP_DIR: "./temp";
    readonly MAX_SCENES: 8;
    readonly MIN_SCENES: 4;
    readonly ELEVENLABS_VOICE_ID: "21m00Tcm4TlvDq8ikWAM";
    readonly ELEVENLABS_MODEL: "eleven_multilingual_v2";
};
export declare const DALLE_SIZES: {
    readonly LANDSCAPE: "1792x1024";
    readonly PORTRAIT: "1024x1792";
    readonly SQUARE: "1024x1024";
};
//# sourceMappingURL=constants.d.ts.map