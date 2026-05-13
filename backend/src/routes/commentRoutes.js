const express = require('express');
const router = express.Router();
const commentController = require('../controllers/commentController');
const { protect } = require('../middleware');

router.use(protect);

router.post('/cards/:cardId/comments', commentController.createComment);
router.get('/cards/:cardId/comments', commentController.getCardComments);

router.put('/comments/:commentId', commentController.updateComment);
router.delete('/comments/:commentId', commentController.deleteComment);

module.exports = router;
