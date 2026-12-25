import { randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { open, print, seal, totpMatch, totpSecret } from "../common/crypto.js";
import { Refusal } from "../common/refusal.js";
import { AppConfig } from "../config/config.js";
import type { User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";

/** La double authentification : une application sur le téléphone, et des codes de secours. */
@Injectable()
export class TwoFactorService {
  constructor(private readonly prisma: PrismaService, private readonly config: AppConfig) {}

  /** À la connexion. Un code déjà vu ne ressert pas, même dans ses trente secondes. */
  async check(user: User, given: string) {
    if (!user.totp) return;
    const code = given.toLowerCase().replace(/[^0-9a-z]/g, "");
    if (!code) throw new Refusal(401, "Code de double authentification attendu.", "otp");
    const step = totpMatch(open(this.config.dataKey, user.totp), code);
    if (step !== null) {
      const { count } = await this.prisma.user.updateMany({
        where: { id: user.id, totpStep: { lt: step } }, data: { totpStep: step },
      });
      if (count === 1) return;
    }
    const spent = await this.prisma.recoveryCode.deleteMany({ where: { userId: user.id, code: print(code) } });
    if (spent.count === 0) throw new Refusal(401, "Code de double authentification incorrect.", "otp");
  }

  /** Une clé en attente : rien ne change tant qu'un code ne l'a pas confirmée. */
  async start(id: number) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    if (user.totp) throw new Refusal(409, "La double authentification est déjà activée.");
    const secret = totpSecret();
    await this.prisma.user.update({ where: { id }, data: { totpNext: seal(this.config.dataKey, secret) } });
    const query = new URLSearchParams({ secret, issuer: "Zendaya" });
    return { secret, uri: `otpauth://totp/Zendaya:${encodeURIComponent(user.email)}?${query}` };
  }

  /** Les codes de secours ne sont montrés que cette fois. */
  async confirm(id: number, given: string) {
    const { totpNext } = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    if (!totpNext) throw new Refusal(409, "Activation à recommencer.");
    const step = totpMatch(open(this.config.dataKey, totpNext), given.replace(/\s/g, ""));
    if (step === null) throw new Refusal(400, "Code incorrect. L'heure du téléphone est-elle juste ?");
    const recovery = Array.from({ length: 8 }, () => randomBytes(5).toString("hex"));
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { totp: totpNext, totpNext: null, totpStep: step } }),
      this.prisma.recoveryCode.deleteMany({ where: { userId: id } }),
      this.prisma.recoveryCode.createMany({ data: recovery.map((code) => ({ userId: id, code: print(code) })) }),
    ]);
    return { recovery: recovery.map((code) => `${code.slice(0, 5)}-${code.slice(5)}`) };
  }

  async stop(id: number) {
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { totp: null, totpNext: null } }),
      this.prisma.recoveryCode.deleteMany({ where: { userId: id } }),
    ]);
  }
}
