import React, { useState, useEffect, useRef, useCallback } from 'react';
import { advancedApi } from '../services/api';
import { getThumbnail, generateThumbnail } from '../utils/thumbnailCache';

interface FileListItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  createdAt: string;
  formId: string;
  formTitle: string;
  downloadUrl: string;
  previewUrl?: string;
}

interface FileListProps {
  formId?: string;
  startDate?: string;
  endDate?: string;
  fileType?: string;
  search?: string;
}

const FileList: React.FC<FileListProps> = ({
  formId,
  startDate,
  endDate,
  fileType,
  search,
}) => {
  const [files, setFiles] = useState<FileListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});
  
  const observerRef = useRef<HTMLDivElement | null>(null);
  const isLoadingRef = useRef(false);

  const loadFiles = useCallback(async (reset: boolean = false) => {
    if (isLoadingRef.current || (!hasMore && !reset)) return;
    
    isLoadingRef.current = true;
    setLoading(true);

    try {
      const response = await advancedApi.getFiles({
        formId,
        startDate: reset ? startDate : undefined,
        endDate: reset ? endDate : undefined,
        fileType,
        search,
        cursor: reset ? null : cursor,
        limit: 30,
      });

      if (response.data.success) {
        const newFiles = response.data.data.files || [];
        
        if (reset) {
          setFiles(newFiles);
        } else {
          setFiles((prev) => [...prev, ...newFiles]);
        }

        setHasMore(response.data.data.hasMore);
        setCursor(response.data.data.lastEvaluatedKey);

        for (const file of newFiles) {
          if (file.mimeType.startsWith('image/')) {
            const cached = getThumbnail(file.id);
            if (cached) {
              setThumbnailUrls((prev) => ({
                ...prev,
                [file.id]: cached,
              }));
            }
          }
        }
      }
    } catch (error) {
      console.error('Failed to load files:', error);
    } finally {
      setLoading(false);
      isLoadingRef.current = false;
    }
  }, [formId, startDate, endDate, fileType, search, cursor, hasMore]);

  useEffect(() => {
    setFiles([]);
    setCursor(null);
    setHasMore(true);
    setThumbnailUrls({});
    loadFiles(true);
  }, [formId, startDate, endDate, fileType, search]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry.isIntersecting && !isLoadingRef.current && hasMore) {
          loadFiles(false);
        }
      },
      { threshold: 0.1 }
    );

    if (observerRef.current) {
      observer.observe(observerRef.current);
    }

    return () => {
      if (observerRef.current) {
        observer.unobserve(observerRef.current);
      }
    };
  }, [loadFiles, hasMore]);

  const loadThumbnail = async (file: FileListItem) => {
    if (thumbnailUrls[file.id]) return;
    
    try {
      const response = await fetch(file.downloadUrl);
      const blob = await response.blob();
      const thumbnail = await generateThumbnail(blob);
      
      setThumbnailUrls((prev) => ({
        ...prev,
        [file.id]: thumbnail,
      }));
    } catch (error) {
      console.error('Failed to load thumbnail:', error);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (dateStr: string): string => {
    return new Date(dateStr).toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getFileIcon = (mimeType: string): string => {
    if (mimeType.startsWith('image/')) return '🖼️';
    if (mimeType === 'application/pdf') return '📄';
    if (mimeType.startsWith('video/')) return '🎥';
    if (mimeType.startsWith('audio/')) return '🎵';
    if (mimeType.includes('excel') || mimeType.includes('spreadsheet')) return '📊';
    if (mimeType.includes('word') || mimeType.includes('document')) return '📝';
    return '📁';
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {files.map((file) => (
          <div
            key={file.id}
            className="bg-white border border-gray-200 rounded-lg overflow-hidden hover:shadow-md transition-shadow"
          >
            <div
              className="h-32 bg-gray-100 flex items-center justify-center cursor-pointer"
              onClick={() => loadThumbnail(file)}
            >
              {thumbnailUrls[file.id] ? (
                <img
                  src={thumbnailUrls[file.id]}
                  alt={file.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="text-5xl">{getFileIcon(file.mimeType)}</span>
              )}
            </div>

            <div className="p-3">
              <p className="font-medium text-gray-900 truncate" title={file.name}>
                {file.name}
              </p>
              
              <div className="mt-2 text-xs text-gray-500 space-y-1">
                <p>{formatFileSize(file.size)}</p>
                <p>{formatDate(file.createdAt)}</p>
                <p className="truncate" title={file.formTitle}>
                  {file.formTitle}
                </p>
              </div>

              <div className="mt-3 flex gap-2">
                <a
                  href={file.downloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 text-center px-2 py-1 text-xs bg-blue-50 text-blue-600 rounded hover:bg-blue-100 transition-colors"
                >
                  下载
                </a>
                
                {file.previewUrl && (
                  <a
                    href={file.previewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 text-center px-2 py-1 text-xs bg-gray-50 text-gray-600 rounded hover:bg-gray-100 transition-colors"
                  >
                    预览
                  </a>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {loading && (
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-3 text-gray-500">加载中...</span>
        </div>
      )}

      {!loading && !hasMore && files.length > 0 && (
        <div className="text-center py-8 text-gray-500">
          已加载全部文件
        </div>
      )}

      {!loading && files.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          <p className="text-4xl mb-4">📭</p>
          <p>暂无文件</p>
        </div>
      )}

      <div ref={observerRef} className="h-1" />
    </div>
  );
};

export default FileList;
