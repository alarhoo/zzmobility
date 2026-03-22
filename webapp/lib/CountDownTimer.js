// webapp/bwwb/fiori/zzmobility/lib/CountDownTimer.js
sap.ui.define([
	'sap/ui/base/ManagedObject', // Changed base class
	'sap/base/Log'
], function (ManagedObject, Log) {

	/**
     * @namespace bwwb.fiori.zzmobility.lib.CountDownTimer
     * @class
     * @classdesc Manages a countdown timer and provides updates via callback. Extends ManagedObject.
     * @param {object} mSettings Configuration object
     * @param {int} mSettings.totalSeconds The total duration of the countdown in seconds.
     * @param {function} mSettings.onUpdate Callback function triggered every second. Receives the formatted time string (MM:SS) or status text.
     * @param {function} [mSettings.onFinish] Optional callback triggered when the countdown reaches zero naturally.
     */
	const CountDownTimer = ManagedObject.extend('bwwb.fiori.zzmobility.lib.CountDownTimer', {
		// If using ManagedObject properties (optional):
		metadata: {
		    properties: {
		        totalSeconds: { type: 'int', defaultValue: 120 }
		        // Could add a property for the text, but callback is more flexible
		    },
		    events: {
		        update: { parameters: { text: { type: 'string' } } },
		        finish: {}
		    }
		},

		constructor: function (mSettings) {
			// Even when extending ManagedObject, we often use constructor for complex init
			ManagedObject.apply(this, arguments) // Call superclass constructor

			if (!mSettings || typeof mSettings.totalSeconds !== 'number' || typeof mSettings.onUpdate !== 'function') {
				Log.error('CountDownTimer: Invalid configuration. \'totalSeconds\' (number) and \'onUpdate\' (function) are required.')
				// ManagedObject constructor might handle errors differently, but explicit check is good
				throw new Error('Invalid CountDownTimer configuration.')
			}

			this._iTotalSeconds = mSettings.totalSeconds
			this._fnOnUpdate = mSettings.onUpdate
			this._fnOnFinish = mSettings.onFinish

			this._iSecondsRemaining = this._iTotalSeconds
			this._intervalId = null

			// Initial update via callback
			this._updateDisplay(this._formatTime(this._iSecondsRemaining))
			Log.info('CountDownTimer: Initialized. Duration: ' + this._iTotalSeconds + 's')
		}
	})

	// --- Prototypal methods remain largely the same ---

	CountDownTimer.prototype.start = function () {
		if (this._intervalId) {
			// Log.warning("CountDownTimer: Timer already running."); // ManagedObject might handle this differently if using properties/events
			return
		}
		this._updateDisplay(this._formatTime(this._iSecondsRemaining)) // Ensure current time shown on start

		// Use bind to ensure 'this' context inside setInterval callback
		this._intervalId = setInterval(this._tick.bind(this), 1000)
		Log.info('CountDownTimer: Started.')
	}

	CountDownTimer.prototype.stop = function () {
		if (this._intervalId) {
			clearInterval(this._intervalId)
			this._intervalId = null
			Log.info('CountDownTimer: Stopped (Paused).')
		}
	}

	CountDownTimer.prototype.reset = function () {
		this.stop()
		this._iSecondsRemaining = this._iTotalSeconds
		// Update display immediately on reset
		this._updateDisplay(this._formatTime(this._iSecondsRemaining))
		Log.info('CountDownTimer: Reset to ' + this._iTotalSeconds + 's.')
	}

	CountDownTimer.prototype.showStatus = function (sStatusText) {
		// Stop the timer interval when showing a static status
		// this.stop(); // Decide if showing status should implicitly stop the timer ticks
		this._updateDisplay(sStatusText)
		Log.info('CountDownTimer: Display status set to \'' + sStatusText + '\'')
	}

	// Override ManagedObject's destroy or use exit hook
	CountDownTimer.prototype.destroy = function () {
		this.stop() // Ensure interval is cleared
		this._fnOnUpdate = null // Release callback references
		this._fnOnFinish = null
		Log.info('CountDownTimer: Destroyed.')
		// Call the superclass destroy method
		ManagedObject.prototype.destroy.apply(this, arguments)
	}

	// --- Private Methods ---

	CountDownTimer.prototype._tick = function () {
		if (this._iSecondsRemaining > 0) {
			this._iSecondsRemaining--
			this._updateDisplay(this._formatTime(this._iSecondsRemaining))
		} else {
			this.stop()
			if (typeof this._fnOnFinish === 'function') {
				this._fnOnFinish()
			}
			Log.info('CountDownTimer: Countdown finished naturally.')
		}
	}

	CountDownTimer.prototype._updateDisplay = function (sText) {
		if (typeof this._fnOnUpdate === 'function') {
			try {
				this._fnOnUpdate(sText)
			} catch (oError) {
				Log.error('CountDownTimer: Error in onUpdate callback execution.', oError)
				// Stop the timer to prevent repeated errors?
				this.stop()
			}
		}
	}

	CountDownTimer.prototype._formatTime = function (totalSeconds) {
		const minutes = Math.floor(totalSeconds / 60)
		const seconds = totalSeconds % 60
		const formattedMinutes = String(minutes).padStart(2, '0')
		const formattedSeconds = String(seconds).padStart(2, '0')
		return `${formattedMinutes}:${formattedSeconds}`
	}

	return CountDownTimer
})