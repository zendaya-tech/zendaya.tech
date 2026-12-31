import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { AppConfig } from "../config/config.js";
import { Prisma, PrismaClient } from "../generated/prisma/client.js";

/** La base, ou la transaction en cours : ce qu'on passe à un service pour agir d'un seul bloc. */
export type Db = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: AppConfig) {
    super({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

const failed = (code: string) => (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

/** Cette ligne existe déjà. */
export const isDuplicate = failed("P2002");
/** La ligne à changer ou à effacer n'existe pas. */
export const isMissing = failed("P2025");
/** Ce à quoi la ligne se rattache n'existe plus. */
export const isOrphan = failed("P2003");
