const THUMBNAIL_TTL = 24 * 60 * 60 * 1000;

const getThumbnailCacheKey = (fileId: string): string => {
  return `thumbnail:${fileId}`;
};

const getThumbnail = (fileId: string): string | null => {
  try {
    const item = localStorage.getItem(getThumbnailCacheKey(fileId));
    if (!item) return null;

    const cached = JSON.parse(item);
    const now = Date.now();

    if (now > cached.expiresAt) {
      localStorage.removeItem(getThumbnailCacheKey(fileId));
      return null;
    }

    return cached.base64;
  } catch (error) {
    console.error('Failed to get thumbnail from cache:', error);
    return null;
  }
};

const setThumbnail = (fileId: string, base64: string): void => {
  try {
    const item = {
      base64,
      expiresAt: Date.now() + THUMBNAIL_TTL,
    };

    localStorage.setItem(getThumbnailCacheKey(fileId), JSON.stringify(item));
  } catch (error) {
    console.error('Failed to set thumbnail cache:', error);
  }
};

const clearThumbnailCache = (fileId?: string): void => {
  if (fileId) {
    localStorage.removeItem(getThumbnailCacheKey(fileId));
  } else {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('thumbnail:')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key));
  }
};

const generateThumbnail = async (
  file: File | Blob,
  maxWidth: number = 200,
  maxHeight: number = 200
): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      const img = new Image();

      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;

        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.floor(width * ratio);
          height = Math.floor(height * ratio);
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Failed to get canvas context'));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        const thumbnail = canvas.toDataURL('image/webp', 0.8);
        resolve(thumbnail);
      };

      img.onerror = () => {
        reject(new Error('Failed to load image'));
      };

      img.src = e.target?.result as string;
    };

    reader.onerror = () => {
      reject(new Error('Failed to read file'));
    };

    reader.readAsDataURL(file);
  });
};

const generateAndCacheThumbnail = async (
  fileId: string,
  file: File | Blob
): Promise<string> => {
  const cached = getThumbnail(fileId);
  if (cached) {
    return cached;
  }

  const thumbnail = await generateThumbnail(file);
  setThumbnail(fileId, thumbnail);
  return thumbnail;
};

export {
  getThumbnail,
  setThumbnail,
  clearThumbnailCache,
  generateThumbnail,
  generateAndCacheThumbnail,
  THUMBNAIL_TTL,
};
