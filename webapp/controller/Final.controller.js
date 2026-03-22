sap.ui.define([
	'bwwb/fiori/zzmobility/controller/BaseController',
	'sap/ui/model/json/JSONModel'
], function (BaseController, JSONModel) {

	const CLASS_NAME = 'bwwb.fiori.zzmobility.controller.Final'

	const _Controller = BaseController.extend(CLASS_NAME, {
		constructor: function () {
			this._orderId = null
			this._orderType = null
			this._bDataLoaded = false
			this._pageModel = null
			this._WoOperationSet = null
		}
	})

	_Controller.prototype.onInit = function () {
		// Initialize the model here
		this._pageModel = new JSONModel({
			text: '',
			icon: ''
		})
		this.getView().setModel(this._pageModel, 'page')
		this._pageModel.setProperty('/Text', '')
		this._pageModel.setProperty('/Icon', '')

		// Subscribe to data loaded events
		const EVENT_CHANNEL = 'bwwb.fiori.zzmobility'
		sap.ui.getCore().getEventBus().subscribe(EVENT_CHANNEL, 'dataLoaded', this._onDataLoaded, this)

		// Attach route match handlers
		const oRouter = this.getRouter()
		oRouter.getRoute('complete').attachPatternMatched(this._onWorkOrderMatched, this)
		oRouter.getRoute('delete').attachPatternMatched(this._onWorkOrderMatched, this)
	}

	// Listen to data loaded event and update UI after data is loaded
	_Controller.prototype._onDataLoaded = function (sChannelId, sEventId, oData) {
		this._bDataLoaded = true
		this._WoOperationSet = sap.ui.getCore().getModel('download').getProperty('/WoOperationSet')

		// If there was a route match event before data was loaded, process it now
		if (this._orderId) {
			this._processOrder()
		}
	}

	// Handle work order matching and defer processing until data is loaded
	_Controller.prototype._onWorkOrderMatched = function (oEvent) {
		const { orderId, orderType } = oEvent.getParameter('arguments')
		this._orderId = orderId
		this._orderType = orderType
		this._WoOperationSet = sap.ui.getCore().getModel('download').getProperty('/WoOperationSet')

		if (this._WoOperationSet) {
			// If data is already loaded, process the order immediately
			this._processOrder()
		}
	}

	// Process the order: Navigate or update status
	_Controller.prototype._processOrder = function () {
		if (this._isOrderActive(this._orderId)) {
			// Navigate to detail page if the order is active
			this._navigateToDetailPage(this._orderId)
		} else {
			// Otherwise, check if the order is completed or deleted
			this._checkCompleteOrDelete(this._orderId)
		}
	}

	// Check if the order is active
	_Controller.prototype._isOrderActive = function (orderId) {
		return this._WoOperationSet.some(operation => operation.Orderid === orderId && operation.ZMobActive)
	}

	// Navigate to the detail page
	_Controller.prototype._navigateToDetailPage = function (orderId) {
		this.getRouter().navTo('detail', {
			layout: 'TwoColumnsMidExpanded',
			orderId: this._orderId,
			orderType: this._orderType
		})
	}

	// Check if the order is completed or deleted
	_Controller.prototype._checkCompleteOrDelete = function (orderId) {
		let message = ''
		let icon = ''

		if (this._isOrderCompletedInWoOperationSet(orderId)) {
			message = `Order Number ${orderId} has been processed.`
			icon = 'sap-icon://accept'
		} else if (this._isOrderNotActiveInWoOperationSet(orderId)) {
			message = `Order Number ${orderId} has been reassigned or removed from backoffice.`
			icon = 'sap-icon://delete'
		} else {
			message = `Order Number ${orderId} has either never been assigned or may not exist.`
			icon = 'sap-icon://error'
		}

		this._pageModel.setProperty('/Text', message)
		this._pageModel.setProperty('/Icon', icon)
	}

	// Check if the order is completed in the WoOperationSet
	_Controller.prototype._isOrderCompletedInWoOperationSet = function (orderId) {
		const deletedOrders = sap.ui.getCore().getModel('download').getProperty('/ZMObDeletedOrders')
		return deletedOrders.some(operation => operation.Orderid === orderId && operation.ZMobWorkflowState.isCompleted)
	}

	// Check if the order is inactive in the WoOperationSet
	_Controller.prototype._isOrderNotActiveInWoOperationSet = function (orderId) {
		return this._WoOperationSet.some(operation => operation.Orderid === orderId && !operation.ZMobActive)
	}

	return _Controller
})
