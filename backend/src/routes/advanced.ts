import express from 'express';
import { AdvancedController } from '../controllers/AdvancedController';

export const createAdvancedRouter = () => {
  const router = express.Router();
  const controller = new AdvancedController();

  router.get('/analysis/congested-roads', controller.getCongestedRoads);
  router.get('/analysis/district-ranking', controller.getDistrictRanking);
  router.get('/analysis/road-detail/:id', controller.getRoadDetail);
  router.get('/analysis/snapshot-range', controller.getSnapshotRange);
  router.post('/analysis/report', controller.generateReport);
  router.get('/analysis/report/:date', controller.getReport);

  router.post('/collaboration/session', controller.createSession);
  router.post('/collaboration/join', controller.joinSession);
  router.delete('/collaboration/session/:id', controller.closeSession);

  router.post('/collaboration/annotation', controller.createAnnotation);
  router.put('/collaboration/annotation/:id', controller.updateAnnotation);
  router.delete('/collaboration/annotation/:id', controller.deleteAnnotation);

  router.post('/bookmark', controller.createBookmark);
  router.get('/bookmark', controller.getBookmarks);
  router.put('/bookmark/:id', controller.updateBookmark);
  router.delete('/bookmark/:id', controller.deleteBookmark);

  router.post('/prediction/traffic', controller.predictTraffic);
  router.get('/prediction/road/:id', controller.getRoadPrediction);

  router.get('/export/geojson', controller.exportGeoJSON);

  return router;
};
