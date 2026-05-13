const { v4: uuidv4 } = require('uuid');
const { FormField, Form } = require('../models');
const formService = require('./formService');
const cacheService = require('./cacheService');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const FIELD_TYPES = [
  'text',
  'textarea',
  'radio',
  'checkbox',
  'select',
  'date',
  'number',
  'email',
  'file',
];

const generateFieldId = () => `field_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

const getFormFields = async (formId, userId, versionNumber) => {
  const canView = await formService.canViewForm(formId, userId);
  if (!canView) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);
  const targetVersion = versionNumber || form.currentVersion;

  const fields = await FormField.findAll({
    where: {
      formId,
      versionNumber: targetVersion,
    },
    order: [['position', 'ASC']],
  });

  return fields.map((f) => ({
    id: f.fieldId,
    type: f.fieldType,
    position: f.position,
    config: f.config,
  }));
};

const createField = async (formId, userId, fieldData) => {
  const canEdit = await formService.canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  if (!fieldData.type || !FIELD_TYPES.includes(fieldData.type)) {
    throw new AppError('Invalid field type', 400);
  }

  const form = await Form.findByPk(formId);

  const existingFields = await FormField.findAll({
    where: {
      formId,
      versionNumber: form.currentVersion,
    },
    order: [['position', 'DESC']],
    limit: 1,
  });

  const maxPosition = existingFields.length > 0 ? existingFields[0].position : -1;
  const nextPosition = fieldData.position !== undefined ? fieldData.position : maxPosition + 1;

  if (fieldData.position !== undefined) {
    await FormField.update(
      { position: FormField.sequelize.literal('position + 1') },
      {
        where: {
          formId,
          versionNumber: form.currentVersion,
          position: { [FormField.sequelize.Op.gte]: fieldData.position },
        },
      }
    );
  }

  const fieldId = fieldData.id || generateFieldId();

  const defaultConfigs = {
    text: { label: '单行文本', placeholder: '请输入', required: false, minLength: 0, maxLength: 255 },
    textarea: { label: '多行文本', placeholder: '请输入', required: false, rows: 4, maxLength: 1000 },
    radio: { label: '单选', required: false, options: [{ value: 'option1', label: '选项1' }, { value: 'option2', label: '选项2' }] },
    checkbox: { label: '多选', required: false, options: [{ value: 'option1', label: '选项1' }, { value: 'option2', label: '选项2' }] },
    select: { label: '下拉选择', required: false, placeholder: '请选择', options: [{ value: 'option1', label: '选项1' }, { value: 'option2', label: '选项2' }] },
    date: { label: '日期', required: false, minDate: null, maxDate: null },
    number: { label: '数字', required: false, placeholder: '请输入数字', min: null, max: null, step: 1 },
    email: { label: '邮箱', required: true, placeholder: '请输入邮箱地址' },
    file: { label: '文件上传', required: false, maxSize: 10 * 1024 * 1024, allowedTypes: ['image/jpeg', 'image/png', 'application/pdf'], multiple: false },
  };

  const field = await FormField.create({
    formId,
    versionNumber: form.currentVersion,
    fieldId,
    fieldType: fieldData.type,
    position: nextPosition,
    config: {
      ...defaultConfigs[fieldData.type],
      ...fieldData.config,
    },
  });

  return {
    id: field.fieldId,
    type: field.fieldType,
    position: field.position,
    config: field.config,
  };
};

const updateField = async (formId, fieldId, userId, updates) => {
  const canEdit = await formService.canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);

  const field = await FormField.findOne({
    where: {
      formId,
      versionNumber: form.currentVersion,
      fieldId,
    },
  });

  if (!field) {
    throw new AppError('Field not found', 404);
  }

  const validUpdates = {};
  if (updates.config !== undefined) {
    validUpdates.config = {
      ...field.config,
      ...updates.config,
    };
  }

  if (Object.keys(validUpdates).length > 0) {
    await field.update(validUpdates);
  }

  return {
    id: field.fieldId,
    type: field.fieldType,
    position: field.position,
    config: field.config,
  };
};

const deleteField = async (formId, fieldId, userId) => {
  const canEdit = await formService.canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);

  const field = await FormField.findOne({
    where: {
      formId,
      versionNumber: form.currentVersion,
      fieldId,
    },
  });

  if (!field) {
    throw new AppError('Field not found', 404);
  }

  const deletedPosition = field.position;
  await field.destroy();

  await FormField.update(
    { position: FormField.sequelize.literal('position - 1') },
    {
      where: {
        formId,
        versionNumber: form.currentVersion,
        position: { [FormField.sequelize.Op.gt]: deletedPosition },
      },
    }
  );

  return { message: 'Field deleted successfully' };
};

const reorderFields = async (formId, userId, newOrder) => {
  const canEdit = await formService.canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);

  for (let i = 0; i < newOrder.length; i++) {
    const fieldId = newOrder[i];
    await FormField.update(
      { position: i },
      {
        where: {
          formId,
          versionNumber: form.currentVersion,
          fieldId,
        },
      }
    );
  }

  return getFormFields(formId, userId, form.currentVersion);
};

const copyField = async (formId, fieldId, userId) => {
  const canEdit = await formService.canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);

  const field = await FormField.findOne({
    where: {
      formId,
      versionNumber: form.currentVersion,
      fieldId,
    },
  });

  if (!field) {
    throw new AppError('Field not found', 404);
  }

  const existingFields = await FormField.findAll({
    where: {
      formId,
      versionNumber: form.currentVersion,
    },
    order: [['position', 'DESC']],
    limit: 1,
  });

  const maxPosition = existingFields.length > 0 ? existingFields[0].position : -1;

  const newFieldId = generateFieldId();
  const newConfig = { ...field.config };
  if (newConfig.label) {
    newConfig.label = `${newConfig.label} (副本)`;
  }

  const newField = await FormField.create({
    formId,
    versionNumber: form.currentVersion,
    fieldId: newFieldId,
    fieldType: field.fieldType,
    position: maxPosition + 1,
    config: newConfig,
  });

  return {
    id: newField.fieldId,
    type: newField.fieldType,
    position: newField.position,
    config: newField.config,
  };
};

const moveField = async (formId, fieldId, userId, newPosition) => {
  const canEdit = await formService.canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);

  const field = await FormField.findOne({
    where: {
      formId,
      versionNumber: form.currentVersion,
      fieldId,
    },
  });

  if (!field) {
    throw new AppError('Field not found', 404);
  }

  const oldPosition = field.position;

  if (oldPosition === newPosition) {
    return getFormFields(formId, userId, form.currentVersion);
  }

  if (newPosition < oldPosition) {
    await FormField.update(
      { position: FormField.sequelize.literal('position + 1') },
      {
        where: {
          formId,
          versionNumber: form.currentVersion,
          position: {
            [FormField.sequelize.Op.between]: [newPosition, oldPosition - 1],
          },
        },
      }
    );
  } else {
    await FormField.update(
      { position: FormField.sequelize.literal('position - 1') },
      {
        where: {
          formId,
          versionNumber: form.currentVersion,
          position: {
            [FormField.sequelize.Op.between]: [oldPosition + 1, newPosition],
          },
        },
      }
    );
  }

  await field.update({ position: newPosition });

  return getFormFields(formId, userId, form.currentVersion);
};

const batchUpdateFields = async (formId, userId, fieldUpdates) => {
  const canEdit = await formService.canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);

  for (const update of fieldUpdates) {
    await FormField.update(
      { config: update.config },
      {
        where: {
          formId,
          versionNumber: form.currentVersion,
          fieldId: update.id,
        },
      }
    );
  }

  return getFormFields(formId, userId, form.currentVersion);
};

module.exports = {
  FIELD_TYPES,
  getFormFields,
  createField,
  updateField,
  deleteField,
  reorderFields,
  copyField,
  moveField,
  batchUpdateFields,
};
