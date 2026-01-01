import inquirer from 'inquirer';
import { VIDEO_FORMATS, IMAGE_STYLES } from '@/config/constants';
export class PromptManager {
    static async getAPIKeys() {
        const answers = await inquirer.prompt([
            {
                type: 'password',
                name: 'deepseek',
                message: 'Clé API DeepSeek:',
                default: process.env.DEEPSEEK_API_KEY,
                validate: (input) => input.length > 0 || 'La clé API DeepSeek est requise'
            },
            {
                type: 'password',
                name: 'openai',
                message: 'Clé API OpenAI (pour DALL-E 3):',
                default: process.env.OPENAI_API_KEY,
                validate: (input) => input.length > 0 || 'La clé API OpenAI est requise pour DALL-E 3'
            },
            {
                type: 'password',
                name: 'elevenlabs',
                message: 'Clé API ElevenLabs:',
                default: process.env.ELEVENLABS_API_KEY,
                validate: (input) => input.length > 0 || 'La clé API ElevenLabs est requise'
            }
        ]);
        return answers;
    }
    static async getVideoParameters() {
        const answers = await inquirer.prompt([
            {
                type: 'input',
                name: 'description',
                message: 'Description de la vidéo à générer:',
                validate: (input) => input.length > 10 || 'La description doit faire au moins 10 caractères'
            },
            {
                type: 'list',
                name: 'format',
                message: 'Format de la vidéo:',
                choices: VIDEO_FORMATS.map(format => ({
                    name: format.name,
                    value: format
                }))
            },
            {
                type: 'list',
                name: 'style',
                message: 'Style des images:',
                choices: IMAGE_STYLES.map(style => ({
                    name: style.name,
                    value: style
                }))
            }
        ]);
        return answers;
    }
    static async confirmCleanup() {
        const { cleanup } = await inquirer.prompt([{
                type: 'confirm',
                name: 'cleanup',
                message: 'Supprimer les fichiers temporaires?',
                default: true
            }]);
        return cleanup;
    }
}
//# sourceMappingURL=prompts.js.map