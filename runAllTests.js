const Mocha = require('mocha');
const path = require('path');

console.log('\n========================================');
console.log('企业级项目管理平台 - 系统优化测试');
console.log('========================================\n');

const mocha = new Mocha({
  timeout: 10000,
  reporter: 'spec',
  color: true
});

const testFiles = [
  'tests/unit/UnionFind.test.js',
  'tests/unit/PerformanceMonitor.test.js'
];

testFiles.forEach(file => {
  mocha.addFile(path.join(__dirname, file));
});

console.log('正在执行单元测试...\n');

mocha.run(failures => {
  process.exitCode = failures ? 1 : 0;

  console.log('\n----------------------------------------');
  console.log('单元测试完成');
  console.log(`失败: ${failures}`);
  console.log('----------------------------------------\n');

  console.log('\n正在执行性能基准测试...\n');

  try {
    const UnionFindBenchmark = require('./tests/performance/UnionFind.benchmark');
    UnionFindBenchmark.runBenchmark();
  } catch (e) {
    console.error('UnionFind 基准测试失败:', e.message);
  }

  console.log('\n');

  try {
    const AuditBenchmark = require('./tests/performance/AuditLogBatcher.benchmark');
    AuditBenchmark.runBenchmark().catch(e => {
      console.error('AuditLogBatcher 基准测试失败:', e.message);
    });
  } catch (e) {
    console.error('AuditLogBatcher 基准测试加载失败:', e.message);
  }

  setTimeout(() => {
    console.log('\n========================================');
    console.log('所有测试执行完毕');
    console.log('========================================\n');

    console.log('测试报告位置:');
    console.log('  - docs/PERFORMANCE_REPORT.md');
    console.log('\n优化代码位置:');
    console.log('  - src/utils/UnionFind.js');
    console.log('  - src/utils/MultiLevelCache.js');
    console.log('  - src/utils/AuditLogBatcher.js');
    console.log('  - src/utils/PerformanceMonitor.js');
    console.log('  - src/services/CriticalPathServiceV2.js');
    console.log('  - src/services/WorkflowStateMachineCache.js');
    console.log('  - src/services/TaskQueryServiceV2.js');
    console.log('  - src/services/ArchiveService.js');
    console.log('  - src/services/PreloadService.js');
    console.log('  - src/services/PermissionServiceV2.js');
    console.log('  - sql/optimization.sql');
  }, 500);
});
