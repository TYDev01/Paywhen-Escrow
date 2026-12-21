import { Controller, Get, Header, Param, Post, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { FilesInterceptor } from "@nestjs/platform-express";
import { FilesService, MAX_AGREEMENT_IMAGES, MAX_DISPUTE_EVIDENCE } from "./files.service";
import { MAX_STORED_FILE_BYTES, type IncomingFile } from "../common/stored-file";
import { CurrentUser, type AuthUser } from "../common/decorators/current-user.decorator";
import { RequireGoodStanding } from "../common/decorators/account-standing.decorator";

// Party authorization is enforced in the service.
@ApiTags("files")
@ApiBearerAuth()
@Controller()
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post("agreements/:id/images")
  @RequireGoodStanding()
  @ApiConsumes("multipart/form-data")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(FilesInterceptor("files", MAX_AGREEMENT_IMAGES, { limits: { fileSize: MAX_STORED_FILE_BYTES, fields: 0 } }))
  @ApiOperation({ summary: "Seller adds supporting images to an escrow" })
  addImages(@Param("id") id: string, @CurrentUser() user: AuthUser, @UploadedFiles() files?: IncomingFile[]) {
    return this.files.addAgreementImages(id, user, files ?? []);
  }

  @Get("agreements/:id/images")
  @Header("Cache-Control", "private, no-store")
  @ApiOperation({ summary: "Supporting images on an escrow (parties and staff)" })
  listImages(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.files.listAgreementImages(id, user);
  }

  @Post("disputes/:id/evidence")
  @ApiConsumes("multipart/form-data")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(FilesInterceptor("files", MAX_DISPUTE_EVIDENCE, { limits: { fileSize: MAX_STORED_FILE_BYTES, fields: 0 } }))
  @ApiOperation({ summary: "A party adds evidence (photos, screenshots, receipts) to an open dispute" })
  addEvidence(@Param("id") id: string, @CurrentUser() user: AuthUser, @UploadedFiles() files?: IncomingFile[]) {
    return this.files.addDisputeEvidence(id, user, files ?? []);
  }

  @Get("disputes/:id/evidence")
  @Header("Cache-Control", "private, no-store")
  @ApiOperation({ summary: "Evidence on a dispute (parties and the dispute team)" })
  listEvidence(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.files.listDisputeEvidence(id, user);
  }
}
