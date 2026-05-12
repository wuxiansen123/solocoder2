const { AuditLogBatcher } = require('../../src/utils/AuditLogBatcher');

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function generateLogEntry(index) {
  return {
    organization_id: 1,
    user_id: (index % 100) + 1,
    action: ['task_created', 'task_updated', 'task_deleted', 'status_changed', 'comment_added'][index % 5],
    resource_type: 'task',
    resource_id: (index % 10000) + 1,
    old_values: { title: `Old Title ${index}` },
    new_values: { title: `New Title ${index}` },
    ip_address: '192.168.1.100',
    user_agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
  };
}

async function runBenchmark() {
  console.log('\n========================================');
  console.log('AuditLogBatcher Performance Benchmark');
  console.log('========================================\n');

  const mockDb = {
    bulkCreate: async (records) => {
      await sleep(5);
      return records;
    }
  };

  const scenarios = [
    { records: 1000, batchSize: 100, flushInterval: 500, name: '1K records, batch=100' },
    { records: 5000, batchSize: 100, flushInterval: 500, name: '5K records, batch=100' },
    { records: 10000, batchSize: 100, flushInterval: 500, name: '10K records, batch=100' },
    { records: 10000, batchSize: 200, flushInterval: 500, name: '10K records, batch=200' },
    { records: 10000, batchSize: 500, flushInterval: 500, name: '10K records, batch=500' }
  ];

  const results = [];

  for (const scenario of scenarios) {
    console.log(`\n--- Scenario: ${scenario.name} ---`);

    const result = await benchmarkBatcher(scenario, mockDb);
    result.name = scenario.name;
    results.push(result);

    console.log(`  Total time: ${result.totalTime.toFixed(2)}ms`);
    console.log(`  Throughput: ${result.throughput.toFixed(2)} TPS`);
    console.log(`  Batches written: ${result.batchesWritten}`);
    console.log(`  Avg batch size: ${result.avgBatchSize.toFixed(1)}`);
    console.log(`  Success rate: ${(result.successRate * 100).toFixed(1)}%`);
  }

  console.log('\n========================================');
  console.log('Summary');
  console.log('========================================\n');

  console.log('| Scenario                    | Total(ms) | TPS     | Batches | Avg Size | Success % |');
  console.log('|-----------------------------|-----------|---------|---------|----------|-----------|');

  for (const r of results) {
    const name = r.name.padEnd(28);
    const time = r.totalTime.toFixed(0).padStart(9);
    const tps = r.throughput.toFixed(0).padStart(7);
    const batches = r.batchesWritten.toString().padStart(7);
    const avgSize = r.avgBatchSize.toFixed(0).padStart(9);
    const success = (r.successRate * 100).toFixed(1).padStart(9);

    console.log(`| ${name} | ${time} | ${tps} | ${batches} | ${avgSize} | ${success} |`);
  }

  console.log('\n========================================');
  console.log('Performance Targets');
  console.log('========================================\n');

  const target5K = results.find(r => r.records === 5000);
  if (target5K) {
    console.log(`Target: > 5000 TPS for audit log writing`);
    console.log(`Actual: ${target5K.throughput.toFixed(2)} TPS`);
    if (target5K.throughput >= 5000) {
      console.log('✅ PASSED: Meets throughput requirements');
    } else {
      console.log('⚠️  FAILED: Below throughput target');
    }
  }

  const target10K = results.find(r => r.records === 10000 && r.batchSize === 100);
  if (target10K) {
    console.log(`\n10K records with batch=100:`);
    console.log(`  - Throughput: ${target10K.throughput.toFixed(2)} TPS`);
    console.log(`  - Batches: ${target10K.batchesWritten}`);
    console.log(`  - DB calls reduced: ${(1 - target10K.batchesWritten / target10K.records) * 100}%`);
  }

  return results;
}

async function benchmarkBatcher(scenario, mockDb) {
  const { records, batchSize, flushInterval } = scenario;

  const batcher = new AuditLogBatcher({
    maxBatchSize: batchSize,
    flushInterval: flushInterval,
    retryAttempts: 3,
    dbModel: mockDb
  });

  let batchesWritten = 0;
  let totalBatchSize = 0;
  const originalBulkCreate = mockDb.bulkCreate;
  mockDb.bulkCreate = async (batchRecords) => {
    batchesWritten++;
    totalBatchSize += batchRecords.length;
    return originalBulkCreate(batchRecords);
  };

  const start = performance.now();

  for (let i = 0; i < records; i++) {
    const logEntry = generateLogEntry(i);
    batcher.log(logEntry);
  }

  await batcher.flush();
  await sleep(flushInterval + 100);

  const end = performance.now();
  const totalTime = end - start;

  const stats = batcher.getStats();

  return {
    records,
    batchSize,
    totalTime,
    throughput: (records / totalTime) * 1000,
    batchesWritten,
    avgBatchSize: batchesWritten > 0 ? totalBatchSize / batchesWritten : 0,
    successRate: stats.totalRecords > 0 ? (stats.successCount / stats.totalRecords) : 1
  };
}

if (require.main === module) {
  runBenchmark().catch(console.error);
}

module.exports = { runBenchmark, benchmarkBatcher };
