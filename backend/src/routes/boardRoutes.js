const express = require('express');
const router = express.Router();
const boardController = require('../controllers/boardController');
const { protect } = require('../middleware');

router.use(protect);

router.post('/teams/:teamId/boards', boardController.createBoard);
router.get('/teams/:teamId/boards', boardController.getTeamBoards);

router.get('/boards/:boardId', boardController.getBoardById);
router.put('/boards/:boardId', boardController.updateBoard);
router.delete('/boards/:boardId', boardController.deleteBoard);

router.put('/boards/:boardId/columns', boardController.updateBoardColumns);

module.exports = router;
