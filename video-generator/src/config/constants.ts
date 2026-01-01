import type { VideoFormat, ImageStyle } from '@/types';

export const VIDEO_FORMATS: VideoFormat[] = [
  { name: '16:9 (Paysage - YouTube, TV)', resolution: '1920x1080', width: 1920, height: 1080 },
  { name: '9:16 (Portrait - TikTok, Instagram Stories)', resolution: '1080x1920', width: 1080, height: 1920 },
  { name: '1:1 (Carré - Instagram Post)', resolution: '1080x1080', width: 1080, height: 1080 },
  { name: '4:3 (Standard)', resolution: '1024x768', width: 1024, height: 768 }
];

export const IMAGE_STYLES: ImageStyle[] = [
  { name: 'Photoréaliste', value: 'photorealistic' },
  { name: 'Illustration', value: 'illustration' },
  { name: 'Cartoon', value: 'cartoon' },
  { name: 'Croquis', value: 'sketch' },
  { name: 'Aquarelle', value: 'watercolor' },
  { name: 'Peinture à l\'huile', value: 'oil painting' },
  { name: 'Art numérique', value: 'digital art' },
  { name: 'Minimaliste', value: 'minimalist' },
  { name: 'Vintage', value: 'vintage' },
  { name: 'Cyberpunk', value: 'cyberpunk' }
];

export const API_ENDPOINTS = {
  DEEPSEEK: 'https://api.deepseek.com/v1/chat/completions',
  OPENAI_IMAGES: 'https://api.openai.com/v1/images/generations'
} as const;

export const DEFAULT_CONFIG = {
  OUTPUT_DIR: './output',
  TEMP_DIR: './temp',
  MAX_SCENES: 8,
  MIN_SCENES: 4,
  ELEVENLABS_VOICE_ID: '21m00Tcm4TlvDq8ikWAM', // Rachel voice
  ELEVENLABS_MODEL: 'eleven_multilingual_v2'
} as const;

export const DALLE_SIZES = {
  LANDSCAPE: '1792x1024',
  PORTRAIT: '1024x1792',
  SQUARE: '1024x1024'
} as const;