const express = require('express');
const router = express.Router();

const authRoutes = require('./authRoutes');
const projectRoutes = require('./projectRoutes');
const taskRoutes = require('./taskRoutes');
const teamRoutes = require('./teamRoutes');
const notificationRoutes = require('./notificationRoutes');
const fileRoutes = require('./fileRoutes');
const workflowRoutes = require('./workflowRoutes');
const criticalPathRoutes = require('./criticalPathRoutes');
const permissionRoutes = require('./permissionRoutes');
const reportRoutes = require('./reportRoutes');

router.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: '服务运行正常',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

router.use('/auth', authRoutes);
router.use('/projects', projectRoutes);
router.use('/tasks', taskRoutes);
router.use('/teams', teamRoutes);
router.use('/notifications', notificationRoutes);
router.use('/files', fileRoutes);
router.use('/workflows', workflowRoutes);
router.use('/critical-path', criticalPathRoutes);
router.use('/permissions', permissionRoutes);
router.use('/reports', reportRoutes);

module.exports = router;
