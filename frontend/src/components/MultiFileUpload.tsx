import React, { useState, useRef, useCallback } from 'react';
import { formatFileSize, getFileIcon, isImageFile, validateFile } from '../utils/conditionLogic';

interface MultiFileUploadProps {
  fieldId: string;
  fieldConfig: any;
  files: File[];
  onChange: (fieldId: string, files: File[]) => void;
  errors?: string[];
  disabled?: boolean;
}

const MultiFileUpload: React.FC<MultiFileUploadProps> = ({
  fieldId,
  fieldConfig,
  files,
  onChange,
  errors = [],
  disabled = false,
}) => {
  const [dragOver, setDragOver] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<Set<string>>(new Set());
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const maxFiles = fieldConfig?.maxFiles || 1;
  const maxFileSize = (fieldConfig?.maxFileSize || 10) * 1024 * 1024;
  const allowedTypes = fieldConfig?.allowedTypes || ['image/jpeg', 'image/png', 'application/pdf'];
  const hasError = errors.length > 0;

  const generateFileKey = (file: File, index: number): string => {
    return `${file.name}-${file.size}-${file.lastModified}-${index}`;
  };

  const handleFilesSelected = useCallback(
    (selectedFiles: FileList | null) => {
      if (!selectedFiles || selectedFiles.length === 0) return;

      const newFiles: File[] = [...files];
      const remainingSlots = maxFiles - newFiles.length;
      const filesToAdd = Array.from(selectedFiles).slice(0, remainingSlots);

      for (const file of filesToAdd) {
        const validation = validateFile(file, maxFileSize, allowedTypes);
        if (!validation.valid) {
          console.error(`File ${file.name} validation failed: ${validation.error}`);
          continue;
        }
        newFiles.push(file);

        if (isImageFile(file.type)) {
          const reader = new FileReader();
          reader.onload = (e) => {
            const key = generateFileKey(file, newFiles.length - 1);
            setPreviews((prev) => ({ ...prev, [file.name]: e.target?.result as string }));
          };
          reader.readAsDataURL(file);
        }
      }

      onChange(fieldId, newFiles);
    },
    [fieldId, files, maxFiles, maxFileSize, allowedTypes, onChange]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      if (!disabled) {
        handleFilesSelected(e.dataTransfer.files);
      }
    },
    [disabled, handleFilesSelected]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
  }, []);

  const removeFile = useCallback(
    (index: number) => {
      const newFiles = [...files];
      const removedFile = newFiles[index];
      newFiles.splice(index, 1);

      if (removedFile && previews[removedFile.name]) {
        setPreviews((prev) => {
          const newPreviews = { ...prev };
          delete newPreviews[removedFile.name];
          return newPreviews;
        });
      }

      onChange(fieldId, newFiles);
    },
    [fieldId, files, previews, onChange]
  );

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFilesSelected(e.target.files);
    e.target.value = '';
  };

  return (
    <div className="w-full">
      {files.length < maxFiles && !disabled && (
        <div
          className={`relative border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-all ${
            dragOver
              ? 'border-blue-500 bg-blue-50'
              : hasError
              ? 'border-red-300 hover:border-red-400'
              : 'border-gray-300 hover:border-blue-400 hover:bg-gray-50'
          }`}
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple={maxFiles > 1}
            accept={allowedTypes.join(',')}
            onChange={handleInputChange}
            className="hidden"
            disabled={disabled}
          />

          <div className="flex flex-col items-center">
            <svg
              className="w-12 h-12 text-gray-400 mb-3"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
              />
            </svg>
            <p className="text-sm text-gray-600 mb-1">
              点击或拖拽文件到此处上传
            </p>
            <p className="text-xs text-gray-400">
              {maxFiles > 1 ? `最多 ${maxFiles} 个文件` : '选择文件'} ·
              单个文件最大 {formatFileSize(maxFileSize)}
            </p>
            {allowedTypes.length > 0 && (
              <p className="text-xs text-gray-400 mt-1">
                支持格式: {allowedTypes.map((t) => t.split('/')[1]?.toUpperCase() || t).join(', ')}
              </p>
            )}
          </div>
        </div>
      )}

      {files.length > 0 && (
        <div className="mt-4 space-y-2">
          {files.map((file, index) => {
            const fileKey = generateFileKey(file, index);
            const isUploading = uploadingFiles.has(fileKey);
            const preview = previews[file.name];

            return (
              <div
                key={fileKey}
                className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200"
              >
                <div className="w-12 h-12 flex-shrink-0 rounded overflow-hidden bg-gray-100 flex items-center justify-center">
                  {preview ? (
                    <img
                      src={preview}
                      alt={file.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl">{getFileIcon(file.type)}</span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {file.name}
                  </p>
                  <p className="text-xs text-gray-500">
                    {formatFileSize(file.size)}
                    {isUploading && ' · 上传中...'}
                  </p>
                </div>

                {!disabled && (
                  <button
                    type="button"
                    onClick={() => removeFile(index)}
                    className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                    disabled={isUploading}
                  >
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {hasError && (
        <p className="mt-2 text-sm text-red-600">{errors[0]}</p>
      )}

      {maxFiles > 1 && (
        <p className="mt-2 text-xs text-gray-400">
          已上传 {files.length}/{maxFiles} 个文件
        </p>
      )}
    </div>
  );
};

export default MultiFileUpload;
