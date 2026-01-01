declare module 'elevenlabs-node' {
  export interface ElevenLabsConfig {
    apiKey: string;
  }

  export interface TextToSpeechOptions {
    voiceId: string;
    text: string;
    modelId: string;
  }

  export default class ElevenLabs {
    constructor(config: ElevenLabsConfig);
    textToSpeech(options: TextToSpeechOptions): Promise<Buffer>;
  }
}