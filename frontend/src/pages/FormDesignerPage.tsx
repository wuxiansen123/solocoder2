import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FormDesignerProvider, useFormDesigner } from '../context/FormDesignerContext';
import FieldTypesPanel from '../components/FieldTypesPanel';
import FormCanvas from '../components/FormCanvas';
import PropertiesPanel from '../components/PropertiesPanel';
import { useAuth } from '../context/AuthContext';

interface FormDesignerPageContentProps {}

const FormDesignerPageContent: React.FC<FormDesignerPageContentProps> = () => {
  const { state, loadForm, updateForm, saveForm, publishForm } = useFormDesigner();
  const { formId } = useParams<{ formId: string }>();
  const navigate = useNavigate();
  const [isPublishing, setIsPublishing] = useState(false);

  useEffect(() => {
    if (formId) {
      loadForm(formId);
    }
  }, [formId, loadForm]);

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateForm({ title: e.target.value });
  };

  const handleDescriptionChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    updateForm({ description: e.target.value });
  };

  const handlePublish = async () => {
    if (isPublishing) return;
    setIsPublishing(true);
    try {
      const shareUrl = await publishForm();
      if (shareUrl) {
        const fullUrl = `${window.location.origin}${shareUrl}`;
        navigator.clipboard.writeText(fullUrl);
        alert(`表单已发布！分享链接已复制：\n${fullUrl}`);
      }
    } finally {
      setIsPublishing(false);
    }
  };

  const handlePreview = () => {
    if (formId && state.form?.status === 'published') {
      window.open(`/form/${formId}`, '_blank');
    } else {
      alert('请先发布表单');
    }
  };

  if (state.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-500">加载表单中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-gray-100">
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="px-6 py-3 flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <button
              onClick={() => navigate('/')}
              className="text-gray-500 hover:text-gray-700"
            >
              ← 返回
            </button>
            <div className="flex flex-col">
              <input
                type="text"
                value={state.form?.title || ''}
                onChange={handleTitleChange}
                placeholder="表单标题"
                className="text-lg font-semibold border-none focus:outline-none focus:ring-0 p-0 bg-transparent"
              />
              {state.isDirty && (
                <span className="text-xs text-orange-500">● 未保存</span>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={() => saveForm()}
              disabled={state.isSaving}
              className="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
            >
              {state.isSaving ? '保存中...' : '保存'}
            </button>
            <button
              onClick={handlePreview}
              className="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
            >
              预览
            </button>
            <button
              onClick={handlePublish}
              disabled={isPublishing}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
            >
              {isPublishing ? '发布中...' : state.form?.status === 'published' ? '重新发布' : '发布'}
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        <FieldTypesPanel />
        <FormCanvas />
        <PropertiesPanel />
      </div>
    </div>
  );
};

const FormDesignerPage: React.FC = () => {
  const { state: authState } = useAuth();

  if (authState.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-500">加载中...</p>
        </div>
      </div>
    );
  }

  if (!authState.isAuthenticated) {
    return null;
  }

  return (
    <FormDesignerProvider>
      <FormDesignerPageContent />
    </FormDesignerProvider>
  );
};

export default FormDesignerPage;
