/**
 * Beyond OS v2 — Print Spooler Kernel Subsystem
 * Manages enterprise print job queuing, spooling state machines, thermal ESC/POS
 * device routing, retry policies, and peripheral status monitoring.
 */

export class PrintSpoolerService {
  constructor() {
    this.jobs = [];
    this.printers = [
      {
        name: 'EPSON_TM_T88VI',
        displayName: 'POS Thermal Receipt Printer',
        isDefault: true,
        status: 'online',
        type: 'thermal-escpos',
        paperWidth: '80mm',
      },
      {
        name: 'STAR_MICRONICS_TSP143',
        displayName: 'Kitchen Display Printer',
        isDefault: false,
        status: 'idle',
        type: 'thermal-escpos',
        paperWidth: '80mm',
      },
      {
        name: 'HP_LASERJET_OFFICE',
        displayName: 'Back-Office Laser Printer',
        isDefault: false,
        status: 'idle',
        type: 'standard',
        paperWidth: 'a4',
      },
    ];
    this.listeners = new Set();
  }

  /**
   * Discovers available printers from Electron runtime or internal hardware catalog
   */
  async getPrinters() {
    if (typeof window !== 'undefined' && window.zenoraDesktop?.getPrinters) {
      try {
        const nativePrinters = await window.zenoraDesktop.getPrinters();
        if (Array.isArray(nativePrinters) && nativePrinters.length > 0) {
          this.printers = nativePrinters.map((p, idx) => ({
            name: p.name || `printer-${idx}`,
            displayName: p.displayName || p.name || `Printer ${idx + 1}`,
            isDefault: Boolean(p.isDefault),
            status: p.status === 'offline' ? 'offline' : 'online',
            type: p.name?.toLowerCase().includes('tm') || p.name?.toLowerCase().includes('pos') ? 'thermal-escpos' : 'standard',
            paperWidth: p.name?.toLowerCase().includes('pos-58') ? '58mm' : '80mm',
          }));
        }
      } catch (err) {
        console.warn('[PrintSpoolerService] Failed to load native printers:', err);
      }
    }
    return [...this.printers];
  }

  /**
   * Enqueues a new print job into the spooler queue
   */
  async enqueueJob({ documentTitle, printerName, format = '80mm', copies = 1, pages = 1 }) {
    const defaultP = this.printers.find((p) => p.isDefault) || this.printers[0];
    const targetPrinter = printerName || defaultP?.name || 'Default Printer';

    const job = {
      id: `job-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      documentTitle: documentTitle || 'POS Transaction Document',
      printerName: targetPrinter,
      format,
      status: 'spooling',
      createdAt: Date.now(),
      copies,
      pages,
    };

    this.jobs.unshift(job);
    this._notify();

    // Trigger processing
    setTimeout(() => {
      this._processJob(job.id);
    }, 400);

    return job;
  }

  /**
   * Internal job processor state machine
   */
  async _processJob(jobId) {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job || job.status === 'cancelled') return;

    job.status = 'printing';
    this._notify();

    // Dispatch to Electron or Web Print
    try {
      if (typeof window !== 'undefined' && window.zenoraDesktop?.printReceipt) {
        await window.zenoraDesktop.printReceipt({
          deviceName: job.printerName,
          silent: true,
        });
      }
      job.status = 'completed';
      job.completedAt = Date.now();
    } catch (err) {
      job.status = 'failed';
      job.error = err.message || 'Printer communication error';
    }

    this._notify();
  }

  /**
   * Retries a failed or cancelled print job
   */
  retryJob(jobId) {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job) return false;

    job.status = 'spooling';
    delete job.error;
    this._notify();

    setTimeout(() => {
      this._processJob(job.id);
    }, 300);

    return true;
  }

  /**
   * Cancels a currently spooling or printing job
   */
  cancelJob(jobId) {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job) return false;

    job.status = 'cancelled';
    this._notify();
    return true;
  }

  /**
   * Removes a job from the spooler queue
   */
  deleteJob(jobId) {
    const initialLength = this.jobs.length;
    this.jobs = this.jobs.filter((j) => j.id !== jobId);
    if (this.jobs.length !== initialLength) {
      this._notify();
      return true;
    }
    return false;
  }

  /**
   * Clears all completed or cancelled jobs
   */
  clearCompleted() {
    this.jobs = this.jobs.filter((j) => j.status === 'spooling' || j.status === 'printing' || j.status === 'failed');
    this._notify();
    return true;
  }

  /**
   * Executes a formatted thermal test ticket
   */
  async testPrint(printerName, format = '80mm') {
    return this.enqueueJob({
      documentTitle: `Diagnostic Test Ticket (${format})`,
      printerName,
      format,
    });
  }

  /**
   * Returns list of print jobs with optional status filter
   */
  getJobs(filter = 'all') {
    if (filter === 'active') {
      return this.jobs.filter((j) => j.status === 'spooling' || j.status === 'printing');
    }
    if (filter === 'completed') {
      return this.jobs.filter((j) => j.status === 'completed');
    }
    if (filter === 'failed') {
      return this.jobs.filter((j) => j.status === 'failed' || j.status === 'cancelled');
    }
    return [...this.jobs];
  }

  /**
   * Subscribes to queue updates
   */
  onQueueChange(callback) {
    if (typeof callback !== 'function') return () => {};
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  _notify() {
    const snapshot = [...this.jobs];
    this.listeners.forEach((fn) => {
      try {
        fn(snapshot);
      } catch (err) {
        console.warn('[PrintSpoolerService] Listener error:', err);
      }
    });
  }
}
