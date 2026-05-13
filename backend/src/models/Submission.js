const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class Submission extends Model {}

Submission.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    formId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'form_id',
      references: {
        model: 'forms',
        key: 'id',
      },
    },
    versionNumber: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'version_number',
    },
    submitterId: {
      type: DataTypes.UUID,
      field: 'submitter_id',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    submitterIp: {
      type: DataTypes.STRING(45),
      field: 'submitter_ip',
    },
    submitterUserAgent: {
      type: DataTypes.TEXT,
      field: 'submitter_user_agent',
    },
    data: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
  },
  {
    sequelize,
    modelName: 'Submission',
    tableName: 'submissions',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  }
);

module.exports = Submission;
