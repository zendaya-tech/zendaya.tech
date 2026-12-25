import { Module } from "@nestjs/common";
import { createTransport } from "nodemailer";
import { AppConfig } from "../config/config.js";
import { MailService, POSTMAN, type Postman } from "./mail.service.js";

@Module({
  providers: [
    MailService,
    {
      provide: POSTMAN, inject: [AppConfig],
      useFactory: ({ mail }: AppConfig): Postman | null => {
        if (!mail) return null;
        const transport = createTransport(mail.url);
        return { send: (letter) => transport.sendMail({ from: mail.from, ...letter }) };
      },
    },
  ],
  exports: [MailService],
})
export class MailModule {}
