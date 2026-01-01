export declare class FileManager {
    static createDirectories(dirs: string[]): Promise<void>;
    static writeFile(filePath: string, data: Buffer | string): Promise<void>;
    static removeDirectory(dirPath: string): Promise<void>;
    static fileExists(filePath: string): Promise<boolean>;
    static getImagePath(tempDir: string, index: number): string;
    static getAudioPath(tempDir: string, index: number): string;
    static getOutputPath(outputDir: string): string;
}
//# sourceMappingURL=file-manager.d.ts.map