const express = require('express');
const router = express.Router();
const fileController = require('../controllers/fileController');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.post('/upload', fileController.upload.single('file'), fileController.uploadFile);
router.post('/upload-batch', fileController.upload.array('files', 10), fileController.uploadFiles);

router.get('/projects/:projectId', fileController.getFilesByProject);
router.get('/tasks/:taskId', fileController.getFilesByTask);

router.get('/:id', fileController.getFileById);
router.get('/:id/download', fileController.downloadFile);
router.put('/:id', fileController.updateFile);
router.delete('/:id', fileController.deleteFile);

module.exports = router;
