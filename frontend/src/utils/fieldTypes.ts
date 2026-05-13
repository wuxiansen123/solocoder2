import type { FieldType, FormFieldConfig } from '../types';

export const FIELD_TYPES: FieldType[] = [
  {
    type: 'text',
    label: '单行文本',
    icon: '📝',
    defaultConfig: {
      label: '单行文本',
      placeholder: '请输入',
      required: false,
      minLength: 0,
      maxLength: 255,
    },
  },
  {
    type: 'textarea',
    label: '多行文本',
    icon: '📄',
    defaultConfig: {
      label: '多行文本',
      placeholder: '请输入',
      required: false,
      rows: 4,
      maxLength: 1000,
    },
  },
  {
    type: 'radio',
    label: '单选',
    icon: '🔘',
    defaultConfig: {
      label: '单选',
      required: false,
      options: [
        { value: 'option1', label: '选项1' },
        { value: 'option2', label: '选项2' },
      ],
    },
  },
  {
    type: 'checkbox',
    label: '多选',
    icon: '☑️',
    defaultConfig: {
      label: '多选',
      required: false,
      options: [
        { value: 'option1', label: '选项1' },
        { value: 'option2', label: '选项2' },
      ],
    },
  },
  {
    type: 'select',
    label: '下拉选择',
    icon: '📋',
    defaultConfig: {
      label: '下拉选择',
      required: false,
      placeholder: '请选择',
      options: [
        { value: 'option1', label: '选项1' },
        { value: 'option2', label: '选项2' },
      ],
    },
  },
  {
    type: 'date',
    label: '日期',
    icon: '📅',
    defaultConfig: {
      label: '日期',
      required: false,
      minDate: null,
      maxDate: null,
    },
  },
  {
    type: 'number',
    label: '数字',
    icon: '🔢',
    defaultConfig: {
      label: '数字',
      required: false,
      placeholder: '请输入数字',
      min: null,
      max: null,
      step: 1,
    },
  },
  {
    type: 'email',
    label: '邮箱',
    icon: '📧',
    defaultConfig: {
      label: '邮箱',
      required: true,
      placeholder: '请输入邮箱地址',
    },
  },
  {
    type: 'file',
    label: '文件上传',
    icon: '📎',
    defaultConfig: {
      label: '文件上传',
      required: false,
      maxSize: 10 * 1024 * 1024,
      allowedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
      multiple: false,
    },
  },
];

export const getFieldTypeInfo = (type: string): FieldType | undefined => {
  return FIELD_TYPES.find((f) => f.type === type);
};
