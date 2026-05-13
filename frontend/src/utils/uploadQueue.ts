const MAX_CONCURRENT_UPLOADS = 3;

interface UploadTask {
  id: string;
  file: File;
  fieldId: string;
  onProgress?: (progress: number) => void;
  onComplete?: (result: any) => void;
  onError?: (error: Error) => void;
  abortController: AbortController;
}

class UploadQueue {
  private queue: UploadTask[] = [];
  private activeUploads: Map<string, UploadTask> = new Map();
  private maxConcurrent: number;

  constructor(maxConcurrent: number = MAX_CONCURRENT_UPLOADS) {
    this.maxConcurrent = maxConcurrent;
  }

  addTask(task: Omit<UploadTask, 'abortController'>): UploadTask {
    const fullTask: UploadTask = {
      ...task,
      abortController: new AbortController(),
    };

    this.queue.push(fullTask);
    this.processQueue();

    return fullTask;
  }

  private processQueue(): void {
    while (this.activeUploads.size < this.maxConcurrent && this.queue.length > 0) {
      const task = this.queue.shift();
      if (task) {
        this.activeUploads.set(task.id, task);
        this.executeUpload(task);
      }
    }
  }

  private async executeUpload(task: UploadTask): Promise<void> {
    try {
      const formData = new FormData();
      formData.append('file', task.file);
      formData.append('fieldId', task.fieldId);

      const xhr = new XMLHttpRequest();

      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable && task.onProgress) {
          const progress = Math.round((e.loaded / e.total) * 100);
          task.onProgress!(progress);
        }
      });

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
        signal: task.abortController.signal,
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.status}`);
      }

      const result = await response.json();

      if (task.onComplete) {
        task.onComplete(result);
      }
    } catch (error) {
      if (task.onError) {
        task.onError(error as Error);
      }
    } finally {
      this.activeUploads.delete(task.id);
      this.processQueue();
    }
  }

  cancelTask(taskId: string): boolean {
    const activeTask = this.activeUploads.get(taskId);
    if (activeTask) {
      activeTask.abortController.abort();
      this.activeUploads.delete(taskId);
      return true;
    }

    const queueIndex = this.queue.findIndex((t) => t.id === taskId);
    if (queueIndex !== -1) {
      this.queue.splice(queueIndex, 1);
      return true;
    }

    return false;
  }

  cancelAll(): void {
    this.activeUploads.forEach((task) => {
      task.abortController.abort();
    });
    this.activeUploads.clear();
    this.queue = [];
  }

  getStats(): {
    queueSize: number;
    activeCount: number;
    maxConcurrent: number;
  } {
    return {
      queueSize: this.queue.length,
      activeCount: this.activeUploads.size,
      maxConcurrent: this.maxConcurrent,
    };
  }

  isTaskActive(taskId: string): boolean {
    return this.activeUploads.has(taskId);
  }

  isTaskQueued(taskId: string): boolean {
    return this.queue.some((t) => t.id === taskId);
  }
}

const globalUploadQueue = new UploadQueue(MAX_CONCURRENT_UPLOADS);

export { UploadQueue, globalUploadQueue, MAX_CONCURRENT_UPLOADS };
