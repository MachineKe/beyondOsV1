/**
 * Beyond OS v2 — Sandboxed Iframe Micro-App Runner & IPC Channel
 * Provides secure, isolated execution of untrusted and partner micro-apps with safe VFS & Process access.
 */

import { kernelVFS } from '../VFS/VirtualFileSystem';
import { kernelProcessManager } from './ProcessManager';

export class IframeSandboxRunner {
  constructor({ manifest, processDescriptor, tenantId = 'default', userId = 'default' }) {
    this.manifest = manifest;
    this.processDescriptor = processDescriptor;
    this.tenantId = tenantId;
    this.userId = userId;
    this.iframeElement = null;
    this.messageListener = null;
    this.isMounted = false;
  }

  /**
   * Mounts the micro-app in the given container element
   */
  mount(containerElement) {
    if (this.isMounted || !containerElement) return;

    const iframe = document.createElement('iframe');
    iframe.src = this.manifest.entryPoint;
    iframe.title = this.manifest.title || 'Sandboxed Micro-App';
    iframe.setAttribute('sandbox', 'allow-scripts allow-forms allow-same-origin allow-popups allow-downloads');
    iframe.setAttribute('allow', 'camera; microphone; clipboard-read; clipboard-write');
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.border = 'none';

    this.iframeElement = iframe;

    // Attach postMessage RPC listener
    this.messageListener = (event) => {
      if (this.iframeElement && event.source === this.iframeElement.contentWindow) {
        this.handleIpcMessage(event.data);
      }
    };

    window.addEventListener('message', this.messageListener);
    containerElement.appendChild(iframe);
    this.isMounted = true;
  }

  /**
   * Handles incoming IPC requests from the sandboxed iframe
   */
  handleIpcMessage(data) {
    if (!data || typeof data !== 'object' || !data.action) return;

    const reply = (action, payload, error) => {
      if (this.iframeElement && this.iframeElement.contentWindow) {
        this.iframeElement.contentWindow.postMessage(
          {
            id: data.id || `rpc-${Date.now()}`,
            type: 'response',
            action,
            payload,
            error,
            pid: this.processDescriptor?.pid,
          },
          '*'
        );
      }
    };

    switch (data.action) {
      case 'ping':
        reply('ping', { pong: true, timestamp: Date.now() });
        break;

      case 'process:info':
        reply('process:info', this.processDescriptor);
        break;

      case 'vfs:read':
        if (data.payload?.path) {
          const res = kernelVFS.readFile(data.payload.path, this.tenantId, this.userId);
          reply('vfs:read', res);
        }
        break;

      case 'vfs:write':
        if (data.payload?.path && data.payload?.data !== undefined) {
          const res = kernelVFS.writeFile(data.payload.path, data.payload.data, this.tenantId, this.userId);
          reply('vfs:write', res);
        }
        break;

      case 'vfs:list':
        if (data.payload?.path) {
          const res = kernelVFS.listDirectory(data.payload.path, this.tenantId, this.userId);
          reply('vfs:list', res);
        }
        break;

      default:
        break;
    }
  }

  /**
   * Unmounts the iframe and detaches IPC listeners
   */
  unmount() {
    if (!this.isMounted) return;

    if (this.messageListener) {
      window.removeEventListener('message', this.messageListener);
      this.messageListener = null;
    }

    if (this.iframeElement && this.iframeElement.parentNode) {
      this.iframeElement.parentNode.removeChild(this.iframeElement);
      this.iframeElement = null;
    }

    if (this.processDescriptor?.pid) {
      kernelProcessManager.kill(this.processDescriptor.pid);
    }

    this.isMounted = false;
  }
}

export default IframeSandboxRunner;
