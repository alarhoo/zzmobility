/* eslint-disable fiori-custom/sap-no-navigator */
sap.ui.define([
	'bwwb/fiori/zzmobility/controller/BaseController',
	'bwwb/fiori/zzmobility/lib/AutoRefresh',
	'bwwb/fiori/zzmobility/lib/CountDownTimer',
	'bwwb/fiori/zzmobility/lib/Workflow',
	'sap/ui/core/Fragment',
	'sap/m/MessageToast',
	'sap/base/Log',
	'bwwb/fiori/zzmobility/model/formatter'
], function (BaseController, AutoRefresh, CountDownTimer, Workflow, Fragment, MessageToast, Log, formatter) {

	// Default refresh interval in case config is missing or invalid
	const DEFAULT_REFRESH_INTERVAL_MINS = 2

	const EVENT_CHANNEL = 'bwwb.fiori.zzmobility'

	const className = 'bwwb.fiori.zzmobility.controller.Master'
	const _Controller = BaseController.extend(className, {
		_configModel: null,         // To store reference to config model
		_viewModel: null,           // View model for UI state (countdown text)
		_timerManager: null,        // Instance of CountDownTimer
		_refreshTriggerIntervalId: null, // ID for the setInterval that triggers AutoRefresh
		_isRefreshing: false,       // Flag to prevent concurrent refreshes
		_isFeatureEnabled: false,   // Store feature flag state
		_refreshIntervalMs: 0,      // Store interval in milliseconds
		_isOffline: false,          // Track offline state

		// Store bound versions of listeners for removal
		_boundHandleOnline: null,
		_boundHandleOffline: null,

		formatter: formatter,
		constructor: function () {
			this._orderId = null
			this._orderType = null
			this._currentRouteName = null
			this._workOrderList = null
			this._sortDialog = null
			this._groupDialog = null
			this._infoDialog = null
			this._updatesDialog = null
		}
	})

	_Controller.prototype.onInit = function () {
		// globals
		this._configModel = this.getOwnerComponent().getModel('config')
		this._workOrderList = this.byId('idWorkOrderList')

		this._preloadFragments()

		// event listeners
		this.getRouter().attachRouteMatched(this._onRouteMatched, this)
		sap.ui.getCore().getEventBus().subscribe(EVENT_CHANNEL, 'dataLoaded', this._onDataLoaded, this)
		sap.ui.getCore().getEventBus().subscribe(EVENT_CHANNEL, 'deltaLoaded', this._onDeltaLoaded, this)
		sap.ui.getCore().getEventBus().subscribe(EVENT_CHANNEL, 'workOrderStarted', this._onWorkOrderStart, this)
	}

	// ---------------------- HELPER FUNCTIONS ---------------------- //
	_Controller.prototype._initAutoRefresh = function () {
		this._viewModel = new sap.ui.model.json.JSONModel({
			countdownText: '', // Initial state, will be updated
			isRefreshing: false,
			isFeatureEnabled: false, // Reflect feature status in view model if needed
			// eslint-disable-next-line fiori-custom/sap-no-navigator
			isOffline: !navigator.onLine // Initial offline status
		})
		this.getView().setModel(this._viewModel, 'view')

		// Read config settings
		this._isFeatureEnabled = this._configModel.getProperty('/General/AutoRefreshFeatureOn')
		this._viewModel.setProperty('/isFeatureEnabled', this._isFeatureEnabled) // Update view model

		if (this._isFeatureEnabled) {
			Log.info('Auto Refresh Feature is ON.')
			let refreshIntervalMins = this._configModel.getProperty('/General/AutoRefreshIntervalInMins')

			if (typeof refreshIntervalMins !== 'number' || refreshIntervalMins <= 0) {
				Log.warning(`Invalid Auto Refresh Interval (${refreshIntervalMins}). Using default: ${DEFAULT_REFRESH_INTERVAL_MINS} minutes.`)
				refreshIntervalMins = DEFAULT_REFRESH_INTERVAL_MINS
			}
			this._refreshIntervalMs = refreshIntervalMins * 60 * 1000

			// --- Initialize Timer (only if feature is ON) ---
			this._timerManager = new CountDownTimer({
				totalSeconds: this._refreshIntervalMs / 1000,
				onUpdate: this._updateTimerDisplay.bind(this)
			})

			// --- Add Online/Offline Listeners ---
			this._boundHandleOnline = this._handleOnline.bind(this)
			this._boundHandleOffline = this._handleOffline.bind(this)
			addEventListener('online', this._boundHandleOnline)
			addEventListener('offline', this._boundHandleOffline)

			// --- Initial State Check ---
			if (navigator.onLine) {
				this._isOffline = false
				this._startAutoRefreshTrigger()
				if (this._timerManager) { this._timerManager.start() }
			} else {
				this._isOffline = true
				this._handleOffline() // Set initial offline state display
			}

		} else {
			Log.info('Auto Refresh Feature is OFF.')
			this._viewModel.setProperty('/countdownText', 'Auto-refresh disabled')
		}
	}

	// add fragments to the view, so that they can be accessed offline
	_Controller.prototype._preloadFragments = async function () {
		const view = this.getView()
		// create dialog via fragment factory
		this._sortDialog = await Fragment.load({
			id: view.getId(),
			name: 'bwwb.fiori.zzmobility.fragment.SortDialog',
			controller: this
		})
		// connect dialog to view (models, lifecycle)
		view.addDependent(this._sortDialog)

		this._groupDialog = await Fragment.load({
			id: view.getId(),
			name: 'bwwb.fiori.zzmobility.fragment.GroupDialog',
			controller: this
		})
		view.addDependent(this._groupDialog)

		this._infoDialog = await Fragment.load({
			id: view.getId(),
			name: 'bwwb.fiori.zzmobility.fragment.InfoDialog',
			controller: this
		})
		view.addDependent(this._infoDialog)

		this._updatesDialog = await Fragment.load({
			id: view.getId(),
			name: 'bwwb.fiori.zzmobility.fragment.OrderUpdates',
			controller: this
		})
		view.addDependent(this._updatesDialog)
	}

	// When a route is matched, save the current route name, order id and order type for future use
	_Controller.prototype._onRouteMatched = function (oEvent) {
		this._currentRouteName = oEvent.getParameter('name')
		const { orderId, orderType } = oEvent.getParameter('arguments')

		this._orderId = orderId
		this._orderType = orderType

		const aWoOperations = sap.ui.getCore().getModel('download').getProperty('/WoOperationSet')
		const currentIndex = aWoOperations?.findIndex(item => item.Orderid === this._orderId) || 0
		this._workOrderList.setSelectedItem(this._workOrderList.getItems()[currentIndex]) // highlights selected item
	}

	_Controller.prototype._onDataLoaded = function () {
		this._workOrderList.setBusy(false)
		// initialize auto refresh
		this._initAutoRefresh()
		if (this._currentRouteName === 'master') {
			// select a first element in the list
			this._workOrderList.setSelectedItem(this._workOrderList.getItems()[0]) // highlights selected item
			this._workOrderList.fireItemPress({
				listItem: this._workOrderList.getItems()[0]
			})
			this._workOrderList.getItems()[0].setUnread(false)
			const { Orderid, OrderType } = sap.ui.getCore().getModel('download').getProperty('/WoOperationSet')[0]
			this.getRouter().navTo('detail', {
				layout: 'TwoColumnsMidExpanded',
				orderId: Orderid,
				orderType: OrderType
			})
		}
	}

	_Controller.prototype._onWorkOrderStart = async function () {
		const oSelectedItem = this._workOrderList.getSelectedItem()
		const currentIcon = oSelectedItem?.getIcon()
		if (currentIcon === 'sap-icon://email-read') {
			oSelectedItem.setIcon('sap-icon://user-edit')
		}
	}

	// ---------------------------- EVENT HANDLERS ---------------------------- //

	_Controller.prototype.handleSortButtonPressed = function () {
		this._sortDialog.open()
	}

	_Controller.prototype.handleGroupButtonPressed = function () {
		this._groupDialog.open()
	}

	_Controller.prototype.handleInfoButtonPressed = function () {
		this._infoDialog.open()
	}

	_Controller.prototype.handleCloseInfoDialog = function () {
		this._infoDialog.close()
	}

	// Perform live search on the work order list
	_Controller.prototype.handleSearchFieldLiveChange = function (oEvent) {
		const filters = []
		const query = oEvent.getSource().getValue()
		if (query && query.length > 0) {
			const filter = new sap.ui.model.Filter('Orderid', sap.ui.model.FilterOperator.Contains, query)
			filters.push(filter)
		}

		// update list binding
		const binding = this._workOrderList.getBinding('items')
		binding.filter(filters, 'Application')
	}

	// Sort work order list
	_Controller.prototype.handleSortDialogConfirm = function (oEvent) {
		const mParams = oEvent.getParameters()
		const oBinding = this._workOrderList.getBinding('items')
		const aSorters = []

		const sPath = mParams.sortItem.getKey()
		const bDescending = mParams.sortDescending
		aSorters.push(new sap.ui.model.Sorter(sPath, bDescending))

		// apply the selected sort and group settings
		oBinding.sort(aSorters)
	}

	// Group work order list either by type or priority
	_Controller.prototype.handleGroupDialogConfirm = function (oEvent) {
		const mParams = oEvent.getParameters()
		const oBinding = this._workOrderList.getBinding('items')
		const aGroups = []
		const mGroupFunctions = new Map([
			['OrderType', (oContext) => ({ key: oContext.getProperty('OrderType'), text: oContext.getProperty('OrderType') })],
			['Priority', (oContext) => ({ key: oContext.getProperty('Priority'), text: oContext.getProperty('Priority') })]
		])

		if (mParams.groupItem) {
			const sPath = mParams.groupItem.getKey()
			const bDescending = mParams.groupDescending
			const vGroup = mGroupFunctions.get(sPath)

			aGroups.push(new sap.ui.model.Sorter(sPath, bDescending, vGroup))
			oBinding.sort(aGroups)
		}
	}

	// Navigate to order details / order map view when selection changes
	_Controller.prototype.handleWorkOrderListSelectionChange = function (oEvent) {
		const oSelectedItem = oEvent.getParameters('listItem').listItem
		oSelectedItem.setUnread(false)
		const currentIcon = oSelectedItem.getIcon()
		if (currentIcon === 'sap-icon://email') {
			oSelectedItem.setIcon('sap-icon://email-read')
		}
		if (currentIcon === 'sap-icon://cause') {
			oSelectedItem.setIcon('sap-icon://sys-enter')
		}

		const { Orderid, OrderType, ZMobActive } = oSelectedItem.getBindingContext('download').getObject()

		if (ZMobActive) {
			$('#container').removeClass('deletedOrder')
		} else {
			$('#container').addClass('deletedOrder')
		}

		if (!Orderid || !OrderType) {
			sap.m.MessageBox.error(this.getText('Error.OrderDetailsMissing'))
			return
		} else {
			const routeName = (this._currentRouteName === 'master' || this._currentRouteName === 'complete' || this._currentRouteName === 'delete') ? 'detail' : this._currentRouteName
			this.getRouter().navTo(routeName, {
				layout: 'TwoColumnsMidExpanded',
				orderId: Orderid,
				orderType: OrderType
			})
		}
	}

	_Controller.prototype.handleFilterButtonPressed = function () { }

	_Controller.prototype._onDeltaLoaded = function () {
		this._updatesDialog.open()
	}

	_Controller.prototype.handleCloseUpdatesDialog = function () {
		const downloadModel = sap.ui.getCore().getModel('download')
		downloadModel.setProperty('/OrderUpdates', [])

		this._updatesDialog.close()
	}

	_Controller.prototype.handleRefreshButtonPress = function () {
		AutoRefresh.checkDeltaChange()
	}
	_Controller.prototype.onExit = function () {
		Log.info('Controller onExit: Cleaning up timers and listeners.')
		// --- Clean up ---
		this._stopAutoRefreshTrigger()

		if (this._timerManager) {
			this._timerManager.destroy()
			this._timerManager = null
		}

		// Remove event listeners
		if (this._boundHandleOnline) {
			window.removeEventListener('online', this._boundHandleOnline)
		}
		if (this._boundHandleOffline) {
			window.removeEventListener('offline', this._boundHandleOffline)
		}
	}

	// --- Online / Offline Handlers ---
	_Controller.prototype._handleOffline = function () {
		if (this._isOffline) { return }
		Log.warning('Application went OFFLINE.')
		this._isOffline = true
		this._viewModel.setProperty('/isOffline', true)
		this._viewModel.setProperty('/countdownText', 'Offline') // Update text directly

		// Stop automatic trigger if it was running
		this._stopAutoRefreshTrigger()

		// Stop countdown timer if it exists and was running
		if (this._timerManager) {
			this._timerManager.stop()
			// No need for timerManager.showStatus if viewModel controls text
		}
	}

	_Controller.prototype._handleOnline = function () {
		if (!this._isOffline) { return }
		Log.info('Application came back ONLINE.')
		this._isOffline = false
		this._viewModel.setProperty('/isOffline', false)

		// Re-check feature enabled status
		this._isFeatureEnabled = this._configModel.getProperty('/General/AutoRefreshFeatureOn') === true
		this._viewModel.setProperty('/isFeatureEnabled', this._isFeatureEnabled) // Update view model

		if (this._isFeatureEnabled) {
			Log.info('Feature enabled, restarting timer and trigger.')
			// Ensure timer exists if feature was enabled after init
			if (!this._timerManager) {
				const refreshIntervalMins = this._configModel.getProperty('/General/AutoRefreshIntervalInMins')
				// (Re-add interval calculation and timer creation if needed)
				this._refreshIntervalMs = (refreshIntervalMins > 0 ? refreshIntervalMins : DEFAULT_REFRESH_INTERVAL_MINS) * 60 * 1000
				this._timerManager = new CountDownTimer({
					totalSeconds: this._refreshIntervalMs / 1000,
					onUpdate: this._updateTimerDisplay.bind(this)
				})
			}

			if (this._timerManager) {
				this._timerManager.reset()
				this._timerManager.start()
			}
			this._startAutoRefreshTrigger() // Restart the automatic trigger
		} else {
			Log.info('Feature is disabled. Not restarting automatic timer/trigger.')
			this._viewModel.setProperty('/countdownText', 'Manual Refresh') // Update text
			if (this._timerManager) { // Destroy timer if feature is now off
				this._timerManager.destroy()
				this._timerManager = null
			}
		}

		// sync offline data to SAP
		Workflow.syncOfflineQueueToSAP()
	}

	// --- Callback for TimerManager Updates ---
	_Controller.prototype._updateTimerDisplay = function (sText) {
		// Only update if not refreshing and not offline (ViewModel binding handles this now)
		// if (!this._isRefreshing && !this._isOffline) {
		this._viewModel.setProperty('/countdownText', sText)
		// }
	}

	// --- Auto Refresh Triggering Logic ---
	_Controller.prototype._startAutoRefreshTrigger = function () {
		if (!this._isFeatureEnabled || this._isOffline) {
			// Log.info("Not starting automatic refresh trigger (feature off or offline).");
			return
		}
		this._stopAutoRefreshTrigger()
		this._refreshTriggerIntervalId = setInterval(this._handleAutoRefreshTrigger.bind(this), this._refreshIntervalMs)
		Log.info(`Controller: Auto Refresh trigger started. Interval: ${this._refreshIntervalMs}ms`)
	}

	_Controller.prototype._stopAutoRefreshTrigger = function () {
		if (this._refreshTriggerIntervalId) {
			clearInterval(this._refreshTriggerIntervalId)
			this._refreshTriggerIntervalId = null
			Log.info('Controller: Auto Refresh trigger stopped.')
		}
	}

	/**
 * Handles the trigger from the automatic setInterval.
 */
	_Controller.prototype._handleAutoRefreshTrigger = function () {
		// Delegate to the common execution logic after checking prerequisites
		if (this._isRefreshing || !this._isFeatureEnabled || !navigator.onLine) {
			Log.debug('Skipping automatic refresh trigger due to ongoing refresh, disabled feature, or offline state.')
			if (!navigator.onLine && !this._isOffline) { this._handleOffline() } // Sync state
			return
		}
		Log.info('Automatic Trigger fired.')
		this._executeRefreshProcess('Automatic') // Pass initiator type
	}

	/**
 * Handles the press event of the manual refresh button.
 */
	_Controller.prototype.handleRefreshButtonPress = function () {
		// Perform checks before initiating manual refresh
		if (this._isRefreshing) {
			MessageToast.show('Refresh already in progress.')
			Log.warning('Manual refresh requested but already refreshing.')
			return
		}
		if (!navigator.onLine) {
			MessageToast.show('Cannot refresh while offline.')
			Log.warning('Manual refresh requested but offline.')
			return
		}

		Log.info('Manual Refresh triggered by button press.')
		// Stop the automatic trigger immediately when manual starts.
		// It will be restarted in the finally block if appropriate.
		this._stopAutoRefreshTrigger()
		this._executeRefreshProcess('Manual') // Pass initiator type
	}

	// --- Refactored Core Refresh Logic ---
	/**
 * Executes the actual refresh process (called by manual or automatic trigger).
 * @param {string} sInitiator Debug info ("Manual" or "Automatic")
 */
	_Controller.prototype._executeRefreshProcess = function (sInitiator) {
		this._isRefreshing = true
		this._viewModel.setProperty('/isRefreshing', true)
		// View model binding now handles the "Refreshing..." text on the button

		// Stop the countdown timer display if it exists
		if (this._timerManager) {
			this._timerManager.stop()
		} else {
			// If timer doesn't exist (e.g., feature off but manual refresh pressed),
			// update text via view model directly if needed
			this._viewModel.setProperty('/countdownText', 'Refreshing...')
		}

		Log.info(`(${sInitiator}) Refresh process starting...`)

		AutoRefresh.checkDeltaChange()
			.then((result) => {
				Log.info(`(${sInitiator}) AutoRefresh.refresh() succeeded.`, result?.message || '')
				// MessageToast.show('Data refreshed successfully.')
			})
			.catch((oError) => {
				Log.error(`(${sInitiator}) AutoRefresh.refresh() failed.`, oError)
				sap.m.MessageToast.show('Refresh failed. Please try again.')
			})
			.finally(() => {
				this._isRefreshing = false
				this._viewModel.setProperty('/isRefreshing', false)

				// Check conditions *after* refresh attempt completes
				const isNowOnline = navigator.onLine
				// Re-check feature flag in case it changed somehow (unlikely but safe)
				this._isFeatureEnabled = this._configModel.getProperty('/General/AutoRefreshFeatureOn') === true
				this._viewModel.setProperty('/isFeatureEnabled', this._isFeatureEnabled) // Update view model just in case

				if (isNowOnline && this._isFeatureEnabled) {
					Log.info(`(${sInitiator}) Refresh process finished. Resetting and restarting timer/trigger.`)
					if (this._timerManager) {
						this._timerManager.reset()
						this._timerManager.start() // Restart countdown
					} else {
						// If timer didn't exist but feature is now ON, create it? Or handle text.
						this._viewModel.setProperty('/countdownText', 'Manual Refresh') // Set appropriate text
						Log.warning('(${sInitiator}) TimerManager instance missing after refresh, check logic if feature toggled during refresh.')
					}
					this._startAutoRefreshTrigger() // Restart automatic trigger interval
				} else if (isNowOnline && !this._isFeatureEnabled) {
					Log.info(`(${sInitiator}) Refresh process finished. Feature is disabled. Trigger/Timer remain stopped.`)
					this._viewModel.setProperty('/countdownText', 'Manual Refresh')
					if (this._timerManager) { // Clean up timer if feature got disabled
						this._timerManager.destroy()
						this._timerManager = null
					}
					this._stopAutoRefreshTrigger() // Ensure trigger is stopped
				} else { // Offline
					Log.warning(`(${sInitiator}) Refresh process finished, but now offline. Trigger/Timer remain stopped.`)
					if (!this._isOffline) {
						this._handleOffline()
					} else {
						this._viewModel.setProperty('/countdownText', 'Offline')
					}
					this._stopAutoRefreshTrigger() // Ensure trigger is stopped
				}
			})
	}

	_Controller.prototype.onMapButtonPress = function () {
		// eslint-disable-next-line fiori-custom/sap-no-navigator
		if (navigator.onLine === true) {
			this.getRouter().navTo('map', {
				layout: 'TwoColumnsMidExpanded',
				orderId: this._orderId,
				orderType: this._orderType
			})
		} else {
			MessageToast.show('Map functionality is not available in offline mode')
		}
	}

	_Controller.prototype.onDetailButtonPress = function () {
		this.getRouter().navTo('detail', {
			layout: 'TwoColumnsMidExpanded',
			orderId: this._orderId,
			orderType: this._orderType
		})
	}

	_Controller.prototype.onExit = function () {
		this.getRouter().detachRouteMatched(this._onRouteMatched, this)
		sap.ui.getCore().getEventBus().unsubscribe(EVENT_CHANNEL, 'dataLoaded', this._onDataLoaded, this)
		sap.ui.getCore().getEventBus().unsubscribe(EVENT_CHANNEL, 'deltaLoaded', this._onDeltaLoaded, this)
		sap.ui.getCore().getEventBus().unsubscribe(EVENT_CHANNEL, 'workOrderStarted', this._onWorkOrderStart, this)
	}

	return _Controller
})
