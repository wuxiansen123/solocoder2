const { v4: uuidv4 } = require('uuid');
const { Form, FormVersion, FormField, TeamMember, User } = require('../models');
const teamService = require('./teamService');
const cacheService = require('./cacheService');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const { sequelize } = require('../models');

const canEditForm = async (formId, userId) => {
  const form = await Form.findByPk(formId);
  if (!form) return false;

  const role = await teamService.checkTeamRole(form.teamId, userId);
  return role === 'admin' || role === 'editor' || form.creatorId === userId;
};

const canViewForm = async (formId, userId) => {
  const form = await Form.findByPk(formId);
  if (!form) return false;

  const role = await teamService.checkTeamRole(form.teamId, userId);
  return role !== null;
};

const canManageSubmissions = async (formId, userId) => {
  const form = await Form.findByPk(formId);
  if (!form) return false;

  if (form.creatorId === userId) return true;

  const role = await teamService.checkTeamRole(form.teamId, userId);
  return role === 'admin' || role === 'editor';
};

const getTeamForms = async (teamId, userId) => {
  const role = await teamService.checkTeamRole(teamId, userId);
  if (!role) {
    throw new AppError('Access denied', 403);
  }

  const forms = await Form.findAll({
    where: { teamId },
    include: [
      {
        model: User,
        as: 'creator',
        attributes: ['id', 'name', 'email', 'avatarUrl'],
      },
    ],
    order: [['created_at', 'DESC']],
  });

  return forms.map((f) => f.toJSON());
};

const getFormById = async (formId, userId) => {
  const canView = await canViewForm(formId, userId);
  if (!canView) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId, {
    include: [
      {
        model: User,
        as: 'creator',
        attributes: ['id', 'name', 'email', 'avatarUrl'],
      },
      {
        model: FormVersion,
        as: 'versions',
        order: [['version_number', 'DESC']],
        limit: 10,
      },
    ],
  });

  if (!form) {
    throw new AppError('Form not found', 404);
  }

  return form.toJSON();
};

const createForm = async (teamId, userId, formData) => {
  const role = await teamService.checkTeamRole(teamId, userId);
  if (!role || (role === 'viewer')) {
    throw new AppError('Insufficient permissions to create forms', 403);
  }

  if (!formData.title) {
    throw new AppError('Form title is required', 400);
  }

  const form = await Form.create({
    teamId,
    creatorId: userId,
    title: formData.title,
    description: formData.description,
    status: 'draft',
    currentVersion: 1,
    themeConfig: formData.themeConfig || {},
    thankYouMessage: formData.thankYouMessage,
    redirectUrl: formData.redirectUrl,
    isAnonymousAllowed: formData.isAnonymousAllowed || false,
    submissionsLimit: formData.submissionsLimit,
  });

  return form.toJSON();
};

const updateForm = async (formId, userId, updates) => {
  const canEdit = await canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  if (form.status === 'published' && updates.status !== undefined) {
  }

  const allowedUpdates = [
    'title',
    'description',
    'themeConfig',
    'thankYouMessage',
    'redirectUrl',
    'isAnonymousAllowed',
    'submissionsLimit',
  ];

  const validUpdates = {};
  for (const key of allowedUpdates) {
    if (updates[key] !== undefined) {
      validUpdates[key] = updates[key];
    }
  }

  await form.update(validUpdates);

  if (form.status === 'published') {
    await cacheService.invalidateFormCache(formId);
  }

  return form.toJSON();
};

const deleteForm = async (formId, userId) => {
  const canEdit = await canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  await form.destroy();
  await cacheService.invalidateFormCache(formId);

  return { message: 'Form deleted successfully' };
};

const publishForm = async (formId, userId) => {
  const canEdit = await canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  let newVersion = form.currentVersion;

  if (form.status === 'published' && form.publishedVersion === form.currentVersion) {
    newVersion = form.currentVersion + 1;
  }

  const t = await sequelize.transaction();

  try {
    await FormVersion.create({
      formId,
      versionNumber: newVersion,
      title: form.title,
      description: form.description,
      themeConfig: form.themeConfig,
      thankYouMessage: form.thankYouMessage,
      redirectUrl: form.redirectUrl,
      createdBy: userId,
    }, { transaction: t });

    const currentFields = await FormField.findAll({
      where: { formId, versionNumber: form.currentVersion },
      transaction: t,
    });

    for (const field of currentFields) {
      await FormField.create({
        formId,
        versionNumber: newVersion,
        fieldId: field.fieldId,
        fieldType: field.fieldType,
        position: field.position,
        config: field.config,
      }, { transaction: t });
    }

    await form.update({
      status: 'published',
      currentVersion: newVersion,
      publishedVersion: newVersion,
      publishedAt: new Date(),
    }, { transaction: t });

    await t.commit();
    await cacheService.cachePublishedForm(formId);

    return {
      ...form.toJSON(),
      status: 'published',
      currentVersion: newVersion,
      publishedVersion: newVersion,
      shareUrl: `/form/${formId}`,
    };
  } catch (error) {
    await t.rollback();
    throw error;
  }
};

const closeForm = async (formId, userId) => {
  const canEdit = await canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  await form.update({
    status: 'closed',
    closedAt: new Date(),
  });

  await cacheService.invalidateFormCache(formId);

  return form.toJSON();
};

const startEditingPublishedForm = async (formId, userId) => {
  const canEdit = await canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  if (form.status !== 'published') {
    return form.toJSON();
  }

  const newVersion = form.currentVersion + 1;

  const t = await sequelize.transaction();

  try {
    const currentFields = await FormField.findAll({
      where: { formId, versionNumber: form.currentVersion },
      transaction: t,
    });

    for (const field of currentFields) {
      await FormField.create({
        formId,
        versionNumber: newVersion,
        fieldId: field.fieldId,
        fieldType: field.fieldType,
        position: field.position,
        config: field.config,
      }, { transaction: t });
    }

    await form.update({
      currentVersion: newVersion,
    }, { transaction: t });

    await t.commit();

    return {
      ...form.toJSON(),
      currentVersion: newVersion,
      isDraftVersion: true,
    };
  } catch (error) {
    await t.rollback();
    throw error;
  }
};

const getFormVersions = async (formId, userId) => {
  const canView = await canViewForm(formId, userId);
  if (!canView) {
    throw new AppError('Form not found or access denied', 404);
  }

  const versions = await FormVersion.findAll({
    where: { formId },
    include: [
      {
        model: User,
        as: 'creator',
        attributes: ['id', 'name', 'email'],
      },
    ],
    order: [['version_number', 'DESC']],
  });

  return versions.map((v) => v.toJSON());
};

const updateThemeConfig = async (formId, userId, themeConfig) => {
  const canEdit = await canEditForm(formId, userId);
  if (!canEdit) {
    throw new AppError('Form not found or access denied', 404);
  }

  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  await form.update({ themeConfig });

  if (form.status === 'published') {
    await cacheService.invalidateFormCache(formId);
  }

  return form.toJSON();
};

module.exports = {
  getTeamForms,
  getFormById,
  createForm,
  updateForm,
  deleteForm,
  publishForm,
  closeForm,
  startEditingPublishedForm,
  getFormVersions,
  updateThemeConfig,
  canEditForm,
  canViewForm,
  canManageSubmissions,
};
