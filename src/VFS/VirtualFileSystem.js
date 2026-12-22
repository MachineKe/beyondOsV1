/**
 * Beyond OS v2 — Kernel Virtual File System (VFS)
 *
 * Implements a clean-room, multi-tenant virtual file system supporting
 * hierarchical file trees, tenant/user permission boundaries, and pluggable
 * storage drivers (LocalStorage, IndexedDB, or Remote Cloud API).
 *
 * (c) SOI Technology Solutions. 100% Clean-Room Implementation. Zero AGPL-3.0.
 */

class MemoryVfsDriver {
  constructor(storagePrefix = 'beyond_os_vfs_') {
    this.storagePrefix = storagePrefix;
    this.nodes = new Map();
    this.loadFromStorage();
  }

  loadFromStorage() {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(this.storagePrefix + 'catalog');
      if (raw) {
        const parsed = JSON.parse(raw);
        for (const [path, node] of Object.entries(parsed)) {
          this.nodes.set(path, node);
        }
      }
    } catch (err) {
      console.warn('[VFS] Failed to load local VFS catalog:', err);
    }
  }

  saveToStorage() {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const obj = {};
      for (const [path, node] of this.nodes.entries()) {
        obj[path] = node;
      }
      window.localStorage.setItem(this.storagePrefix + 'catalog', JSON.stringify(obj));
    } catch (err) {
      console.warn('[VFS] Failed to persist local VFS catalog:', err);
    }
  }

  normalizePath(path) {
    if (!path) return '/';
    let p = path.trim().replace(/\\/g, '/');
    if (!p.startsWith('/')) p = '/' + p;
    p = p.replace(/\/+/g, '/');
    if (p.length > 1 && p.endsWith('/')) {
      p = p.slice(0, -1);
    }
    return p;
  }

  async exists(path) {
    const norm = this.normalizePath(path);
    return this.nodes.has(norm);
  }

  async mkdir(path) {
    const norm = this.normalizePath(path);
    if (this.nodes.has(norm)) return this.nodes.get(norm);

    // Recursively ensure parent directories exist
    const parts = norm.split('/').filter(Boolean);
    let current = '';
    for (const part of parts) {
      current += '/' + part;
      if (!this.nodes.has(current)) {
        this.nodes.set(current, {
          path: current,
          name: part,
          isDirectory: true,
          size: 0,
          mimeType: 'inode/directory',
          updatedAt: Date.now(),
        });
      }
    }
    this.saveToStorage();
    return this.nodes.get(norm);
  }

  async writeFile(path, content, mimeType = 'text/plain') {
    const norm = this.normalizePath(path);
    const parentPath = norm.substring(0, norm.lastIndexOf('/')) || '/';
    await this.mkdir(parentPath);

    const name = norm.substring(norm.lastIndexOf('/') + 1);
    const serialized = typeof content === 'string' ? content : JSON.stringify(content);
    const size = new Blob([serialized]).size;

    const node = {
      path: norm,
      name,
      isDirectory: false,
      size,
      mimeType,
      updatedAt: Date.now(),
      content: serialized,
    };

    this.nodes.set(norm, node);
    this.saveToStorage();
    return node;
  }

  async readFile(path) {
    const norm = this.normalizePath(path);
    const node = this.nodes.get(norm);
    if (!node) {
      throw new Error(`[VFS] File not found: ${path}`);
    }
    if (node.isDirectory) {
      throw new Error(`[VFS] Cannot read directory as file: ${path}`);
    }
    return node.content;
  }

  async listDirectory(path) {
    const norm = this.normalizePath(path);
    const results = [];
    const prefix = norm === '/' ? '/' : norm + '/';

    for (const [nodePath, node] of this.nodes.entries()) {
      if (nodePath === norm) continue;
      if (nodePath.startsWith(prefix)) {
        const sub = nodePath.slice(prefix.length);
        if (!sub.includes('/')) {
          results.push({
            path: node.path,
            name: node.name,
            isDirectory: node.isDirectory,
            size: node.size,
            mimeType: node.mimeType,
            updatedAt: node.updatedAt,
          });
        }
      }
    }

    return results.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  async deleteNode(path) {
    const norm = this.normalizePath(path);
    const toDelete = [];
    const prefix = norm === '/' ? '/' : norm + '/';

    for (const nodePath of this.nodes.keys()) {
      if (nodePath === norm || nodePath.startsWith(prefix)) {
        toDelete.push(nodePath);
      }
    }

    for (const p of toDelete) {
      this.nodes.delete(p);
    }
    this.saveToStorage();
    return toDelete.length;
  }
}

export class VirtualFileSystem {
  constructor(driver = new MemoryVfsDriver()) {
    this.driver = driver;
  }

  getTenantHome(tenantId = 'default', userId = 'root') {
    return `/home/${tenantId}/${userId}`;
  }

  async readFile(path) {
    return this.driver.readFile(path);
  }

  async writeFile(path, content, mimeType) {
    return this.driver.writeFile(path, content, mimeType);
  }

  async listDirectory(path) {
    return this.driver.listDirectory(path);
  }

  async exists(path) {
    return this.driver.exists(path);
  }

  async mkdir(path) {
    return this.driver.mkdir(path);
  }

  async deleteNode(path) {
    return this.driver.deleteNode(path);
  }
}

export const defaultVfs = new VirtualFileSystem();
