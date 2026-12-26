import { BadRequestException } from "@nestjs/common";
import sharp from "sharp";
import { detectUploadType, type UploadedFileData } from "../users/upload-file";

/**
 * Files kept in Postgres (bytea) until object storage is configured. Images are
 * decoded and re-encoded to WebP: that strips EXIF/GPS metadata, rejects files
 * that only claim to be images, and keeps rows small. PDFs (receipts) are kept
 * as-is after a magic-byte check.
 */
export const MAX_STORED_FILE_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_EDGE = 1600;

export interface PreparedFile {
  fileName: string;
  contentType: string;
  sizeBytes: number;
  content: Uint8Array<ArrayBuffer>;
}

export interface IncomingFile extends UploadedFileData {
  originalname?: string;
  size?: number;
}

function sniff(file: IncomingFile): string | null {
  const data = file.buffer;
  if (data?.subarray(0, 4).toString() === "GIF8") return "image/gif";
  return detectUploadType(file);
}

export async function prepareStoredFile(file: IncomingFile, opts: { allowPdf: boolean }): Promise<PreparedFile> {
  const type = sniff(file);
  const name = safeName(file.originalname);
  if (type === "application/pdf" && opts.allowPdf) {
    return { fileName: name, contentType: type, sizeBytes: file.buffer.length, content: new Uint8Array(file.buffer) };
  }
  if (!type?.startsWith("image/")) {
    throw new BadRequestException(
      opts.allowPdf ? `"${name}" isn’t a JPG, PNG, WebP, GIF or PDF.` : `"${name}" isn’t a JPG, PNG, WebP or GIF image.`,
    );
  }
  const content = await sharp(file.buffer, { limitInputPixels: 40_000_000 })
    .autoOrient()
    .resize(MAX_IMAGE_EDGE, MAX_IMAGE_EDGE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer()
    .catch(() => { throw new BadRequestException(`"${name}" couldn’t be read. Try a different file.`); });
  return {
    fileName: name.replace(/\.[a-z0-9]+$/i, "") + ".webp",
    contentType: "image/webp",
    sizeBytes: content.length,
    content: new Uint8Array(content),
  };
}

export function fileDataUrl(contentType: string, content: Uint8Array) {
  return `data:${contentType};base64,${Buffer.from(content).toString("base64")}`;
}

function safeName(name?: string) {
  const cleaned = (name ?? "file").replace(/[^\w.\- ]+/g, "_").trim().slice(0, 120);
  return cleaned || "file";
}
