import chalk from 'chalk';

export class Logger {
  static info(message: string): void {
    console.log(chalk.blue(message));
  }

  static success(message: string): void {
    console.log(chalk.green(message));
  }

  static warning(message: string): void {
    console.log(chalk.yellow(message));
  }

  static error(message: string): void {
    console.log(chalk.red(message));
  }

  static gray(message: string): void {
    console.log(chalk.gray(message));
  }

  static cyan(message: string): void {
    console.log(chalk.cyan(message));
  }

  static bold(message: string): void {
    console.log(chalk.bold(message));
  }

  static title(): void {
    console.log(chalk.blue.bold('🎬 Générateur de Vidéo IA'));
    console.log(chalk.gray('Créez des vidéos automatiquement à partir de descriptions textuelles\n'));
  }

  static progress(current: number, total: number, action: string): void {
    const percentage = Math.round((current / total) * 100);
    console.log(chalk.blue(`[${current}/${total}] ${action} (${percentage}%)`));
  }
}