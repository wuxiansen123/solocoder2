import express from 'express';
import { TrafficController } from '../controllers/TrafficController';

export const createTrafficRouter = (controller: TrafficController) => {
  const router = express.Router();

  router.get('/roads', controller.getRoads);
  router.get('/roads/:id', controller.getRoadById);
  router.get('/events', controller.getEvents);
  router.post('/events', controller.createEvent);
  router.get('/snapshots', controller.getSnapshots);
  router.get('/districts', controller.getDistricts);

  return router;
};
