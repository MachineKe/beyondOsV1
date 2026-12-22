/**
 * SessionSecurityManager
 * Manages enterprise workstation lock screen, idle timeouts, and PIN/password verification.
 * Zero AGPL-3.0 copyleft code adoption.
 */

export class SessionSecurityManager {
  constructor(initialPin = '1234') {
    this.isLocked = false;
    this.pin = String(initialPin);
    this.lockedAt = null;
    this.failedAttempts = 0;
    this.maxAttempts = 5;
    this.autoLockTimer = null;
    this.idleTimeoutMs = 15 * 60 * 1000; // 15 mins default
    this.listeners = new Set();
  }

  isSessionLocked() {
    return this.isLocked;
  }

  lockSession(reason = 'user_action') {
    this.isLocked = true;
    this.lockedAt = Date.now();
    this.failedAttempts = 0;
    this.notifyListeners({ type: 'session:locked', isLocked: true, reason, timestamp: this.lockedAt });
    return true;
  }

  unlockSession(pin) {
    if (!this.isLocked) {
      return { success: true, isLocked: false };
    }

    if (String(pin) === this.pin) {
      this.isLocked = false;
      this.lockedAt = null;
      this.failedAttempts = 0;
      this.notifyListeners({ type: 'session:unlocked', isLocked: false, timestamp: Date.now() });
      return { success: true, isLocked: false };
    }

    this.failedAttempts += 1;
    const remaining = Math.max(0, this.maxAttempts - this.failedAttempts);
    this.notifyListeners({
      type: 'session:unlock_failed',
      failedAttempts: this.failedAttempts,
      remainingAttempts: remaining,
    });

    return {
      success: false,
      isLocked: true,
      error: remaining > 0 ? `Incorrect PIN. ${remaining} attempts remaining.` : 'Workstation locked. Please use master credentials.',
      remainingAttempts: remaining,
    };
  }

  setPin(currentPin, newPin) {
    if (String(currentPin) !== this.pin) {
      return { success: false, error: 'Current PIN does not match.' };
    }
    if (!newPin || String(newPin).length < 4) {
      return { success: false, error: 'New PIN must be at least 4 digits.' };
    }
    this.pin = String(newPin);
    return { success: true };
  }

  configureAutoLock(timeoutMinutes, onAutoLock) {
    if (this.autoLockTimer) {
      clearTimeout(this.autoLockTimer);
      this.autoLockTimer = null;
    }

    if (timeoutMinutes <= 0) {
      this.idleTimeoutMs = 0;
      return;
    }

    this.idleTimeoutMs = timeoutMinutes * 60 * 1000;
    this.resetIdleTimer(onAutoLock);
  }

  resetIdleTimer(onAutoLock) {
    if (this.autoLockTimer) {
      clearTimeout(this.autoLockTimer);
      this.autoLockTimer = null;
    }

    if (this.idleTimeoutMs > 0 && !this.isLocked) {
      this.autoLockTimer = setTimeout(() => {
        this.lockSession('idle_timeout');
        if (typeof onAutoLock === 'function') {
          onAutoLock();
        }
      }, this.idleTimeoutMs);
    }
  }

  onSessionLockChange(callback) {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  notifyListeners(payload) {
    this.listeners.forEach((fn) => {
      try {
        fn(payload);
      } catch (e) {
        console.error('[SessionSecurityManager] Listener error:', e);
      }
    });
  }

  destroy() {
    if (this.autoLockTimer) {
      clearTimeout(this.autoLockTimer);
      this.autoLockTimer = null;
    }
    this.listeners.clear();
  }
}

export const globalSessionSecurityManager = new SessionSecurityManager();
