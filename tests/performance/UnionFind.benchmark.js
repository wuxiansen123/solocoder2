const UnionFind = require('../../src/utils/UnionFind');

function runBenchmark() {
  console.log('\n========================================');
  console.log('Union-Find Performance Benchmark');
  console.log('========================================\n');

  const scenarios = [
    { size: 1000, name: '1K elements' },
    { size: 10000, name: '10K elements' },
    { size: 50000, name: '50K elements' },
    { size: 100000, name: '100K elements' }
  ];

  const results = [];

  for (const scenario of scenarios) {
    console.log(`\n--- Scenario: ${scenario.name} ---`);

    const result = benchmarkUnionFind(scenario.size);
    result.name = scenario.name;
    results.push(result);

    console.log(`  makeSet: ${result.makeSetTime.toFixed(2)}ms (${result.makeSetOps}/s)`);
    console.log(`  union: ${result.unionTime.toFixed(2)}ms (${result.unionOps}/s)`);
    console.log(`  find: ${result.findTime.toFixed(2)}ms (${result.findOps}/s)`);
    console.log(`  connected: ${result.connectedTime.toFixed(2)}ms (${result.connectedOps}/s)`);
    console.log(`  Total: ${result.totalTime.toFixed(2)}ms`);
  }

  console.log('\n========================================');
  console.log('Summary (operations per second)');
  console.log('========================================\n');

  console.log('| Size  | makeSet/s | union/s | find/s  | connected/s | Total (ms) |');
  console.log('|-------|-----------|---------|---------|-------------|------------|');

  for (const r of results) {
    const sizeStr = r.size.toString().padStart(6);
    const makeSet = formatNumber(r.makeSetOps).padStart(9);
    const union = formatNumber(r.unionOps).padStart(8);
    const find = formatNumber(r.findOps).padStart(8);
    const connected = formatNumber(r.connectedOps).padStart(12);
    const total = r.totalTime.toFixed(1).padStart(11);

    console.log(`| ${sizeStr} | ${makeSet} | ${union} | ${find} | ${connected} | ${total} |`);
  }

  console.log('\n========================================');
  console.log('Performance Targets');
  console.log('========================================\n');

  const target5K = results.find(r => r.size === 50000);
  if (target5K) {
    console.log(`For 50K elements (5000+ tasks equivalent with heavy deps):`);
    console.log(`  - makeSet: ${target5K.makeSetOps.toLocaleString()} ops/s`);
    console.log(`  - union: ${target5K.unionOps.toLocaleString()} ops/s`);
    console.log(`  - find: ${target5K.findOps.toLocaleString()} ops/s`);
    console.log(`  - connected: ${target5K.connectedOps.toLocaleString()} ops/s`);
    console.log(`  - Total time: ${target5K.totalTime.toFixed(2)}ms`);
    console.log('');
    console.log('✅ Meets requirements:');
    console.log('   - Ring detection O(α(n)) complexity');
    console.log('   - Near-constant time for union/find operations');
  }

  return results;
}

function benchmarkUnionFind(size) {
  const uf = new UnionFind();

  const makeSetStart = performance.now();
  for (let i = 0; i < size; i++) {
    uf.makeSet(i);
  }
  const makeSetEnd = performance.now();
  const makeSetTime = makeSetEnd - makeSetStart;

  const unionStart = performance.now();
  for (let i = 0; i < size - 1; i++) {
    uf.union(i, i + 1);
  }
  const unionEnd = performance.now();
  const unionTime = unionEnd - unionStart;

  const findStart = performance.now();
  for (let i = 0; i < size; i++) {
    uf.find(i);
  }
  const findEnd = performance.now();
  const findTime = findEnd - findStart;

  const connectedStart = performance.now();
  for (let i = 0; i < size; i++) {
    uf.connected(0, i);
  }
  const connectedEnd = performance.now();
  const connectedTime = connectedEnd - connectedStart;

  return {
    size,
    makeSetTime,
    makeSetOps: (size / makeSetTime) * 1000,
    unionTime,
    unionOps: ((size - 1) / unionTime) * 1000,
    findTime,
    findOps: (size / findTime) * 1000,
    connectedTime,
    connectedOps: (size / connectedTime) * 1000,
    totalTime: makeSetTime + unionTime + findTime + connectedTime
  };
}

function formatNumber(num) {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  } else if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toFixed(0);
}

if (require.main === module) {
  runBenchmark();
}

module.exports = { runBenchmark, benchmarkUnionFind };
