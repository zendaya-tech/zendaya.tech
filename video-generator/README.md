# 🎬 Générateur de Vidéo IA (TypeScript)

Un outil en ligne de commande moderne qui génère automatiquement des vidéos à partir de descriptions textuelles en utilisant l'IA.

## 🚀 Fonctionnalités

- **Architecture TypeScript** avec types stricts et path aliases
- **Génération de scénarios** avec DeepSeek
- **Création d'images** avec DALL-E 3
- **Synthèse vocale** avec ElevenLabs
- **Assemblage vidéo** automatique avec FFmpeg
- **Durée adaptative** : chaque scène dure exactement le temps de sa narration audio
- **Formats multiples** (16:9, 9:16, 1:1, 4:3)
- **Styles variés** (photoréaliste, illustration, cartoon, etc.)

## 📋 Prérequis

- Node.js 18+
- pnpm
- Clé API DeepSeek
- Clé API OpenAI (pour DALL-E 3)
- Clé API ElevenLabs

## 🛠️ Installation

```bash
cd video-generator
pnpm install
```

## 🎯 Utilisation

### Mode développement (TypeScript direct)
```bash
pnpm dev
```

### Mode production (compilation puis exécution)
```bash
pnpm build
pnpm start
```

### Vérification des types
```bash
pnpm run type-check
```

## 📁 Structure du projet

```
video-generator/
├── src/                    # Code source TypeScript
│   ├── types/             # Définitions de types
│   │   ├── index.ts       # Types principaux
│   │   └── elevenlabs.d.ts # Types pour ElevenLabs
│   ├── config/            # Configuration
│   │   └── constants.ts   # Constantes de l'application
│   ├── utils/             # Utilitaires
│   │   ├── logger.ts      # Système de logs colorés
│   │   ├── file-manager.ts # Gestion des fichiers
│   │   ├── prompts.ts     # Interface utilisateur
│   │   └── audio-utils.ts # Utilitaires audio
│   ├── services/          # Services API
│   │   ├── deepseek.service.ts    # Service DeepSeek
│   │   ├── openai.service.ts      # Service OpenAI
│   │   └── elevenlabs.service.ts  # Service ElevenLabs
│   ├── generators/        # Générateurs de contenu
│   │   ├── image.generator.ts     # Génération d'images
│   │   └── video.generator.ts     # Assemblage vidéo
│   └── main.ts           # Point d'entrée principal
├── dist/                 # Code compilé (généré)
├── tsconfig.json         # Configuration TypeScript
├── build.js             # Script de build personnalisé
├── package.json         # Configuration du projet
├── .env.example         # Exemple de configuration
├── output/              # Vidéos générées
└── temp/                # Fichiers temporaires
```

## 🔧 Configuration TypeScript

### Path Aliases configurés

```typescript
// tsconfig.json
{
  "compilerOptions": {
    "baseUrl": "./",
    "paths": {
      "@/*": ["src/*"],
      "@/types/*": ["src/types/*"],
      "@/utils/*": ["src/utils/*"],
      "@/services/*": ["src/services/*"],
      "@/config/*": ["src/config/*"],
      "@/generators/*": ["src/generators/*"]
    }
  }
}
```

### Utilisation des alias dans le code

```typescript
import type { VideoScene } from '@/types';
import { Logger } from '@/utils/logger';
import { DeepSeekService } from '@/services/deepseek.service';
import { DEFAULT_CONFIG } from '@/config/constants';
```

### Types stricts activés

- `strict: true`
- `noImplicitAny: true`
- `strictNullChecks: true`
- `noUncheckedIndexedAccess: true`
- `exactOptionalPropertyTypes: true`

## 🔧 Configuration des variables d'environnement

Créez un fichier `.env` basé sur `.env.example` :

```bash
cp .env.example .env
```

Puis remplissez vos clés API :

```env
DEEPSEEK_API_KEY=your_deepseek_api_key_here
OPENAI_API_KEY=your_openai_api_key_here
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
```

## 🎨 Exemple d'utilisation

```bash
$ pnpm dev

🎬 Générateur de Vidéo IA
Créez des vidéos automatiquement à partir de descriptions textuelles

? Clé API DeepSeek: ••••••••••••••••••••••••••••••••••••••••••••••••••••
? Clé API ElevenLabs: ••••••••••••••••••••••••••••••••••••••••••••••••••••
? Clé API OpenAI (pour DALL-E 3): ••••••••••••••••••••••••••••••••••••••••••••••••••••
? Description de la vidéo à générer: Une présentation de l'intelligence artificielle dans l'entreprise
? Format de la vidéo: 16:9 (Paysage - YouTube, TV)
? Style des images: Art numérique

📋 Paramètres de la vidéo:
Description: Une présentation de l'intelligence artificielle dans l'entreprise
Format: 1920x1080
Style: Art numérique

🤖 Génération des scènes avec DeepSeek...
✅ 6 scènes générées
[1/6] Traitement de la scène 1 (17%)
🎨 Génération de l'image 1...
🎵 Génération de l'audio 1...
✅ Image 1 générée
✅ Audio 1 généré (4.23s)
...
🎬 Assemblage de la vidéo...
Progression: 100%
✅ Vidéo créée avec succès: ./output/video_1704123456789.mp4

🎉 Génération terminée avec succès!
📁 Vidéo sauvegardée: ./output/video_1704123456789.mp4
```

## 🏗️ Architecture

### Services modulaires

- **DeepSeekService** : Génération de scénarios avec l'API DeepSeek
- **OpenAIService** : Génération d'images avec DALL-E 3
- **ElevenLabsService** : Synthèse vocale multilingue

### Générateurs spécialisés

- **ImageGenerator** : Gestion complète de la génération et sauvegarde d'images
- **VideoGenerator** : Assemblage vidéo avec FFmpeg

### Utilitaires typés

- **Logger** : Système de logs colorés avec méthodes typées
- **FileManager** : Gestion des fichiers avec gestion d'erreurs
- **PromptManager** : Interface utilisateur avec validation

## 🔍 Processus de génération

1. **Initialisation** : Configuration des services avec les clés API
2. **Paramètres** : Collecte des paramètres utilisateur via interface interactive
3. **Scénario** : DeepSeek génère un storyboard structuré
4. **Contenu** : Génération parallèle des images (DALL-E 3) et audio (ElevenLabs)
5. **Durée** : Calcul automatique de la durée basée sur l'audio
6. **Assemblage** : FFmpeg combine tout en vidéo finale

## 🚨 Avantages TypeScript

- **Sécurité des types** : Détection d'erreurs à la compilation
- **IntelliSense** : Autocomplétion et documentation intégrée
- **Refactoring sûr** : Renommage et restructuration sans risque
- **Path aliases** : Imports propres et maintenables
- **Architecture modulaire** : Code organisé et réutilisable

## 🛠️ Scripts disponibles

```bash
pnpm dev          # Mode développement avec watch
pnpm start        # Exécution directe du TypeScript
pnpm build        # Compilation vers JavaScript
pnpm type-check   # Vérification des types sans compilation
pnpm clean        # Nettoyage du dossier dist
```

## 📝 Licence

MIT - Zendaya Technology