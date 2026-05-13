const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class Form extends Model {}

Form.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    teamId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'team_id',
      references: {
        model: 'teams',
        key: 'id',
      },
    },
    creatorId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'creator_id',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    title: {
      type: DataTypes.STRING(300),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'draft',
      validate: {
        isIn: [['draft', 'published', 'closed']],
      },
    },
    currentVersion: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
      field: 'current_version',
    },
    publishedVersion: {
      type: DataTypes.INTEGER,
      field: 'published_version',
    },
    publishedAt: {
      type: DataTypes.DATE,
      field: 'published_at',
    },
    closedAt: {
      type: DataTypes.DATE,
      field: 'closed_at',
    },
    themeConfig: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'theme_config',
    },
    thankYouMessage: {
      type: DataTypes.TEXT,
      field: 'thank_you_message',
    },
    redirectUrl: {
      type: DataTypes.STRING(500),
      field: 'redirect_url',
    },
    isAnonymousAllowed: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_anonymous_allowed',
    },
    submissionsLimit: {
      type: DataTypes.INTEGER,
      field: 'submissions_limit',
    },
    submissionsCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'submissions_count',
    },
    deletedAt: {
      type: DataTypes.DATE,
      field: 'deleted_at',
    },
  },
  {
    sequelize,
    modelName: 'Form',
    tableName: 'forms',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    paranoid: true,
    deletedAt: 'deleted_at',
  }
);

module.exports = Form;
