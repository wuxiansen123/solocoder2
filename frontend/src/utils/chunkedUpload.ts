import axios from 'axios';
import { useRef, useState, useCallback } from 'react';
import md5 from 'spark-md5';

const CHUNK_SIZE = 5 * 1024 * 1024;
const MAX_RETRIES = 3;
const CONCURRENCY = 3;

export interface UploadProgress {
  uploaded: number;
  total: number;
  percent: number;
  speed: number;
}

export interface ChunkUploadResult {
  success: boolean;
  chunkIndex: number;
  error?: string;
}

export class ChunkedUploader {
  private file: File;
  private chunks: Blob[] = [];
  private chunkHashes: string[] = [];
  private uploadUrl: string;
  private uploadedChunks: Set<number> = new Set();
  private progressCallback: (progress: UploadProgress) => void;
  private startTime: number = 0;
  private lastUploaded: number = 0;

  constructor(
    file: File,
    uploadUrl: string,
    progressCallback: (progress: UploadProgress) => void
  ) {
    this.file = file;
    this.uploadUrl = uploadUrl;
    this.progressCallback = progressCallback;
    this.splitIntoChunks();
  }

  private splitIntoChunks(): void {
    const totalChunks = Math.ceil(this.file.size / CHUNK_SIZE);
    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, this.file.size);
      this.chunks.push(this.file.slice(start, end));
    }
  }

  private async calculateChunkHashes(): Promise<void> {
    const hashes: string[] = [];
    for (const chunk of this.chunks) {
      const hash = await this.calculateMD5(chunk);
      hashes.push(hash);
    }
    this.chunkHashes = hashes;
  }

  private async calculateMD5(blob: Blob): Promise<string> {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const arrayBuffer = e.target?.result as ArrayBuffer;
        const hash = md5.ArrayBuffer.hash(arrayBuffer);
        resolve(hash);
      };
      reader.readAsArrayBuffer(blob);
    });
  }

  private async uploadChunk(
    chunk: Blob,
    chunkIndex: number,
    retryCount: number = 0
  ): Promise<ChunkUploadResult> {
    const formData = new FormData();
    formData.append('file', chunk, `chunk_${chunkIndex}`);
    formData.append('chunkIndex', String(chunkIndex));
    formData.append('totalChunks', String(this.chunks.length));
    formData.append('fileName', this.file.name);
    formData.append('fileHash', this.chunkHashes[chunkIndex] || '');

    try {
      const response = await axios.post(this.uploadUrl, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        timeout: 60000,
      });

      if (response.data.success) {
        this.uploadedChunks.add(chunkIndex);
        this.updateProgress();
        return { success: true, chunkIndex };
      }

      throw new Error(response.data.message || 'Upload failed');
    } catch (error) {
      if (retryCount < MAX_RETRIES) {
        console.log(`Retrying chunk ${chunkIndex} (${retryCount + 1}/${MAX_RETRIES})`);
        await this.sleep(1000 * (retryCount + 1));
        return this.uploadChunk(chunk, chunkIndex, retryCount + 1);
      }

      return {
        success: false,
        chunkIndex,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  private updateProgress(): void {
    const uploaded = this.uploadedChunks.size * CHUNK_SIZE;
    const total = this.file.size;
    const percent = Math.round((uploaded / total) * 100);
    
    const elapsed = (Date.now() - this.startTime) / 1000;
    const speed = elapsed > 0 ? (uploaded - this.lastUploaded) / elapsed : 0;
    this.lastUploaded = uploaded;

    this.progressCallback({
      uploaded: Math.min(uploaded, total),
      total,
      percent: Math.min(percent, 100),
      speed,
    });
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  public async upload(): Promise<boolean> {
    this.startTime = Date.now();
    this.lastUploaded = 0;
    this.uploadedChunks.clear();

    await this.calculateChunkHashes();

    const pendingChunks = [...this.chunks.keys()];
    
    while (pendingChunks.length > 0) {
      const concurrentChunks = pendingChunks.splice(0, CONCURRENCY);
      const promises = concurrentChunks.map((chunkIndex) =>
        this.uploadChunk(this.chunks[chunkIndex], chunkIndex)
      );

      const results = await Promise.allSettled(promises);

      for (const result of results) {
        if (result.status === 'rejected') {
          console.error('Chunk upload failed:', result.reason);
        }
      }
    }

    const allSuccess = this.uploadedChunks.size === this.chunks.length;
    if (allSuccess) {
      await this.completeUpload();
    }

    return allSuccess;
  }

  private async completeUpload(): Promise<void> {
    try {
      await axios.post(`${this.uploadUrl}/complete`, {
        fileName: this.file.name,
        fileSize: this.file.size,
        totalChunks: this.chunks.length,
      });
    } catch (error) {
      console.error('Failed to complete upload:', error);
      throw error;
    }
  }

  public async checkExistingChunks(): Promise<number[]> {
    try {
      const fileHash = await this.calculateMD5(this.file);
      const response = await axios.get(`${this.uploadUrl}/check`, {
        params: {
          fileName: this.file.name,
          fileHash,
        },
      });

      return response.data.uploadedChunks || [];
    } catch (error) {
      console.error('Failed to check existing chunks:', error);
      return [];
    }
  }

  public async resumeUpload(): Promise<boolean> {
    const existingChunks = await this.checkExistingChunks();
    existingChunks.forEach((index) => this.uploadedChunks.add(index));
    this.updateProgress();

    return this.upload();
  }
}

export function useChunkedUpload(uploadUrl: string) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<UploadProgress>({
    uploaded: 0,
    total: 0,
    percent: 0,
    speed: 0,
  });
  const [error, setError] = useState<string | null>(null);
  const uploaderRef = useRef<ChunkedUploader | null>(null);

  const upload = useCallback(
    async (file: File): Promise<boolean> => {
      setUploading(true);
      setError(null);

      try {
        uploaderRef.current = new ChunkedUploader(file, uploadUrl, setProgress);
        const success = await uploaderRef.current.upload();

        if (!success) {
          setError('Upload failed');
        }

        return success;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Upload failed');
        return false;
      } finally {
        setUploading(false);
      }
    },
    [uploadUrl]
  );

  const resume = useCallback(async (): Promise<boolean> => {
    if (!uploaderRef.current) {
      setError('No upload to resume');
      return false;
    }

    setUploading(true);
    setError(null);

    try {
      const success = await uploaderRef.current.resumeUpload();
      return success;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Resume failed');
      return false;
    } finally {
      setUploading(false);
    }
  }, []);

  const cancel = useCallback(() => {
    uploaderRef.current = null;
    setUploading(false);
    setProgress({ uploaded: 0, total: 0, percent: 0, speed: 0 });
  }, []);

  return {
    uploading,
    progress,
    error,
    upload,
    resume,
    cancel,
  };
}

export function formatBytes(bytes: number, decimals: number = 2): string {
  if (bytes === 0) return '0 Bytes';

  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];

  const i = Math.floor(Math.log(bytes) / Math.log(k));

  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}

export function formatSpeed(bytesPerSecond: number): string {
  return formatBytes(bytesPerSecond) + '/s';
}

export function formatETA(
  uploaded: number,
  total: number,
  speed: number
): string {
  if (speed === 0 || uploaded === 0) return '--:--';

  const remaining = total - uploaded;
  const seconds = Math.round(remaining / speed);

  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;

  return `${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
