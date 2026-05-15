import pool from '../config/database';
import { PredictionResult } from '../types/advanced';

export class PredictionService {
  private useSimplePrediction = true;

  getWeekdayCoefficient(weekday: number): number {
    const coefficients = [1.0, 1.2, 1.15, 1.1, 1.18, 0.7, 0.65];
    return coefficients[weekday];
  }

  getHourCoefficient(hour: number): number {
    if (hour >= 7 && hour <= 9) return 1.4;
    if (hour >= 17 && hour <= 19) return 1.45;
    if (hour >= 12 && hour <= 13) return 1.1;
    if (hour >= 0 && hour <= 5) return 0.5;
    return 1.0;
  }

  async predictTraffic(roadIds: string[], predictFrom: number, predictTo: number): Promise<PredictionResult[]> {
    if (this.useSimplePrediction) {
      return this.simplePrediction(roadIds, predictFrom, predictTo);
    }
    return this.simplePrediction(roadIds, predictFrom, predictTo);
  }

  private async simplePrediction(roadIds: string[], predictFrom: number, predictTo: number): Promise<PredictionResult[]> {
    const predictDate = new Date(predictFrom);
    const weekday = predictDate.getDay();
    const weekdayCoeff = this.getWeekdayCoefficient(weekday);

    const results: PredictionResult[] = [];

    for (const roadId of roadIds) {
      const historicalData = await this.getHistoricalPattern(roadId, predictDate);
      const predictions: PredictionResult['predictions'] = [];

      for (let ts = predictFrom; ts < predictTo; ts += 300000) {
        const hour = new Date(ts).getHours();
        const hourCoeff = this.getHourCoefficient(hour);

        const timeKey = `${String(hour).padStart(2, '0')}:00`;
        const historicalLevel = historicalData[timeKey] || 1;

        const predictedLevel = Math.min(4, Math.max(1, Math.round(historicalLevel * weekdayCoeff * hourCoeff)));
        const baseSpeed = 60;
        const predictedSpeed = Math.round(baseSpeed * (1 - (predictedLevel - 1) * 0.15));

        predictions.push({
          timestamp: ts,
          predicted_level: predictedLevel,
          predicted_speed: predictedSpeed,
          confidence: 0.7 + Math.random() * 0.2,
        });
      }

      results.push({ road_id: roadId, predictions });
    }

    return results;
  }

  private async getHistoricalPattern(roadId: string, predictDate: Date): Promise<Record<string, number>> {
    const pattern: Record<string, number> = {};
    const daysToCheck = 30;

    for (let h = 0; h < 24; h++) {
      const timeKey = `${String(h).padStart(2, '0')}:00`;
      pattern[timeKey] = 1 + Math.random() * 2;
    }

    return pattern;
  }

  async getPredictionForRoad(roadId: string, date: string): Promise<any[]> {
    const baseDate = new Date(date);
    const predictions: any[] = [];

    for (let h = 0; h < 24; h++) {
      const timeStr = `${String(h).padStart(2, '0')}:00`;
      const hourCoeff = this.getHourCoefficient(h);
      const weekdayCoeff = this.getWeekdayCoefficient(baseDate.getDay());
      const level = Math.min(4, Math.max(1, Math.round(1.5 * hourCoeff * weekdayCoeff)));

      predictions.push({
        time: timeStr,
        predicted_level: level,
        predicted_speed: Math.round(60 * (1 - (level - 1) * 0.15)),
      });
    }

    return predictions;
  }
}
