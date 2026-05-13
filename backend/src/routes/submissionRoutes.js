const express = require('express');
const multer = require('multer');
const submissionController = require('../controllers/submissionController');
const { protect } = require('../middleware');
const { formSubmitLimiter } = require('../middleware/rateLimit');
const config = require('../config');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = config.allowedFileTypes;
  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new AppError('File type not allowed. Allowed types: JPG, PNG, PDF', 400), false);
  }
};

const upload = multer({
  storage,
  limits: {
    fileSize: config.maxFileSize,
  },
  fileFilter,
});

router.get('/public/forms/:formId', submissionController.getPublishedForm);
router.post(
  '/public/forms/:formId/submit',
  formSubmitLimiter,
  upload.any(),
  submissionController.createSubmission
);

router.use(protect);

router.get('/forms/:formId/submissions', submissionController.getFormSubmissions);
router.post('/forms/:formId/submissions/batch-delete', submissionController.deleteSubmissions);
router.get('/submissions/:submissionId', submissionController.getSubmission);
router.delete('/submissions/:submissionId', submissionController.deleteSubmission);

module.exports = router;
