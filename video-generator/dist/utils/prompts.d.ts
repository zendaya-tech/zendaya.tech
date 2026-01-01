import type { VideoParameters, APIKeys } from '@/types';
export declare class PromptManager {
    static getAPIKeys(): Promise<APIKeys>;
    static getVideoParameters(): Promise<VideoParameters>;
    static confirmCleanup(): Promise<boolean>;
}
//# sourceMappingURL=prompts.d.ts.map