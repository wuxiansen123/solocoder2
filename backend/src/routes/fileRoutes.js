const express = require('express');
const router = express.Router();
const fileController = require('../controllers/fileController');
const { protect } = require('../middleware');
const fileService = require('../services/fileService');
const { fileUploadValidator } = require('../middleware/fileSecurity');

router.use(protect);

router.post(
  '/cards/:cardId/attachments',
  fileService.upload.single('file'),
  fileUploadValidator,
  fileController.uploadAttachment
);

router.get('/cards/:cardId/attachments', fileController.getAttachments);
router.delete('/attachments/:attachmentId', fileController.deleteAttachment);

module.exports = router;
