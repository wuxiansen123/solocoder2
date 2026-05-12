class UnionFind {
  constructor() {
    this.parent = new Map();
    this.rank = new Map();
    this.size = new Map();
    this.componentCount = 0;
  }

  makeSet(id) {
    if (!this.parent.has(id)) {
      this.parent.set(id, id);
      this.rank.set(id, 0);
      this.size.set(id, 1);
      this.componentCount++;
    }
    return this;
  }

  find(id) {
    if (!this.parent.has(id)) {
      this.makeSet(id);
    }

    const parentId = this.parent.get(id);
    if (parentId !== id) {
      this.parent.set(id, this.find(parentId));
    }

    return this.parent.get(id);
  }

  union(id1, id2) {
    const root1 = this.find(id1);
    const root2 = this.find(id2);

    if (root1 === root2) {
      return {
        success: false,
        alreadyConnected: true,
        hasCycle: true
      };
    }

    const rank1 = this.rank.get(root1);
    const rank2 = this.rank.get(root2);
    const size1 = this.size.get(root1);
    const size2 = this.size.get(root2);

    if (rank1 > rank2) {
      this.parent.set(root2, root1);
      this.size.set(root1, size1 + size2);
    } else if (rank1 < rank2) {
      this.parent.set(root1, root2);
      this.size.set(root2, size1 + size2);
    } else {
      this.parent.set(root2, root1);
      this.rank.set(root1, rank1 + 1);
      this.size.set(root1, size1 + size2);
    }

    this.componentCount--;

    return {
      success: true,
      alreadyConnected: false,
      hasCycle: false
    };
  }

  connected(id1, id2) {
    if (!this.parent.has(id1) || !this.parent.has(id2)) {
      return false;
    }
    return this.find(id1) === this.find(id2);
  }

  getComponentSize(id) {
    const root = this.find(id);
    return this.size.get(root);
  }

  getComponentCount() {
    return this.componentCount;
  }

  getComponents() {
    const components = new Map();
    for (const id of this.parent.keys()) {
      const root = this.find(id);
      if (!components.has(root)) {
        components.set(root, []);
      }
      components.get(root).push(id);
    }
    return components;
  }

  toJSON() {
    return {
      parent: Array.from(this.parent.entries()),
      rank: Array.from(this.rank.entries()),
      size: Array.from(this.size.entries()),
      componentCount: this.componentCount
    };
  }

  static fromJSON(json) {
    const uf = new UnionFind();
    for (const [id, parentId] of json.parent) {
      uf.parent.set(id, parentId);
    }
    for (const [id, rank] of json.rank) {
      uf.rank.set(id, rank);
    }
    for (const [id, size] of json.size) {
      uf.size.set(id, size);
    }
    uf.componentCount = json.componentCount;
    return uf;
  }
}

module.exports = UnionFind;
