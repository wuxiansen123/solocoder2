import React, { createContext, useContext, ReactNode } from 'react';
import type { FormField, FormSection } from '../types';

interface FormConfigContextValue {
  formId: string;
  formTitle: string;
  fields: FormField[];
  sections: FormSection[];
  themeConfig: any;
}

const FormConfigContext = createContext<FormConfigContextValue | null>(null);

export const FormConfigProvider: React.FC<{
  value: FormConfigContextValue;
  children: ReactNode;
}> = ({ value, children }) => {
  return (
    <FormConfigContext.Provider value={value}>
      {children}
    </FormConfigContext.Provider>
  );
};

export const useFormConfig = (): FormConfigContextValue => {
  const context = useContext(FormConfigContext);
  if (!context) {
    throw new Error('useFormConfig must be used within a FormConfigProvider');
  }
  return context;
};

export { FormConfigContext };
