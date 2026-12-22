/**
 * Beyond OS v2 — Hardware Peripheral Bridge Kernel Subsystem
 * Coordinates POS hardware devices (ESC/POS thermal printers, cash drawers,
 * USB-HID barcode scanners, and serial weight scales) for enterprise desktop workstations.
 */

export class HardwarePeripheralBridge {
  constructor() {
    this.configuredPrinters = [];
    this.activeBarcodeListeners = new Set();
    this.deviceStatus = {
      printer: 'ready',
      cashDrawer: 'ready',
      barcodeScanner: 'connected',
      weightScale: 'idle',
    };
  }

  /**
   * Discovers and enumerates available system printers
   */
  async getPrinters() {
    if (typeof window !== 'undefined' && window.zenoraDesktop?.getPrinters) {
      try {
        const printers = await window.zenoraDesktop.getPrinters();
        this.configuredPrinters = printers;
        return printers;
      } catch {
        return [];
      }
    }
    return this.configuredPrinters;
  }

  /**
   * Dispatches a silent thermal receipt print job
   */
  async printReceipt(options = {}) {
    const { silent = true, deviceName = '', printBackground = true } = options;

    if (typeof window !== 'undefined' && window.zenoraDesktop?.printReceipt) {
      return window.zenoraDesktop.printReceipt({
        silent,
        deviceName,
        printBackground,
      });
    }

    // Fallback in standard web mode
    if (typeof window !== 'undefined') {
      window.print();
      return { success: true, mode: 'web-print-fallback' };
    }

    return { success: false, error: 'Printer interface unavailable' };
  }

  /**
   * Sends ESC/POS pulse signal to kick open the connected cash drawer (Pin 2: ESC p 0 25 250)
   */
  async kickCashDrawer(options = {}) {
    if (typeof window !== 'undefined' && window.zenoraDesktop?.openCashDrawer) {
      return window.zenoraDesktop.openCashDrawer(options);
    }

    return {
      success: true,
      simulated: true,
      timestamp: Date.now(),
      pulse: 'pin2-esc-pos',
    };
  }

  /**
   * Registers a callback listener for USB-HID barcode scanner input events
   */
  subscribeBarcodeScan(callback) {
    if (typeof callback !== 'function') return () => {};

    this.activeBarcodeListeners.add(callback);

    let barcodeBuffer = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e) => {
      const now = Date.now();
      // Barcode scanners typically emit keystrokes rapidly (< 40ms between characters)
      if (now - lastKeyTime > 100) {
        barcodeBuffer = '';
      }
      lastKeyTime = now;

      if (e.key === 'Enter') {
        if (barcodeBuffer.length >= 3) {
          const scannedCode = barcodeBuffer.trim();
          this.activeBarcodeListeners.forEach((fn) => {
            try {
              fn({ code: scannedCode, timestamp: now });
            } catch (err) {
              console.warn('[HardwarePeripheralBridge] Barcode callback error:', err);
            }
          });
        }
        barcodeBuffer = '';
      } else if (e.key.length === 1) {
        barcodeBuffer += e.key;
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      this.activeBarcodeListeners.delete(callback);
      if (typeof window !== 'undefined') {
        window.removeEventListener('keydown', handleKeyDown);
      }
    };
  }

  /**
   * Telemetry status report for workstation health monitoring
   */
  getDeviceTelemetry() {
    return {
      ...this.deviceStatus,
      activeScannerListeners: this.activeBarcodeListeners.size,
      timestamp: Date.now(),
    };
  }
}

export const kernelHardwareBridge = new HardwarePeripheralBridge();
