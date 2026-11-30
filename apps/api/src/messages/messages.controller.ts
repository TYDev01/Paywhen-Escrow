import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { ApiTags, ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { MessagesService } from "./messages.service";
import { SendMessageDto } from "./dto";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";

@ApiTags("messages")
@ApiBearerAuth()
@Controller("transactions")
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get(":id/messages")
  @RequirePermissions("transaction:read:own")
  @ApiOperation({ summary: "List the deal-chat messages for a transaction" })
  list(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.messages.listForTransaction(id, user.id);
  }

  @Post(":id/messages")
  @RequirePermissions("transaction:message")
  @ApiOperation({ summary: "Post a deal-chat message to a transaction" })
  send(@Param("id") id: string, @Body() dto: SendMessageDto, @CurrentUser() user: AuthUser) {
    return this.messages.send(id, user.id, dto);
  }
}
