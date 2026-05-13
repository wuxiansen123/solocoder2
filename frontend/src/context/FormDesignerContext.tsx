import React, { createContext, useContext, useReducer, ReactNode, useCallback } from 'react';
import type { Form, FormField, ThemeConfig } from '../types';
import { formApi, fieldApi } from '../services/api';
import toast from 'react-hot-toast';

interface FormDesignerState {
  form: Form | null;
  fields: FormField[];
  selectedFieldId: string | null;
  isLoading: boolean;
  isSaving: boolean;
  isDirty: boolean;
  error: string | null;
}

type FormDesignerAction =
  | { type: 'LOAD_START' }
  | { type: 'LOAD_SUCCESS'; payload: { form: Form; fields: FormField[] } }
  | { type: 'LOAD_FAILURE'; payload: string }
  | { type: 'SAVE_START' }
  | { type: 'SAVE_SUCCESS' }
  | { type: 'SAVE_FAILURE'; payload: string }
  | { type: 'SELECT_FIELD'; payload: string | null }
  | { type: 'UPDATE_FORM'; payload: Partial<Form> }
  | { type: 'UPDATE_THEME'; payload: ThemeConfig }
  | { type: 'ADD_FIELD'; payload: FormField }
  | { type: 'UPDATE_FIELD'; payload: FormField }
  | { type: 'DELETE_FIELD'; payload: string }
  | { type: 'REORDER_FIELDS'; payload: FormField[] }
  | { type: 'COPY_FIELD'; payload: FormField }
  | { type: 'SET_DIRTY' }
  | { type: 'PUBLISH_SUCCESS'; payload: Form };

const initialState: FormDesignerState = {
  form: null,
  fields: [],
  selectedFieldId: null,
  isLoading: false,
  isSaving: false,
  isDirty: false,
  error: null,
};

const FormDesignerContext = createContext<{
  state: FormDesignerState;
  loadForm: (formId: string) => Promise<void>;
  selectField: (fieldId: string | null) => void;
  updateForm: (updates: Partial<Form>) => void;
  updateTheme: (themeConfig: ThemeConfig) => void;
  addField: (fieldType: string, position?: number) => Promise<void>;
  updateField: (fieldId: string, config: any) => void;
  deleteField: (fieldId: string) => Promise<void>;
  reorderFields: (newOrder: string[]) => Promise<void>;
  copyField: (fieldId: string) => Promise<void>;
  saveForm: () => Promise<void>;
  publishForm: () => Promise<string | null>;
} | null>(null);

function formDesignerReducer(state: FormDesignerState, action: FormDesignerAction): FormDesignerState {
  switch (action.type) {
    case 'LOAD_START':
      return { ...state, isLoading: true, error: null };
    case 'LOAD_SUCCESS':
      return {
        ...state,
        isLoading: false,
        form: action.payload.form,
        fields: action.payload.fields,
        isDirty: false,
        error: null,
      };
    case 'LOAD_FAILURE':
      return { ...state, isLoading: false, error: action.payload };
    case 'SAVE_START':
      return { ...state, isSaving: true, error: null };
    case 'SAVE_SUCCESS':
      return { ...state, isSaving: false, isDirty: false };
    case 'SAVE_FAILURE':
      return { ...state, isSaving: false, error: action.payload };
    case 'SELECT_FIELD':
      return { ...state, selectedFieldId: action.payload };
    case 'UPDATE_FORM':
      return {
        ...state,
        form: state.form ? { ...state.form, ...action.payload } : null,
        isDirty: true,
      };
    case 'UPDATE_THEME':
      return {
        ...state,
        form: state.form
          ? { ...state.form, themeConfig: { ...state.form.themeConfig, ...action.payload } }
          : null,
        isDirty: true,
      };
    case 'ADD_FIELD':
      return {
        ...state,
        fields: [...state.fields, action.payload],
        selectedFieldId: action.payload.id,
        isDirty: true,
      };
    case 'UPDATE_FIELD':
      return {
        ...state,
        fields: state.fields.map((f) =>
          f.id === action.payload.id ? action.payload : f
        ),
        isDirty: true,
      };
    case 'DELETE_FIELD':
      return {
        ...state,
        fields: state.fields.filter((f) => f.id !== action.payload),
        selectedFieldId: state.selectedFieldId === action.payload ? null : state.selectedFieldId,
        isDirty: true,
      };
    case 'REORDER_FIELDS':
      return {
        ...state,
        fields: action.payload,
        isDirty: true,
      };
    case 'COPY_FIELD':
      return {
        ...state,
        fields: [...state.fields, action.payload],
        selectedFieldId: action.payload.id,
        isDirty: true,
      };
    case 'SET_DIRTY':
      return { ...state, isDirty: true };
    case 'PUBLISH_SUCCESS':
      return {
        ...state,
        form: action.payload,
        isDirty: false,
      };
    default:
      return state;
  }
}

export function FormDesignerProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(formDesignerReducer, initialState);

  const loadForm = useCallback(async (formId: string) => {
    dispatch({ type: 'LOAD_START' });
    try {
      const [formResponse, fieldsResponse] = await Promise.all([
        formApi.getFormById(formId),
        fieldApi.getFormFields(formId),
      ]);

      if (formResponse.data.success && fieldsResponse.data.success) {
        dispatch({
          type: 'LOAD_SUCCESS',
          payload: {
            form: formResponse.data.data!.form,
            fields: fieldsResponse.data.data!.fields,
          },
        });
      } else {
        dispatch({ type: 'LOAD_FAILURE', payload: 'Failed to load form' });
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      dispatch({
        type: 'LOAD_FAILURE',
        payload: err.response?.data?.error || 'Failed to load form',
      });
    }
  }, []);

  const selectField = useCallback((fieldId: string | null) => {
    dispatch({ type: 'SELECT_FIELD', payload: fieldId });
  }, []);

  const updateForm = useCallback((updates: Partial<Form>) => {
    dispatch({ type: 'UPDATE_FORM', payload: updates });
  }, []);

  const updateTheme = useCallback((themeConfig: ThemeConfig) => {
    dispatch({ type: 'UPDATE_THEME', payload: themeConfig });
  }, []);

  const addField = useCallback(async (fieldType: string, position?: number) => {
    if (!state.form) return;

    try {
      const response = await fieldApi.createField(state.form.id, {
        type: fieldType,
        position,
      });

      if (response.data.success && response.data.data?.field) {
        dispatch({ type: 'ADD_FIELD', payload: response.data.data.field });
        toast.success('字段已添加');
      }
    } catch (error) {
      toast.error('添加字段失败');
    }
  }, [state.form]);

  const updateField = useCallback((fieldId: string, config: any) => {
    const field = state.fields.find((f) => f.id === fieldId);
    if (field) {
      dispatch({
        type: 'UPDATE_FIELD',
        payload: { ...field, config: { ...field.config, ...config } },
      });
    }
  }, [state.fields]);

  const deleteField = useCallback(async (fieldId: string) => {
    if (!state.form) return;

    try {
      const response = await fieldApi.deleteField(state.form.id, fieldId);
      if (response.data.success) {
        dispatch({ type: 'DELETE_FIELD', payload: fieldId });
        toast.success('字段已删除');
      }
    } catch (error) {
      toast.error('删除字段失败');
    }
  }, [state.form]);

  const reorderFields = useCallback(async (newOrder: string[]) => {
    if (!state.form) return;

    const orderedFields = newOrder.map((id) => state.fields.find((f) => f.id === id)).filter(Boolean) as FormField[];

    try {
      const response = await fieldApi.reorderFields(state.form.id, newOrder);
      if (response.data.success && response.data.data?.fields) {
        dispatch({ type: 'REORDER_FIELDS', payload: response.data.data.fields });
      }
    } catch (error) {
      dispatch({ type: 'REORDER_FIELDS', payload: orderedFields });
    }
  }, [state.form, state.fields]);

  const copyField = useCallback(async (fieldId: string) => {
    if (!state.form) return;

    try {
      const response = await fieldApi.copyField(state.form.id, fieldId);
      if (response.data.success && response.data.data?.field) {
        dispatch({ type: 'COPY_FIELD', payload: response.data.data.field });
        toast.success('字段已复制');
      }
    } catch (error) {
      toast.error('复制字段失败');
    }
  }, [state.form]);

  const saveForm = useCallback(async () => {
    if (!state.form) return;

    dispatch({ type: 'SAVE_START' });

    try {
      await formApi.updateForm(state.form.id, {
        title: state.form.title,
        description: state.form.description,
        themeConfig: state.form.themeConfig,
        thankYouMessage: state.form.thankYouMessage,
        redirectUrl: state.form.redirectUrl,
        isAnonymousAllowed: state.form.isAnonymousAllowed,
        submissionsLimit: state.form.submissionsLimit,
      });

      const updates = state.fields.map((f) => ({ id: f.id, config: f.config }));
      await fieldApi.batchUpdate(state.form.id, updates);

      dispatch({ type: 'SAVE_SUCCESS' });
      toast.success('表单已保存');
    } catch (error) {
      dispatch({ type: 'SAVE_FAILURE', payload: 'Failed to save form' });
      toast.error('保存失败');
    }
  }, [state.form, state.fields]);

  const publishForm = useCallback(async () => {
    if (!state.form) return null;

    try {
      await saveForm();

      const response = await formApi.publishForm(state.form.id);
      if (response.data.success) {
        dispatch({ type: 'PUBLISH_SUCCESS', payload: response.data.data as Form & { shareUrl: string } });
        toast.success('表单已发布');
        return (response.data.data as any).shareUrl || null;
      }
    } catch (error) {
      toast.error('发布失败');
    }
    return null;
  }, [state.form, saveForm]);

  return (
    <FormDesignerContext.Provider
      value={{
        state,
        loadForm,
        selectField,
        updateForm,
        updateTheme,
        addField,
        updateField,
        deleteField,
        reorderFields,
        copyField,
        saveForm,
        publishForm,
      }}
    >
      {children}
    </FormDesignerContext.Provider>
  );
}

export function useFormDesigner() {
  const context = useContext(FormDesignerContext);
  if (!context) {
    throw new Error('useFormDesigner must be used within a FormDesignerProvider');
  }
  return context;
}
