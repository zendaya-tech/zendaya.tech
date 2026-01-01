import chalk from 'chalk';
export class Logger {
    static info(message) {
        console.log(chalk.blue(message));
    }
    static success(message) {
        console.log(chalk.green(message));
    }
    static warning(message) {
        console.log(chalk.yellow(message));
    }
    static error(message) {
        console.log(chalk.red(message));
    }
    static gray(message) {
        console.log(chalk.gray(message));
    }
    static cyan(message) {
        console.log(chalk.cyan(message));
    }
    static bold(message) {
        console.log(chalk.bold(message));
    }
    static title() {
        console.log(chalk.blue.bold('🎬 Générateur de Vidéo IA'));
        console.log(chalk.gray('Créez des vidéos automatiquement à partir de descriptions textuelles\n'));
    }
    static progress(current, total, action) {
        const percentage = Math.round((current / total) * 100);
        console.log(chalk.blue(`[${current}/${total}] ${action} (${percentage}%)`));
    }
}
//# sourceMappingURL=logger.js.map