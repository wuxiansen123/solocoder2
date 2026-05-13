const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Card = require('./Card');

class Attachment extends Model {}

Attachment.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    cardId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'card_id',
    },
    uploadedBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'uploaded_by',
    },
    originalName: {
      type: DataTypes.STRING(500),
      allowNull: false,
      field: 'original_name',
    },
    storedName: {
      type: DataTypes.STRING(500),
      allowNull: false,
      field: 'stored_name',
    },
    filePath: {
      type: DataTypes.STRING(500),
      allowNull: false,
      field: 'file_path',
    },
    fileSize: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: 'file_size',
    },
    mimeType: {
      type: DataTypes.STRING(100),
      field: 'mime_type',
    },
    fileUrl: {
      type: DataTypes.STRING(500),
      field: 'file_url',
    },
  },
  {
    sequelize,
    modelName: 'Attachment',
    tableName: 'attachments',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  }
);

Attachment.belongsTo(User, {
  as: 'uploader',
  foreignKey: 'uploadedBy',
});

Attachment.belongsTo(Card, {
  as: 'card',
  foreignKey: 'cardId',
});

Card.hasMany(Attachment, {
  as: 'attachments',
  foreignKey: 'cardId',
});

User.hasMany(Attachment, {
  as: 'uploadedAttachments',
  foreignKey: 'uploadedBy',
});

module.exports = Attachment;
