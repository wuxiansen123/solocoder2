import { Sequelize } from 'sequelize';
import config from '.';

const sequelize = new Sequelize(
  process.env.DB_NAME || 'ticketing_system',
  process.env.DB_USER || 'ticketing_user',
  process.env.DB_PASSWORD || 'ticketing_pass123',
  {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    dialect: 'postgres',
    logging: config.nodeEnv === 'development' ? console.log : false,
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
  }
);

export const testConnection = async () => {
  try {
    await sequelize.authenticate();
    console.log('Database connection has been established successfully.');
  } catch (error) {
    console.error('Unable to connect to the database:', error);
  }
};

export default sequelize;
