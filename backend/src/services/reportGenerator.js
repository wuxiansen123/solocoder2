const puppeteer = require('puppeteer-core');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const logger = require('../utils/logger');

class ReportGenerator {
  constructor() {
    this.browser = null;
    this.reportDir = config.report.storagePath;
    this.ensureReportDir();
  }

  ensureReportDir() {
    if (!fs.existsSync(this.reportDir)) {
      fs.mkdirSync(this.reportDir, { recursive: true });
    }
  }

  async getBrowser() {
    if (!this.browser) {
      if (config.puppeteer.wsEndpoint) {
        this.browser = await puppeteer.connect({
          browserWSEndpoint: config.puppeteer.wsEndpoint,
          defaultViewport: { width: 1920, height: 1080 },
        });
      } else {
        logger.warn('PUPPETEER_WS_ENDPOINT not configured, using puppeteer.launch');
        this.browser = await puppeteer.launch({
          headless: 'new',
          defaultViewport: { width: 1920, height: 1080 },
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        });
      }
    }
    return this.browser;
  }

  async captureScreenshot(url, options = {}) {
    const browser = await this.getBrowser();
    const page = await browser.newPage();

    try {
      await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });

      if (options.waitForSelector) {
        await page.waitForSelector(options.waitForSelector, { timeout: 30000 });
      }

      await page.waitForTimeout(options.waitMs || 3000);

      const screenshot = await page.screenshot({
        type: 'png',
        fullPage: options.fullPage !== false,
        encoding: options.base64 ? 'base64' : 'binary',
      });

      return screenshot;
    } finally {
      await page.close();
    }
  }

  async captureDashboard(dashboardId, options = {}) {
    const dashboardUrl = `${config.frontendUrl}/dashboards/${dashboardId}?export=true&readonly=true`;
    return this.captureScreenshot(dashboardUrl, {
      waitForSelector: '.dashboard-grid',
      ...options,
    });
  }

  async captureChart(dashboardId, chartId, options = {}) {
    const chartUrl = `${config.frontendUrl}/dashboards/${dashboardId}/charts/${chartId}?export=true&readonly=true`;
    return this.captureScreenshot(chartUrl, {
      waitForSelector: '.chart-container',
      fullPage: false,
      ...options,
    });
  }

  async generatePDF(dashboardId, reportConfig = {}) {
    const { coverTitle = '业务数据报告', watermarkText, includeChartTitles = true } = reportConfig;

    const screenshot = await this.captureDashboard(dashboardId);
    const filename = `report_${dashboardId}_${Date.now()}.pdf`;
    const filePath = path.join(this.reportDir, filename);

    const doc = new PDFDocument({
      size: 'A4',
      margin: 0,
    });

    return new Promise((resolve, reject) => {
      const stream = fs.createWriteStream(filePath);
      doc.pipe(stream);

      doc.addPage();
      doc.rect(0, 0, 595, 842).fill('#1e3a5f');

      doc.fillColor('white')
        .fontSize(36)
        .text(coverTitle, 50, 350, { align: 'center', width: 495 });

      doc.fontSize(16)
        .text(`生成时间: ${new Date().toLocaleString('zh-CN')}`, 50, 420, { align: 'center', width: 495 });

      doc.fontSize(12)
        .text('实时业务监控数据看板平台', 50, 780, { align: 'center', width: 495 });

      doc.addPage();

      const imgPath = path.join(this.reportDir, `temp_${Date.now()}.png`);
      fs.writeFileSync(imgPath, screenshot);

      const pageWidth = 595;
      const pageHeight = 842;
      const margin = 20;
      const imgWidth = pageWidth - margin * 2;

      doc.image(imgPath, margin, margin, {
        width: imgWidth,
        align: 'center',
      });

      if (watermarkText) {
        doc.fillColor('rgba(128,128,128,0.3)')
          .fontSize(48)
          .rotate(-45, { origin: [300, 400] })
          .text(watermarkText, 0, 400, { align: 'center', width: 600 });
      }

      doc.end();

      stream.on('finish', () => {
        fs.unlinkSync(imgPath);
        const stats = fs.statSync(filePath);
        resolve({
          filePath,
          filename,
          fileSize: stats.size,
          type: 'pdf',
        });
      });

      stream.on('error', reject);
    });
  }

  async generatePNG(dashboardId, options = {}) {
    const screenshot = await this.captureDashboard(dashboardId, options);
    const filename = `report_${dashboardId}_${Date.now()}.png`;
    const filePath = path.join(this.reportDir, filename);

    fs.writeFileSync(filePath, screenshot);
    const stats = fs.statSync(filePath);

    return {
      filePath,
      filename,
      fileSize: stats.size,
      type: 'png',
    };
  }

  async cleanupExpiredReports() {
    const retentionMs = config.report.retentionDays * 24 * 60 * 60 * 1000;
    const now = Date.now();

    if (!fs.existsSync(this.reportDir)) return;

    const files = fs.readdirSync(this.reportDir);
    let deletedCount = 0;

    for (const file of files) {
      const filePath = path.join(this.reportDir, file);
      const stats = fs.statSync(filePath);

      if (now - stats.mtimeMs > retentionMs) {
        fs.unlinkSync(filePath);
        deletedCount++;
      }
    }

    if (deletedCount > 0) {
      logger.info(`Cleaned up ${deletedCount} expired report files`);
    }

    return deletedCount;
  }

  async close() {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}

module.exports = new ReportGenerator();
