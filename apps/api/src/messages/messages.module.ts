import { Module } from "@nestjs/common";
import { MessagesService } from "./messages.service";
import { MessagesController } from "./messages.controller";

// Deal chat between the buyer and seller of a transaction. NotificationsService
// is provided globally, so it needs no explicit import here.
@Module({
  controllers: [MessagesController],
  providers: [MessagesService],
  exports: [MessagesService],
})
export class MessagesModule {}
