/**
 * Beyond OS v2 — Micro-App Contract & Application Manifest Specification
 * Clean-room architecture designed for Zenora Desktop integration & standalone Beyond OS evolution.
 */

export const ExecutionMode = {
  IN_PROCESS: 'in-process',       // First-party React modules (e.g. Zenora Enterprise)
  SANDBOXED_IFRAME: 'sandboxed', // Third-party partner apps & external web utilities
  WEB_WORKER: 'web-worker',      // Headless background tasks & computation engines
  WASM: 'wasm',                  // High-performance binary modules
};

export const ProcessState = {
  STARTING: 'starting',
  RUNNING: 'running',
  PAUSED: 'paused',
  SUSPENDED: 'suspended',
  TERMINATED: 'terminated',
};

export const WindowDisplayMode = {
  NORMAL: 'normal',
  MINIMIZED: 'minimized',
  MAXIMIZED: 'maximized',
  SNAPPED_LEFT: 'snapped-left',
  SNAPPED_RIGHT: 'snapped-right',
};

/**
 * Creates a standard Beyond OS v2 Micro-App Manifest
 */
export function createMicroAppManifest({
  appId,
  title,
  version = '1.0.0',
  icon = 'Package',
  category = 'General',
  executionMode = ExecutionMode.IN_PROCESS,
  entryPoint,
  defaultWidth = 960,
  defaultHeight = 640,
  minWidth = 480,
  minHeight = 360,
  permissions = [],
  description = '',
}) {
  return {
    appId,
    title,
    version,
    icon,
    category,
    executionMode,
    entryPoint,
    defaultWidth,
    defaultHeight,
    minWidth,
    minHeight,
    permissions,
    description,
    createdAt: Date.now(),
  };
}

/**
 * Creates a Process Descriptor for the Beyond OS Process Manager
 */
export function createProcessDescriptor({
  pid,
  appId,
  windowId,
  executionMode = ExecutionMode.IN_PROCESS,
}) {
  return {
    pid,
    appId,
    windowId,
    executionMode,
    state: ProcessState.RUNNING,
    spawnedAt: Date.now(),
    lastHeartbeat: Date.now(),
  };
}
