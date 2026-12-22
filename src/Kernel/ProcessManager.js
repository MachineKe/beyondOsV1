import { ProcessState, createProcessDescriptor, ExecutionMode } from '../Contracts/AppContract.js';
import { globalSessionSecurityManager } from './SessionSecurityManager.js';
import { PrintSpoolerService } from './PrintSpoolerService.js';
import { KioskPolicyService } from './KioskPolicyService.js';

export class ProcessManager {
  constructor() {
    this.processes = new Map();
    this.nextPid = 1001;
    this.eventListeners = new Map();
    this.printSpooler = new PrintSpoolerService();
    this.kioskPolicy = new KioskPolicyService();
  }

  spawnProcess(manifest, windowId) {
    if (this.kioskPolicy.isKioskModeEnabled() && !this.kioskPolicy.isAppAllowed(manifest.appId)) {
      this.emitEvent('process:blocked', { appId: manifest.appId, reason: 'kiosk_policy_violation' });
      throw new Error(`Process spawn blocked: ${manifest.appId} is not permitted under active Kiosk Policy.`);
    }

    const pid = this.nextPid++;

    const descriptor = createProcessDescriptor({
      pid,
      appId: manifest.appId,
      windowId,
      executionMode: manifest.executionMode || ExecutionMode.IN_PROCESS,
    });

    this.processes.set(pid, descriptor);
    this.emitEvent('process:spawned', descriptor);
    return descriptor;
  }

  terminateProcess(pid) {
    const proc = this.processes.get(pid);
    if (!proc) return false;

    proc.state = ProcessState.TERMINATED;
    this.processes.delete(pid);
    this.emitEvent('process:terminated', { pid, appId: proc.appId });
    return true;
  }

  getProcessByWindowId(windowId) {
    for (const proc of this.processes.values()) {
      if (proc.windowId === windowId) return proc;
    }
    return null;
  }

  listRunningProcesses() {
    return Array.from(this.processes.values());
  }

  getSystemTelemetry() {
    const procs = Array.from(this.processes.values());
    const totalMemoryMb = procs.reduce((acc, p) => acc + (p.memoryMb || 36), 0);
    const cpuUtilization = Math.min(100, Math.max(5, Math.round(procs.length * 3.1 + 8)));

    return {
      activeProcessesCount: procs.length,
      totalAllocatedMemoryMb: totalMemoryMb,
      cpuUtilizationPercent: cpuUtilization,
      processes: procs.map((p) => ({
        pid: String(p.pid),
        appId: p.appId,
        windowId: p.windowId,
        memoryMb: p.memoryMb || 36,
        cpuPercent: p.cpuPercent || 1.4,
        uptimeSeconds: Math.floor((Date.now() - (p.createdAt || Date.now())) / 1000),
      })),
    };
  }

  // Inter-App Event Bus
  onEvent(eventType, handler) {
    if (!this.eventListeners.has(eventType)) {
      this.eventListeners.set(eventType, new Set());
    }
    this.eventListeners.get(eventType).add(handler);
    return () => {
      this.eventListeners.get(eventType)?.delete(handler);
    };
  }

  emitEvent(eventType, payload) {
    const listeners = this.eventListeners.get(eventType);
    if (listeners) {
      listeners.forEach((handler) => {
        try {
          handler(payload);
        } catch (err) {
          console.error(`[ProcessManager] Error in listener for ${eventType}:`, err);
        }
      });
    }
  }

  broadcastInterAppMessage(sourceAppId, targetAppId, messageType, payload) {
    this.emitEvent('app:message', {
      sourceAppId,
      targetAppId,
      messageType,
      payload,
      timestamp: Date.now(),
    });
  }

  // Workstation Lock & Security Gate
  lockSession(reason = 'user_action') {
    const res = globalSessionSecurityManager.lockSession(reason);
    this.emitEvent('session:locked', { reason, timestamp: Date.now() });
    return res;
  }

  unlockSession(pin) {
    const result = globalSessionSecurityManager.unlockSession(pin);
    if (result.success) {
      this.emitEvent('session:unlocked', { timestamp: Date.now() });
    }
    return result;
  }

  isSessionLocked() {
    return globalSessionSecurityManager.isSessionLocked();
  }

  onSessionLockChange(callback) {
    return globalSessionSecurityManager.onSessionLockChange(callback);
  }

  // Print Spooler Subsystem
  getPrintQueue(filter = 'all') {
    return this.printSpooler.getJobs(filter);
  }

  enqueuePrintJob(options) {
    return this.printSpooler.enqueueJob(options);
  }

  retryPrintJob(jobId) {
    return this.printSpooler.retryJob(jobId);
  }

  cancelPrintJob(jobId) {
    return this.printSpooler.cancelJob(jobId);
  }

  clearCompletedPrintJobs() {
    return this.printSpooler.clearCompleted();
  }

  getPrinters() {
    return this.printSpooler.getPrinters();
  }

  // Enterprise Kiosk Policy
  enableKioskMode(config) {
    return this.kioskPolicy.enableKioskMode(config);
  }

  disableKioskMode(pin) {
    return this.kioskPolicy.disableKioskMode(pin);
  }

  isKioskModeEnabled() {
    return this.kioskPolicy.isKioskModeEnabled();
  }

  isAppAllowedInKiosk(appId) {
    return this.kioskPolicy.isAppAllowed(appId);
  }

  getKioskConfig() {
    return this.kioskPolicy.getConfig();
  }

  onKioskStateChange(callback) {
    return this.kioskPolicy.onKioskStateChange(callback);
  }
}


export const globalProcessManager = new ProcessManager();
