/**
 * KioskPolicyService.js
 * 
 * Enterprise Kiosk & Dedicated Workstation Lockdown Policy Manager for Beyond OS.
 * Restricts the operating workstation environment to whitelisted enterprise micro-applications,
 * prevents arbitrary process spawning, hides administrative and development controls,
 * and guards policy relaxation behind administrator PIN verification.
 */

export class KioskPolicyService {
  constructor() {
    this.isEnabled = false;
    this.config = {
      allowedAppIds: ['sales', 'inventory'],
      adminPin: '1234',
      autoLaunchAppId: 'sales',
      blockDesktopContextMenu: true,
      disableWindowClose: false,
      sessionIdleTimeoutMinutes: 15,
    };
    this.listeners = new Set();
  }

  /**
   * Activate enterprise kiosk lockdown.
   * @param {Object} customConfig 
   */
  enableKioskMode(customConfig = {}) {
    this.config = {
      ...this.config,
      ...customConfig,
    };
    this.isEnabled = true;
    this._notifyListeners('enabled', this.config);
    return { success: true, config: this.config };
  }

  /**
   * Unlock and disable enterprise kiosk mode using administrator PIN.
   * @param {string} pin 
   */
  disableKioskMode(pin) {
    if (String(pin).trim() !== String(this.config.adminPin).trim()) {
      return { success: false, error: 'Invalid administrator PIN' };
    }

    this.isEnabled = false;
    this._notifyListeners('disabled', this.config);
    return { success: true };
  }

  /**
   * Check whether kiosk policy is currently enforced.
   * @returns {boolean}
   */
  isKioskModeEnabled() {
    return this.isEnabled;
  }

  /**
   * Verify if a given application id is permitted under current policy.
   * @param {string} appId 
   * @returns {boolean}
   */
  isAppAllowed(appId) {
    if (!this.isEnabled) return true;
    if (!appId) return false;
    return this.config.allowedAppIds.includes(appId);
  }

  /**
   * Retrieve current kiosk configuration.
   */
  getConfig() {
    return {
      enabled: this.isEnabled,
      ...this.config,
      adminPin: '****', // Redact for telemetry safety
    };
  }

  /**
   * Subscribe to kiosk policy state changes.
   * @param {Function} callback 
   * @returns {Function} unsubscribe
   */
  onKioskStateChange(callback) {
    if (typeof callback === 'function') {
      this.listeners.add(callback);
      return () => this.listeners.delete(callback);
    }
    return () => {};
  }

  _notifyListeners(event, data) {
    for (const listener of this.listeners) {
      try {
        listener({ event, enabled: this.isEnabled, data });
      } catch (err) {
        console.error('[KioskPolicyService] Listener error:', err);
      }
    }
  }
}
