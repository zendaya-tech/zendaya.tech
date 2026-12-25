import { HttpException } from "@nestjs/common";

/** Une erreur que l'appelant peut lire. `code` est pour un programme, quand le message ne suffit pas. */
export class Refusal extends HttpException {
  readonly code: string | undefined;
  constructor(status: number, message: string, code?: string) {
    super(message, status);
    this.code = code;
  }
}
