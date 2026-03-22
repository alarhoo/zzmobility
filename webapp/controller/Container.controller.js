sap.ui.define([
	'bwwb/fiori/zzmobility/controller/BaseController',
	'bwwb/fiori/zzmobility/lib/Utils',
	'bwwb/fiori/zzmobility/lib/Workflow',
	'sap/ui/core/Fragment',
	'sap/m/MessageBox',
	'sap/m/MessageToast'
], function (BaseController, Utils, Workflow, Fragment, MessageBox, MessageToast) {

	const className = 'bwwb.fiori.zzmobility.controller.Container'
	const _Controller = BaseController.extend(className, {
		constructor: function () {
			this._downloadModel = null
			this._helperModel = null
			this._profileDialog = null
			this._aboutDialog = null
			this._offlinePopover = null
			this._errorPopover = null
			this._activityPopover = null
			this._truckDialog = null
			this._orderId = null
			this._orderType = null
			this._currentIndex = null
			this._currentRouteName = null
			this._bDataLoaded = null
			this._EVENT_CHANNEL = null
		}
	})

	_Controller.prototype.onInit = async function () {
		// constants
		this._EVENT_CHANNEL = 'bwwb.fiori.zzmobility'
		this._downloadModel = this.getOwnerComponent().getModel('download')
		this._helperModel = this.getOwnerComponent().getModel('helper')

		Workflow.initWorkflowState()
		this._preloadFragments()

		// subscribe to data loaded event
		sap.ui.getCore().getEventBus().subscribe(this._EVENT_CHANNEL, 'dataLoaded', this._onDataLoaded, this)

		this.getRouter().getRoute('detail').attachPatternMatched(this._onRouteMatched, this)
		this.getRouter().getRoute('map').attachPatternMatched(this._onRouteMatched, this)
		this.getRouter().getRoute('complete').attachPatternMatched(this._onRouteMatched, this)
	}

	_Controller.prototype._preloadFragments = async function () {
		// create popover
		const view = this.getView()
		// create dialog via fragment factory
		this._offlinePopover = await Fragment.load({
			id: view.getId(),
			name: 'bwwb.fiori.zzmobility.fragment.OfflineQueue',
			controller: this
		})
		// connect dialog to view (models, lifecycle)
		view.addDependent(this._offlinePopover)

		this._activityPopover = await Fragment.load({
			id: view.getId(),
			name: 'bwwb.fiori.zzmobility.fragment.ActivityLog',
			controller: this
		})
		view.addDependent(this._activityPopover)

		this._errorPopover = await Fragment.load({
			id: view.getId(),
			name: 'bwwb.fiori.zzmobility.fragment.ErrorListQueue',
			controller: this
		})
		view.addDependent(this._errorPopover)

		this._truckDialog = await Fragment.load({
			id: view.getId(),
			name: 'bwwb.fiori.zzmobility.fragment.TruckDialog',
			controller: this
		})
		view.addDependent(this._truckDialog)

		this._aboutDialog = await Fragment.load({
			id: view.getId(),
			name: 'bwwb.fiori.zzmobility.fragment.AboutDialog',
			controller: this
		})
		view.addDependent(this._aboutDialog)

		this._profileDialog = await Fragment.load({
			id: view.getId(),
			name: 'bwwb.fiori.zzmobility.fragment.ProfileDialog',
			controller: this
		})
		view.addDependent(this._profileDialog)
	}

	_Controller.prototype._onDataLoaded = function (sChannelId, sEventId, oData) {
		this._bDataLoaded = true
		this._bindElement()
		this.handleTruckDetailsButtonPress()
	}

	_Controller.prototype._bindElement = function () {
		if (!this._bDataLoaded || !this._orderId) {
			return
		}

		// get the operational data for the selected Orderid
		const aWoOperations = this._downloadModel.getProperty('/WoOperationSet')
		this._currentIndex = aWoOperations.findIndex(item => item.Orderid === this._orderId)
		this._downloadModel.setProperty('/CurrentIndex', this._currentIndex)

		if (this._currentRouteName !== 'complete' && !aWoOperations[this._currentIndex]) {
			MessageBox.error('No Operations data available!')
			return
		}

		this.getView().bindElement({
			path: '/WoOperationSet/' + this._currentIndex,
			model: 'download'
		})
	}

	_Controller.prototype._onRouteMatched = function (oEvent) {
		const { orderId, orderType } = oEvent.getParameter('arguments')
		this._currentRouteName = oEvent.getParameter('name')

		if (!orderId || !orderType) {
			MessageBox.error(this.getText('Error.OrderDetailsMissing'))
			return
		}

		this._helperModel.setProperty('/orderId', orderId)
		this._helperModel.setProperty('/orderType', orderType)

		this._orderId = this._helperModel.getProperty('/orderId')
		this._orderType = this._helperModel.getProperty('/orderType')

		this._bindElement()
	}

	_Controller.prototype.onMenuAction = function (oEvent) {
		const oItem = oEvent.getParameter('item')
		const sSelectedMenu = oItem.getKey()
		if (sSelectedMenu === 'profile') {
			this._openProfileDialog()
		} else if (sSelectedMenu === 'about') {
			this._openAboutDialog()
		} else if (sSelectedMenu === 'feedback') {
			Utils.sendFeedback()
		} else if (sSelectedMenu === 'report') {
			Utils.reportIssue()
		} else if (sSelectedMenu === 'logout') {
			Utils.logout()
		}
	}

	_Controller.prototype._openAboutDialog = function () {
		this._aboutDialog.open()
	}

	_Controller.prototype.handleCloseAboutDialog = function () {
		this._aboutDialog.close()
	}

	_Controller.prototype._openProfileDialog = function () {
		this._profileDialog.open()
	}

	_Controller.prototype.handleCloseProfileDialog = function () {
		this._profileDialog.close()
	}

	_Controller.prototype.onOfflineQueueButtonPress = function (evt) {
		this._offlinePopover.openBy(evt.getSource())
	}

	_Controller.prototype.onErroredQueueButtonPress = function (evt) {
		this._errorPopover.openBy(evt.getSource())
	}

	_Controller.prototype.handleActivityLogButtonPress = function (evt) {
		this._activityPopover.openBy(evt.getSource())
	}

	_Controller.prototype.handleTruckDetailsButtonPress = function () {
		this._truckDialog.open()
	}

	_Controller.prototype.confirmTruckSelection = function (oEvent) {
		const truckComboBox = this.getView().byId('idTruckSetComboBox')
		const selectedKey = truckComboBox.getSelectedKey()

		if (!selectedKey) {
			truckComboBox.setValueState('Error')
			truckComboBox.setValueStateText(this.getText('SelectTruck'))
		} else {
			this.getView().byId('idTruckButton').setText(selectedKey)
			truckComboBox.setValueState('None')
			this._truckDialog.close()
		}
	}

	_Controller.prototype.onStartPress = function (oEvent) {
		Workflow.start()
		// publish an event about work start to update the list icon in Master view
		sap.ui.getCore().getEventBus().publish(this._EVENT_CHANNEL, 'workOrderStarted', {})
	}

	_Controller.prototype.onHoldPress = function (oEvent) {
		const workObject = this.getView().getBindingContext('download').getObject()
		Workflow.hold(workObject)
	}

	_Controller.prototype.onOnsitePress = function (oEvent) {
		const workObject = this.getView().getBindingContext('download').getObject()
		Workflow.onsite(workObject)
	}

	_Controller.prototype.onSavePress = async function (oEvent) {
		// during the save process, no validation is performed
		// this.getView().setBusy(true)
		sap.ui.core.BusyIndicator.show()
		const oPayload = this._preparePayload()
		const oWorkObject = this.getView().getBindingContext('download').getObject()
		await Workflow.save(oWorkObject, oPayload)
		// this.getView().setBusy(false)
		sap.ui.core.BusyIndicator.hide()
	}

	_Controller.prototype.onCompletePress = async function () {
		try {
			if (!this._validateMeterRead()) {
				MessageToast.show(this.getText('INVALID_METER_READING'))
				return
			}

			if (!this._validateMeterStatus()) {
				MessageToast.show(this.getText('INVALID_METER_STATUS'))
				return
			}

			const truckNumber = this._validateTruckNumber()
			if (!truckNumber) {return}

			const oPayload = this._preparePayload()
			oPayload.WorkCenter = truckNumber
			oPayload.FinalConfirmation = 'X'

			const oWorkObject = this.getView().getBindingContext('download').getObject()
			await Workflow.complete(oWorkObject, oPayload)

			this.getRouter().navTo('complete', {
				layout: 'TwoColumnsMidExpanded',
				orderType: this._orderType,
				orderId: this._orderId
			})

		} catch (oError) {
			MessageToast.show(oError.message)
		}
	}

	_Controller.prototype._validateTruckNumber = function () {
		const truckComboBox = this.getView().byId('idTruckSetComboBox')
		const truckNumber = truckComboBox.getSelectedKey()
		if (!truckNumber) {
			MessageBox.error(this.getText('SELECT_TRUCK'), {
				onClose: () => {
					this.handleTruckDetailsButtonPress()
				}
			})
		}
		return truckNumber
	}

	_Controller.prototype._preparePayload = function () {
		/* ------------ PAYLOAD FIELDS DESCRIPTION ------------ */
		// FinalConfirmation = Flag to decide whether to save ('') or complete ('X')
		// WorkActual = Actual Work Done (in hours)
		// Acttype = Service Requested
		// Zzoprtyhome = Party At Home
		// Zzometerreg = Meter Registering

		// Zzomtrno = Old Meter Number
		// Zzoreadng = Old Meter Read
		// Zzoreaddat = Old Meter Read Date

		// Zznmtrno = New Meter Number
		// Zznreadng = New Meter Read
		// Zznreaddat = New Meter Read Date

		// Zzomatnr = Old Material Number
		// Zznmatnr = New Material Number

		// Systcond = Meter Status
		// UserStatus = User Status
		// WorkCenter = Truck Number
		// Imagestring = Attachment in string

		const oWoOperationSet = this._downloadModel.getProperty(`/WoOperationSet/${this._currentIndex}`)
		const { Orderid, OrderType, Activity, Acttype, Systcond, Priority, UserStatus, WorkCenter } = oWoOperationSet
		const { Zzoprtyhome, Zzometerreg, Zzomatnr } = oWoOperationSet
		// Old meter data
		const { Zzomtrno, Zzoreadng } = oWoOperationSet
		// New meter data
		const { Zznmtrno, Zznreadng } = oWoOperationSet

		const oPayload = {
			Orderid,
			OrderType,
			Activity,
			Acttype,
			Systcond,
			Priority,
			UserStatus,
			WorkCenter,
			Zzoprtyhome,
			Zzometerreg,
			Zzomatnr,
			Zzomtrno,
			Zzoreadng,
			Zznmtrno,
			Zznreadng
		}

		// populate comments, if additional comment is entered
		const sAdditionalComments = this._downloadModel.getProperty(`/WoOperationSet/${this._currentIndex}/ZMobAdditionalComments`)
		if (sAdditionalComments) {
			oPayload.OrderLTextSet = this._constructCommentsForSAP(sAdditionalComments)
		}

		// populate attachments, if new image is selected
		const { Imagestring, Slug } = oWoOperationSet
		if (Imagestring) {
			oPayload.Imagestring = Imagestring
			oPayload.Slug = Slug
		}

		return oPayload
	}

	_Controller.prototype._validateMeterStatus = function () {
		const sCurrentMeterStatus = this._downloadModel.getProperty(`/WoOperationSet/${this._currentIndex}/Systcond`)
		const sUserStatus = this._downloadModel.getProperty(`/WoOperationSet/${this._currentIndex}/UserStatus`)
		if (sUserStatus === 'WDNA') {
			return true
		} else if (sCurrentMeterStatus === '-' || sCurrentMeterStatus === '') {
			return false
		}
		return true
	}

	_Controller.prototype._validateMeterRead = function () {
		const oWoOperationSet = this._downloadModel.getProperty(`/WoOperationSet/${this._currentIndex}`)
		const { Acttype } = oWoOperationSet

		const sCurrentRead = this._downloadModel.getProperty(`/WoOperationSet/${this._currentIndex}/Zzoreadng`)
		const sPreviousRead = this._downloadModel.getProperty(`/WoOperationSet/${this._currentIndex}/OldMeterRead`)
		const sUserStatus = this._downloadModel.getProperty(`/WoOperationSet/${this._currentIndex}/UserStatus`)

		// eslint-disable-next-line max-len
		const actTypeList = ['210', '211', '212', '213', '220', '221', '224', '236', '237', '240', '242', '243', '245', '247', '249', '250', '251', '252', '253', '256', '258', '261', '263', '264']

		if (sUserStatus === 'WDNA') {
			return true
		}

		if (actTypeList.includes(Acttype) && !(sCurrentRead === '' || isNaN(sCurrentRead))) {
			return true
		}

		if (!actTypeList.includes(Acttype) && !(sCurrentRead === '' || isNaN(sCurrentRead)) && (parseInt(sPreviousRead, 10) <= parseInt(sCurrentRead, 10))) {
			return true
		}

		return false
	}

	// Construct comments for SAP
	_Controller.prototype._constructCommentsForSAP = function (longText) {
		const data = []
		const chunkSize = 131

		// Split the long text into chunks of 131 characters
		const chunks = longText.match(new RegExp(`.{1,${chunkSize}}`, 'g'))

		chunks.forEach((chunk, index) => {
			const format = index === 0 ? '*' : ''
			data.push({
				Format: format,
				Orderid: this._orderId,
				Text: chunk
			})
		})

		return data
	}

	_Controller.prototype.onExit = function () {
		sap.ui.getCore().getEventBus().unsubscribe(this._EVENT_CHANNEL, 'dataLoaded', this._onDataLoaded, this)
		this.getRouter().getRoute('detail').detachPatternMatched(this._onRouteMatched, this)
		this.getRouter().getRoute('map').detachPatternMatched(this._onRouteMatched, this)
		this.getRouter().getRoute('complete').detachPatternMatched(this._onRouteMatched, this)
	}

	return _Controller
})
