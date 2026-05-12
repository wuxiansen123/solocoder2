const assert = require('assert');
const UnionFind = require('../../src/utils/UnionFind');

describe('UnionFind', function() {
  describe('Basic Operations', function() {
    let uf;

    beforeEach(function() {
      uf = new UnionFind();
    });

    it('should create disjoint sets correctly', function() {
      uf.makeSet(1);
      uf.makeSet(2);
      uf.makeSet(3);

      assert.strictEqual(uf.getCount(), 3);
    });

    it('should find root correctly', function() {
      uf.makeSet(1);
      assert.strictEqual(uf.find(1), 1);
    });

    it('should union two sets correctly', function() {
      uf.makeSet(1);
      uf.makeSet(2);

      uf.union(1, 2);

      assert.strictEqual(uf.connected(1, 2), true);
      assert.strictEqual(uf.getCount(), 1);
    });

    it('should return false for disconnected sets', function() {
      uf.makeSet(1);
      uf.makeSet(2);
      uf.makeSet(3);

      uf.union(1, 2);

      assert.strictEqual(uf.connected(1, 2), true);
      assert.strictEqual(uf.connected(1, 3), false);
      assert.strictEqual(uf.connected(2, 3), false);
    });
  });

  describe('Union Operations', function() {
    let uf;

    beforeEach(function() {
      uf = new UnionFind();
      for (let i = 1; i <= 6; i++) {
        uf.makeSet(i);
      }
    });

    it('should handle chain union correctly', function() {
      uf.union(1, 2);
      uf.union(2, 3);
      uf.union(3, 4);
      uf.union(4, 5);
      uf.union(5, 6);

      assert.strictEqual(uf.connected(1, 6), true);
      assert.strictEqual(uf.connected(1, 3), true);
      assert.strictEqual(uf.connected(3, 5), true);
      assert.strictEqual(uf.getCount(), 1);
    });

    it('should handle multiple unions correctly', function() {
      uf.union(1, 2);
      uf.union(3, 4);
      uf.union(1, 4);

      assert.strictEqual(uf.connected(1, 2), true);
      assert.strictEqual(uf.connected(1, 3), true);
      assert.strictEqual(uf.connected(2, 4), true);
      assert.strictEqual(uf.connected(1, 5), false);
      assert.strictEqual(uf.getCount(), 3);
    });

    it('should handle union of same set gracefully', function() {
      uf.union(1, 2);
      const countBefore = uf.getCount();

      uf.union(1, 2);

      assert.strictEqual(uf.getCount(), countBefore);
    });
  });

  describe('Path Compression', function() {
    it('should compress paths after find', function() {
      const uf = new UnionFind();
      uf.makeSet(1);
      uf.makeSet(2);
      uf.makeSet(3);
      uf.makeSet(4);

      uf.union(1, 2);
      uf.union(2, 3);
      uf.union(3, 4);

      const rootBefore = uf.find(1);

      const rootAfter = uf.find(4);

      assert.strictEqual(rootBefore, rootAfter);
    });
  });

  describe('Serialization', function() {
    it('should serialize to JSON correctly', function() {
      const uf = new UnionFind();
      uf.makeSet(1);
      uf.makeSet(2);
      uf.makeSet(3);
      uf.union(1, 2);

      const json = uf.toJSON();

      assert.ok(json.parent);
      assert.ok(json.rank);
      assert.ok(json.count);
      assert.strictEqual(Object.keys(json.parent).length, 3);
      assert.strictEqual(json.count, 2);
    });

    it('should deserialize from JSON correctly', function() {
      const uf1 = new UnionFind();
      uf1.makeSet(1);
      uf1.makeSet(2);
      uf1.makeSet(3);
      uf1.union(1, 2);

      const json = uf1.toJSON();

      const uf2 = new UnionFind();
      uf2.fromJSON(json);

      assert.strictEqual(uf2.connected(1, 2), true);
      assert.strictEqual(uf2.connected(1, 3), false);
      assert.strictEqual(uf2.getCount(), 2);
    });
  });

  describe('Large Scale Operations', function() {
    this.timeout(5000);

    it('should handle 10000 elements efficiently', function() {
      const uf = new UnionFind();

      for (let i = 0; i < 10000; i++) {
        uf.makeSet(i);
      }

      for (let i = 0; i < 9999; i++) {
        uf.union(i, i + 1);
      }

      assert.strictEqual(uf.getCount(), 1);
      assert.strictEqual(uf.connected(0, 9999), true);
    });
  });

  describe('getSetSizes', function() {
    it('should return correct set sizes', function() {
      const uf = new UnionFind();

      for (let i = 1; i <= 6; i++) {
        uf.makeSet(i);
      }

      uf.union(1, 2);
      uf.union(2, 3);
      uf.union(4, 5);

      const sizes = uf.getSetSizes();

      assert.ok(sizes.length >= 2);

      const count3 = sizes.filter(s => s === 3).length;
      const count2 = sizes.filter(s => s === 2).length;
      const count1 = sizes.filter(s => s === 1).length;

      assert.ok(count3 >= 1);
      assert.ok(count2 >= 1);
      assert.ok(count1 >= 1);
    });
  });
});
