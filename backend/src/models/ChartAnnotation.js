const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ChartAnnotation = sequelize.define(
  'ChartAnnotation',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    chartId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'chart_id',
    },
    type: {
      type: DataTypes.STRING(20),
      defaultValue: 'annotation',
      validate: {
        isIn: [['event', 'annotation', 'milestone']],
      },
    },
    label: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    annotationTime: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'annotation_time',
    },
    xValue: {
      type: DataTypes.STRING(255),
      field: 'x_value',
    },
    yValue: {
      type: DataTypes.DECIMAL,
      field: 'y_value',
    },
    color: {
      type: DataTypes.STRING(20),
      defaultValue: '#3b82f6',
    },
    icon: {
      type: DataTypes.STRING(50),
    },
    isPublic: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_public',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
  },
  {
    tableName: 'chart_annotations',
    paranoid: true,
    timestamps: true,
    underscored: false,
  }
);

module.exports = ChartAnnotation;
