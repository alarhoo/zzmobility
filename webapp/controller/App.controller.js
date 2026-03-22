sap.ui.define([
	'bwwb/fiori/zzmobility/controller/BaseController',
	'bwwb/fiori/zzmobility/lib/Offline'
], function (BaseController, Offline) {

	const className = 'bwwb.fiori.zzmobility.controller.App'
	const _Controller = BaseController.extend(className, {
		constructor: function () {
			this._helperModel = null
			this._currentRouteName = null
			this._orderId = null
			this._orderType = null
			this._EVENT_CHANNEL = null
		}
	})

	_Controller.prototype.onInit = function () {
		this._EVENT_CHANNEL = 'bwwb.fiori.zzmobility'
		// helper model that is accessed globally
		this._helperModel = this.getOwnerComponent().getModel('helper')
		this._setCopyrightText()
		this._addOfflineListeners()

		this.getView().addStyleClass('data-loading')
		this.getView().addStyleClass(this.getOwnerComponent().getContentDensityClass())

		// subscribe to data loaded event
		sap.ui.getCore().getEventBus().subscribe(this._EVENT_CHANNEL, 'dataLoaded', this._onDataLoaded, this)
		this.getRouter().attachRouteMatched(this._onRouteMatched, this)
	}

	_Controller.prototype._onDataLoaded = function (sChannelId, sEventId, oData) {
		this.getView().removeStyleClass('data-loading')
	}

	_Controller.prototype._onRouteMatched = function (oEvent) {
		const { orderId, orderType } = oEvent.getParameter('arguments')

		// Save the current route name
		this._currentRouteName = oEvent.getParameter('name')
		this._orderId = orderId
		this._orderType = orderType

		this._helperModel.setProperty('/currentRoute', this._currentRouteName)
		this._helperModel.setProperty('/orderId', orderId)
		this._helperModel.setProperty('/orderType', orderType)

		this._updateUIElements()
	}

	_Controller.prototype.onStateChanged = function (oEvent) {
		const isNavigationArrow = oEvent.getParameter('isNavigationArrow')
		const layout = oEvent.getParameter('layout')

		this._updateUIElements()
		// Replace the URL with the new layout if a navigation arrow was used
		if (isNavigationArrow) {
			this.getRouter().navTo(this._currentRouteName, {
				layout: layout,
				orderId: this._orderId,
				orderType: this._orderType
			}, true)
		}
	}

	// Update the close/fullscreen buttons visibility
	_Controller.prototype._updateUIElements = async function () {
		const layoutModel = this.getOwnerComponent().getModel()
		const helper = await this.getOwnerComponent().getHelper()
		const currentUIState = helper.getCurrentUIState()
		layoutModel.setData(currentUIState)
	}

	// Add and remove CSS class to the body to change the look and feel of the UI
	_Controller.prototype._addOfflineListeners = function () {
		addEventListener('online', () => {
			$('body').removeClass('offline')
			this._helperModel.setProperty('/offline', false)
			// publish online event so that offline data can be synced
			sap.ui.getCore().getEventBus().publish(this._EVENT_CHANNEL, 'online', {})
		})

		addEventListener('offline', () => {
			$('body').addClass('offline')
			this._helperModel.setProperty('/offline', true)
			this._preserveAppDataInLocal()

			// if the current route is map, navigate to detail page
			if (this._currentRouteName === 'map') {
				this.getRouter().navTo('detail', {
					layout: 'TwoColumnsMidExpanded',
					orderId: this._orderId,
					orderType: this._orderType
				})
			}
		})
	}

	// Preserve current app data / status data in local storage
	// This is used while offline refresh
	_Controller.prototype._preserveAppDataInLocal = function () {
		const downloadedData = sap.ui.getCore().getModel('download').getData()
		const activityData = sap.ui.getCore().getModel('activity').getData()
		const offlineQueueData = sap.ui.getCore().getModel('offline').getData()
		const helperData = this.getOwnerComponent().getModel('helper').getData()
		Offline.saveAppData(downloadedData, activityData, offlineQueueData, helperData)
	}

	// Delete current app data / status data from local storage
	// When device is back to online, the data is removed
	_Controller.prototype._clearAppDataInLocal = async function () {
		Offline.clearOfflineQueue()
		Offline.deleteAppData()
	}

	// Set current year in the copyright text field
	_Controller.prototype._setCopyrightText = function () {
		const currentYear = new Date().getFullYear()
		const copyrightText = this.getText('Copyright', [currentYear])
		this._helperModel.setProperty('/copyrightText', copyrightText)
	}

	// hide busy indicator after first rendering
	_Controller.prototype.onAfterRendering = function () {
		$('#busyIndicator').css('display', 'none')
	}

	_Controller.prototype.onExit = function () {
		this.getRouter().detachRouteMatched(this._onRouteMatched, this)
	}

	return _Controller
})
