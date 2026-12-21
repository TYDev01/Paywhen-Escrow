import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import { fileDataUrl, prepareStoredFile, type IncomingFile } from "../common/stored-file";
import type { AuthUser } from "../common/decorators/current-user.decorator";

export const MAX_AGREEMENT_IMAGES = 5;
export const MAX_DISPUTE_EVIDENCE = 10;
const OPEN_DISPUTE = ["OPEN", "IN_REVIEW", "APPEALED"];

/** Supporting images on escrows and evidence on disputes, stored in Postgres. */
@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // ---------------------------------------------------------- escrow images

  async addAgreementImages(agreementId: string, user: AuthUser, files: IncomingFile[]) {
    if (!files.length) throw new BadRequestException("Choose at least one image.");
    const agreement = await this.prisma.escrowAgreement.findUnique({
      where: { id: agreementId },
      select: { sellerId: true, createdById: true, _count: { select: { images: { where: { content: { not: null } } } } } },
    });
    if (!agreement) throw new NotFoundException("Escrow not found");
    if (agreement.sellerId !== user.id && agreement.createdById !== user.id) {
      throw new ForbiddenException("Only the seller can add images to this escrow.");
    }
    if (agreement._count.images + files.length > MAX_AGREEMENT_IMAGES) {
      throw new BadRequestException(`An escrow can have up to ${MAX_AGREEMENT_IMAGES} images.`);
    }
    const prepared = await Promise.all(files.map((f) => prepareStoredFile(f, { allowPdf: false })));
    await this.prisma.agreementImage.createMany({
      data: prepared.map((p) => ({ agreementId, uploadedById: user.id, ...p })),
    });
    return this.listAgreementImages(agreementId, user);
  }

  async listAgreementImages(agreementId: string, user: AuthUser) {
    const agreement = await this.prisma.escrowAgreement.findUnique({
      where: { id: agreementId },
      select: { buyerId: true, sellerId: true },
    });
    if (!agreement) throw new NotFoundException("Escrow not found");
    const isParty = agreement.buyerId === user.id || agreement.sellerId === user.id;
    if (!isParty && !user.permissions.includes("transaction:read:any")) {
      throw new ForbiddenException("Not a party to this escrow");
    }
    const images = await this.prisma.agreementImage.findMany({
      where: { agreementId, content: { not: null } },
      orderBy: { createdAt: "asc" },
    });
    return images.map((i) => ({
      id: i.id, fileName: i.fileName, contentType: i.contentType, sizeBytes: i.sizeBytes,
      createdAt: i.createdAt, dataUrl: fileDataUrl(i.contentType, i.content!),
    }));
  }

  // -------------------------------------------------------- dispute evidence

  async addDisputeEvidence(disputeId: string, user: AuthUser, files: IncomingFile[]) {
    if (!files.length) throw new BadRequestException("Choose at least one file.");
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
      select: {
        status: true,
        transactionId: true,
        _count: { select: { evidence: true } },
        transaction: { select: { agreement: { select: { buyerId: true, sellerId: true, title: true } } } },
      },
    });
    if (!dispute) throw new NotFoundException("Dispute not found");
    const ag = dispute.transaction.agreement;
    if (ag.buyerId !== user.id && ag.sellerId !== user.id) throw new ForbiddenException("Not a party to this dispute");
    if (!OPEN_DISPUTE.includes(dispute.status)) {
      throw new ConflictException("This dispute is closed, so no more evidence can be added.");
    }
    if (dispute._count.evidence + files.length > MAX_DISPUTE_EVIDENCE) {
      throw new BadRequestException(`A dispute can have up to ${MAX_DISPUTE_EVIDENCE} files.`);
    }
    const prepared = await Promise.all(files.map((f) => prepareStoredFile(f, { allowPdf: true })));
    await this.prisma.$transaction(async (db) => {
      await db.evidence.createMany({
        data: prepared.map((p) => ({ disputeId, uploadedById: user.id, scanStatus: "PENDING" as const, ...p })),
      });
      await db.auditLog.create({
        data: {
          actorId: user.id, entityType: "Dispute", entityId: disputeId, action: "dispute.evidence_added",
          metadata: { files: prepared.length },
        },
      });
      const other = ag.buyerId === user.id ? ag.sellerId : ag.buyerId;
      if (other) {
        await this.notifications.notify(other, {
          type: "dispute.evidence",
          title: "New dispute evidence",
          body: `${prepared.length} file${prepared.length === 1 ? " was" : "s were"} added to the dispute on "${ag.title}".`,
          data: { disputeId, transactionId: dispute.transactionId },
        }, db);
      }
    });
    return this.listDisputeEvidence(disputeId, user);
  }

  async listDisputeEvidence(disputeId: string, user: AuthUser) {
    const dispute = await this.prisma.dispute.findUnique({
      where: { id: disputeId },
      select: { transaction: { select: { agreement: { select: { buyerId: true, sellerId: true } } } } },
    });
    if (!dispute) throw new NotFoundException("Dispute not found");
    const ag = dispute.transaction.agreement;
    const isParty = ag.buyerId === user.id || ag.sellerId === user.id;
    if (!isParty && !user.permissions.includes("dispute:resolve")) {
      throw new ForbiddenException("Not a party to this dispute");
    }
    const evidence = await this.prisma.evidence.findMany({
      where: { disputeId, content: { not: null } },
      orderBy: { createdAt: "asc" },
    });
    return evidence.map((e) => ({
      id: e.id,
      fileName: e.fileName,
      contentType: e.contentType,
      sizeBytes: e.sizeBytes,
      createdAt: e.createdAt,
      uploadedBy: e.uploadedById === ag.buyerId ? "BUYER" : e.uploadedById === ag.sellerId ? "SELLER" : "STAFF",
      mine: e.uploadedById === user.id,
      dataUrl: fileDataUrl(e.contentType, e.content!),
    }));
  }
}
