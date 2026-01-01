/**
 * Exemples d'utilisation des types TypeScript du générateur de vidéo
 */

import type { 
  VideoScene, 
  VideoParameters, 
  APIKeys, 
  VideoFormat,
  ImageStyle 
} from '@/types';

// Exemple de scène vidéo typée
const exampleScene: VideoScene = {
  image: "digital art style, futuristic office with AI hologram",
  narration: "L'intelligence artificielle révolutionne le monde des entreprises",
  imagePath: "./temp/images/scene_0.png",
  audioPath: "./temp/audio/scene_0.mp3",
  duration: 4.23
};

// Exemple de paramètres vidéo
const exampleParams: VideoParameters = {
  description: "Une présentation de l'IA dans l'entreprise",
  format: {
    name: "16:9 (Paysage - YouTube, TV)",
    resolution: "1920x1080",
    width: 1920,
    height: 1080
  },
  style: {
    name: "Art numérique",
    value: "digital art"
  }
};

// Exemple de clés API
const exampleKeys: APIKeys = {
  deepseek: "sk-deepseek-xxx",
  openai: "sk-openai-xxx", 
  elevenlabs: "elevenlabs-xxx"
};

// Fonction typée pour valider une scène
function validateScene(scene: VideoScene): boolean {
  return !!(
    scene.image &&
    scene.narration &&
    scene.image.length > 10 &&
    scene.narration.length > 5
  );
}

// Fonction typée pour créer un format vidéo
function createVideoFormat(
  name: string, 
  width: number, 
  height: number
): VideoFormat {
  return {
    name,
    resolution: `${width}x${height}`,
    width,
    height
  };
}

// Fonction typée pour créer un style d'image
function createImageStyle(name: string, value: string): ImageStyle {
  return { name, value };
}

// Export des exemples pour utilisation
export {
  exampleScene,
  exampleParams,
  exampleKeys,
  validateScene,
  createVideoFormat,
  createImageStyle
};