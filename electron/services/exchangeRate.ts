import { app } from 'electron';
import path from 'path';
import fs from 'fs';
import https from 'https';

export const CURRENCIES = [
  { code: 'CNY', name: '人民币', symbol: '¥' },
  { code: 'USD', name: '美元', symbol: '$' },
  { code: 'EUR', name: '欧元', symbol: '€' },
  { code: 'JPY', name: '日元', symbol: '¥' },
  { code: 'GBP', name: '英镑', symbol: '£' },
  { code: 'HKD', name: '港币', symbol: '$' },
  { code: 'SGD', name: '新加坡元', symbol: '$' },
  { code: 'AUD', name: '澳元', symbol: '$' },
  { code: 'CAD', name: '加元', symbol: '$' }
];

interface ExchangeRateData {
  base: string;
  rates: Record<string, number>;
  timestamp: number;
}

const CACHE_DURATION = 4 * 60 * 60 * 1000;
let cachedRates: ExchangeRateData | null = null;

function getCachePath(): string {
  const userData = app.getPath('userData');
  return path.join(userData, 'exchange_rates.json');
}

function loadCachedRates(): ExchangeRateData | null {
  try {
    const cachePath = getCachePath();
    if (fs.existsSync(cachePath)) {
      const data = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
      if (Date.now() - data.timestamp < CACHE_DURATION) {
        return data;
      }
    }
  } catch (error) {
    console.error('Failed to load cached exchange rates:', error);
  }
  return null;
}

function saveCachedRates(data: ExchangeRateData): void {
  try {
    const cachePath = getCachePath();
    fs.writeFileSync(cachePath, JSON.stringify(data), 'utf8');
  } catch (error) {
    console.error('Failed to save exchange rates cache:', error);
  }
}

function fetchExchangeRates(): Promise<ExchangeRateData> {
  return new Promise((resolve, reject) => {
    const url = 'https://api.exchangerate-api.com/v4/latest/CNY';
    
    https.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const result = JSON.parse(data);
          const rateData: ExchangeRateData = {
            base: result.base || 'CNY',
            rates: result.rates || {},
            timestamp: Date.now()
          };
          cachedRates = rateData;
          saveCachedRates(rateData);
          resolve(rateData);
        } catch (error) {
          reject(error);
        }
      });
    }).on('error', reject);
  });
}

export async function getExchangeRates(): Promise<ExchangeRateData> {
  if (cachedRates && Date.now() - cachedRates.timestamp < CACHE_DURATION) {
    return cachedRates;
  }

  const cached = loadCachedRates();
  if (cached) {
    cachedRates = cached;
    return cached;
  }

  try {
    return await fetchExchangeRates();
  } catch (error) {
    console.error('Failed to fetch exchange rates, using default rates:', error);
    const defaultRates: ExchangeRateData = {
      base: 'CNY',
      rates: CURRENCIES.reduce((acc, c) => ({ ...acc, [c.code]: 1 }), {}),
      timestamp: Date.now()
    };
    return defaultRates;
  }
}

export async function convertCurrency(
  amount: number,
  fromCurrency: string,
  toCurrency: string
): Promise<number> {
  if (fromCurrency === toCurrency) return amount;

  const rates = await getExchangeRates();
  
  const fromRate = fromCurrency === rates.base ? 1 : rates.rates[fromCurrency];
  const toRate = toCurrency === rates.base ? 1 : rates.rates[toCurrency];

  if (!fromRate || !toRate) {
    return amount;
  }

  const amountInBase = amount / fromRate;
  return amountInBase * toRate;
}

export async function convertToBaseCurrency(
  amount: number,
  fromCurrency: string,
  baseCurrency: string = 'CNY'
): Promise<number> {
  return convertCurrency(amount, fromCurrency, baseCurrency);
}
