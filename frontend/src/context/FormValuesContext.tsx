import React, {
  createContext,
  useContext,
  useReducer,
  ReactNode,
  useCallback,
} from 'react';

interface FormValuesState {
  values: Record<string, any>;
  errors: Record<string, string[]>;
  touchedFields: Set<string>;
  isSubmitting: boolean;
}

type FormValuesAction =
  | { type: 'SET_VALUE'; fieldId: string; value: any }
  | { type: 'SET_ERROR'; fieldId: string; errors: string[] }
  | { type: 'SET_MULTIPLE_ERRORS'; errors: Record<string, string[]> }
  | { type: 'CLEAR_ERROR'; fieldId: string }
  | { type: 'TOUCH_FIELD'; fieldId: string }
  | { type: 'SET_VALUES'; values: Record<string, any> }
  | { type: 'SET_SUBMITTING'; isSubmitting: boolean }
  | { type: 'RESET' };

const initialState: FormValuesState = {
  values: {},
  errors: {},
  touchedFields: new Set(),
  isSubmitting: false,
};

function formValuesReducer(
  state: FormValuesState,
  action: FormValuesAction
): FormValuesState {
  switch (action.type) {
    case 'SET_VALUE':
      return {
        ...state,
        values: {
          ...state.values,
          [action.fieldId]: action.value,
        },
      };

    case 'SET_ERROR':
      return {
        ...state,
        errors: {
          ...state.errors,
          [action.fieldId]: action.errors,
        },
      };

    case 'SET_MULTIPLE_ERRORS':
      return {
        ...state,
        errors: action.errors,
      };

    case 'CLEAR_ERROR':
      const newErrors = { ...state.errors };
      delete newErrors[action.fieldId];
      return {
        ...state,
        errors: newErrors,
      };

    case 'TOUCH_FIELD':
      const newTouched = new Set(state.touchedFields);
      newTouched.add(action.fieldId);
      return {
        ...state,
        touchedFields: newTouched,
      };

    case 'SET_VALUES':
      return {
        ...state,
        values: action.values,
      };

    case 'SET_SUBMITTING':
      return {
        ...state,
        isSubmitting: action.isSubmitting,
      };

    case 'RESET':
      return initialState;

    default:
      return state;
  }
}

interface FormValuesContextValue extends FormValuesState {
  setValue: (fieldId: string, value: any) => void;
  setError: (fieldId: string, errors: string[]) => void;
  setMultipleErrors: (errors: Record<string, string[]>) => void;
  clearError: (fieldId: string) => void;
  touchField: (fieldId: string) => void;
  setValues: (values: Record<string, any>) => void;
  setSubmitting: (isSubmitting: boolean) => void;
  reset: () => void;
}

const FormValuesContext = createContext<FormValuesContextValue | null>(null);

export const FormValuesProvider: React.FC<{
  initialValues?: Record<string, any>;
  children: ReactNode;
}> = ({ initialValues = {}, children }) => {
  const [state, dispatch] = useReducer(formValuesReducer, {
    ...initialState,
    values: initialValues,
  });

  const setValue = useCallback((fieldId: string, value: any) => {
    dispatch({ type: 'SET_VALUE', fieldId, value });
  }, []);

  const setError = useCallback((fieldId: string, errors: string[]) => {
    dispatch({ type: 'SET_ERROR', fieldId, errors });
  }, []);

  const setMultipleErrors = useCallback((errors: Record<string, string[]>) => {
    dispatch({ type: 'SET_MULTIPLE_ERRORS', errors });
  }, []);

  const clearError = useCallback((fieldId: string) => {
    dispatch({ type: 'CLEAR_ERROR', fieldId });
  }, []);

  const touchField = useCallback((fieldId: string) => {
    dispatch({ type: 'TOUCH_FIELD', fieldId });
  }, []);

  const setValues = useCallback((values: Record<string, any>) => {
    dispatch({ type: 'SET_VALUES', values });
  }, []);

  const setSubmitting = useCallback((isSubmitting: boolean) => {
    dispatch({ type: 'SET_SUBMITTING', isSubmitting });
  }, []);

  const reset = useCallback(() => {
    dispatch({ type: 'RESET' });
  }, []);

  const value: FormValuesContextValue = {
    ...state,
    setValue,
    setError,
    setMultipleErrors,
    clearError,
    touchField,
    setValues,
    setSubmitting,
    reset,
  };

  return (
    <FormValuesContext.Provider value={value}>
      {children}
    </FormValuesContext.Provider>
  );
};

export const useFormValues = (): FormValuesContextValue => {
  const context = useContext(FormValuesContext);
  if (!context) {
    throw new Error('useFormValues must be used within a FormValuesProvider');
  }
  return context;
};

export { FormValuesContext };
