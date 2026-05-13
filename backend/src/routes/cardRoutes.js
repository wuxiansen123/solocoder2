const express = require('express');
const router = express.Router();
const cardController = require('../controllers/cardController');
const { protect } = require('../middleware');

router.use(protect);

router.post('/boards/:boardId/cards', cardController.createCard);
router.get('/boards/:boardId/cards', cardController.getBoardCards);

router.get('/cards/:cardId', cardController.getCardById);
router.put('/cards/:cardId', cardController.updateCard);
router.delete('/cards/:cardId', cardController.deleteCard);

router.put('/cards/:cardId/move', cardController.moveCard);

module.exports = router;
