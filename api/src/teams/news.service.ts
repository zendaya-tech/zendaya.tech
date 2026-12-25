import { EventEmitter } from "node:events";
import { Injectable } from "@nestjs/common";

const MAX_WAITING = 20;

/**
 * Prévient les appareils d'une équipe dès qu'il y a du nouveau. En mémoire :
 * avec plusieurs serveurs, il faudrait passer par LISTEN / NOTIFY.
 */
@Injectable()
export class NewsService {
  private readonly events = new EventEmitter().setMaxListeners(0);
  private readonly waiting = new Map<number, number>();

  tell(teamId: number) {
    this.events.emit(String(teamId));
  }

  /**
   * Répond dès que l'équipe a du nouveau, ou au bout de `ms`. On écoute avant
   * de regarder (`already`) : rien ne se perd entre les deux.
   */
  async wait(userId: number, teamId: number, ms: number, left: AbortSignal, already: () => Promise<boolean>): Promise<boolean> {
    const open = this.waiting.get(userId) ?? 0;
    if (open >= MAX_WAITING) return already();
    this.waiting.set(userId, open + 1);
    let end = (_: boolean) => {};
    const heard = () => end(true);
    const stop = () => end(false);
    const news = new Promise<boolean>((done) => { end = done; });
    const timer = setTimeout(stop, ms);
    this.events.on(String(teamId), heard);
    left.addEventListener("abort", stop);
    try {
      return (await already()) || (await news);
    } finally {
      clearTimeout(timer);
      this.events.off(String(teamId), heard);
      left.removeEventListener("abort", stop);
      const others = (this.waiting.get(userId) ?? 1) - 1;
      if (others > 0) this.waiting.set(userId, others);
      else this.waiting.delete(userId);
    }
  }
}
