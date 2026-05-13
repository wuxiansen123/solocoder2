import React from 'react';
import type { FormSection } from '../types';

interface StepNavigationProps {
  sections: FormSection[];
  currentSectionIndex: number;
  onPrev?: (index: number) => void;
  canGoNext?: boolean;
  canGoPrev?: boolean;
  showProgress?: boolean;
}

const StepNavigation: React.FC<StepNavigationProps> = ({
  sections,
  currentSectionIndex,
  onPrev,
  canGoNext = true,
  canGoPrev = true,
  showProgress = true,
}) => {
  if (sections.length <= 1) return null;

  const total = sections.length;
  const current = currentSectionIndex + 1;
  const progress = (current / total) * 100;

  return (
    <div className="w-full mb-6">
      {showProgress && (
        <div className="mb-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium text-gray-700">
              步骤 {current} / {total}
            </span>
            <span className="text-sm text-gray-500">
              {Math.round(progress)}% 完成
            </span>
          </div>

          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      <div className="flex justify-between">
        {currentSectionIndex > 0 && (
          <button
            type="button"
            onClick={() => onPrev?.(currentSectionIndex - 1)}
            disabled={!canGoPrev}
            className={`flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            上一步
          </button>
        )}

        <div className="flex-1" />

        {currentSectionIndex < sections.length - 1 && (
          <button
            type="button"
            onClick={() => onPrev?.(currentSectionIndex + 1)}
            disabled={!canGoNext}
            className={`flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
          >
            下一步
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 5l7 7-7 7"
              />
            </svg>
          </button>
        )}
      </div>

      <div className="flex justify-center mt-4 gap-2">
        {sections.map((section, index) => (
          <button
            key={section.id}
            type="button"
            className={`w-3 h-3 rounded-full transition-colors ${
              index === currentSectionIndex
                ? 'bg-blue-600'
                : index < currentSectionIndex
                ? 'bg-blue-400'
                : 'bg-gray-300'
            }`}
            disabled
            onClick={() => {
              if (index <= currentSectionIndex) {
                onPrev?.(index);
              }
            }}
            title={section.title}
          />
        ))}
      </div>
    </div>
  );
};

export default StepNavigation;
