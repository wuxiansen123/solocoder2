import { app } from 'electron';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import { getAttachmentsPath } from '../database/init';

export interface Attachment {
  id: string;
  filename: string;
  originalName: string;
  size: number;
  mimeType: string;
  uploadedAt: string;
}

export function saveAttachment(
  transactionId: number,
  fileData: Buffer,
  originalName: string,
  mimeType: string
): Attachment {
  const transactionDir = path.join(getAttachmentsPath(), String(transactionId));
  if (!fs.existsSync(transactionDir)) {
    fs.mkdirSync(transactionDir, { recursive: true });
  }

  const ext = path.extname(originalName) || '.bin';
  const filename = `${randomUUID()}${ext}`;
  const filePath = path.join(transactionDir, filename);

  fs.writeFileSync(filePath, fileData);

  return {
    id: randomUUID(),
    filename,
    originalName,
    size: fileData.length,
    mimeType,
    uploadedAt: new Date().toISOString()
  };
}

export function getAttachmentPath(transactionId: number, filename: string): string {
  return path.join(getAttachmentsPath(), String(transactionId), filename);
}

export function deleteAttachment(transactionId: number, filename: string): void {
  const filePath = getAttachmentPath(transactionId, filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  const transactionDir = path.join(getAttachmentsPath(), String(transactionId));
  if (fs.existsSync(transactionDir) && fs.readdirSync(transactionDir).length === 0) {
    fs.rmdirSync(transactionDir);
  }
}

export function deleteAllAttachments(transactionId: number): void {
  const transactionDir = path.join(getAttachmentsPath(), String(transactionId));
  if (fs.existsSync(transactionDir)) {
    fs.readdirSync(transactionDir).forEach(file => {
      fs.unlinkSync(path.join(transactionDir, file));
    });
    fs.rmdirSync(transactionDir);
  }
}

export function getAttachmentBuffer(transactionId: number, filename: string): Buffer | null {
  const filePath = getAttachmentPath(transactionId, filename);
  if (fs.existsSync(filePath)) {
    return fs.readFileSync(filePath);
  }
  return null;
}
