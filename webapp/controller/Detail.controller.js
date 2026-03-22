sap.ui.define([
	'bwwb/fiori/zzmobility/controller/BaseController',
	'bwwb/fiori/zzmobility/model/formatter',
	'bwwb/fiori/zzmobility/lib/Utils',
	'bwwb/fiori/zzmobility/lib/Workflow',
	'bwwb/fiori/zzmobility/lib/Logger',
	'sap/m/MessageBox',
	'sap/m/MessageToast',
	'sap/ui/core/ValueState'
], function (BaseController, formatter, Utils, Workflow, Logger, MessageBox, MessageToast, ValueState) {

	const className = 'bwwb.fiori.zzmobility.controller.Detail'
	const _Controller = BaseController.extend(className, {
		formatter: formatter,
		constructor: function () {
			this._orderId = null
			this._orderType = null
			this._downloadModel = null
			this._layoutControl = null
			this._bDataLoaded = null
			this._currentIndex = null
		}
	})

	_Controller.prototype.onInit = async function () {
		// constants
		const EVENT_CHANNEL = 'bwwb.fiori.zzmobility'
		this._downloadModel = this.getOwnerComponent().getModel('download')
		this._layoutControl = this.byId('idObjectPageLayout')

		this._initDeviceSelect()

		// subscribe to data loaded event
		sap.ui.getCore().getEventBus().subscribe(EVENT_CHANNEL, 'dataLoaded', this._onDataLoaded, this)

		this.getRouter().getRoute('map').attachPatternMatched(this._onWorkOrderMatched, this)
		this.getRouter().getRoute('detail').attachPatternMatched(this._onWorkOrderMatched, this)
	}

	// ---------------------------- HELPER FUNCTIONS ---------------------------- //
	// Listen to data loaded event from event bus and update details UI after data loaded
	_Controller.prototype._onDataLoaded = function (sChannelId, sEventId, oData) {
		this._bDataLoaded = true
		this._fetchOrderDetails()
	}

	// Select current order id and order type to access globally
	_Controller.prototype._onWorkOrderMatched = async function (oEvent) {
		const { orderId, orderType } = oEvent.getParameter('arguments')

		this._orderId = orderId
		this._orderType = orderType

		this._fetchOrderDetails()
	}

	// populate the entire detail view for the selected order
	_Controller.prototype._fetchOrderDetails = function () {
		try {
			this._layoutControl.setBusy(true)
			Logger.info(this._bDataLoaded, this._orderId)
			if (!this._bDataLoaded || !this._orderId) {
				return // Data not yet available
			}

			// get the operational data for the selected Orderid
			const aWoOperations = this._downloadModel.getProperty('/WoOperationSet')
			// const oOperationDetails = aWoOperations.find(item => item.Orderid === this._orderId)
			this._currentIndex = aWoOperations.findIndex(item => item.Orderid === this._orderId)
			Logger.info('Selected Operation Data', aWoOperations[this._currentIndex])

			if (!aWoOperations[this._currentIndex]) {
				MessageBox.error('No Operations data available!')
				return
			}

			this.getView().bindElement({
				path: '/WoOperationSet/' + this._currentIndex,
				model: 'download'
			})
			this._addWorkflowState()

		} catch (oError) {
			MessageToast.show('Error while binding', oError)
			throw new Error(oError)
		} finally {
			this._layoutControl.setBusy(false)
		}
	}

	_Controller.prototype._addWorkflowState = function () {
		const ZMobWorkflowState = this._downloadModel.getProperty(`/WoOperationSet/${this._currentIndex}/ZMobWorkflowState`)
		if (!ZMobWorkflowState) {
			this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/ZMobWorkflowState`, {
				editableFields: false,
				buttons: {
					startVisible: true,
					startEnabled: true,
					holdVisible: false,
					holdEnabled: false,
					onsiteVisible: false,
					onsiteEnabled: false,
					saveVisible: true,
					saveEnabled: false,
					completeVisible: true,
					completeEnabled: false,
					compZMobWorkflowStateleteEnabled: false
				},
				inProgress: false,
				onHold: false,
				onOnsite: false,
				onSaved: false,
				isCompleted: false
			})
		}
	}

	// ---------------------------- EVENT HANDLERS ---------------------------- //

	// Show detail view in full screen
	_Controller.prototype.handleFullScreen = function () {
		this.getRouter().navTo('detail', {
			layout: 'MidColumnFullScreen',
			orderType: this._orderType,
			orderId: this._orderId
		})
	}

	// Show detail view in two columns along with master view
	_Controller.prototype.handleExitFullScreen = function () {
		this.getRouter().navTo('detail', {
			layout: 'TwoColumnsMidExpanded',
			orderType: this._orderType,
			orderId: this._orderId
		})
	}

	// Close detail view
	_Controller.prototype.handleClose = function () {
		this.getRouter().navTo('master')
	}

	// Open native phone app with selected phone number
	_Controller.prototype.handlePhonePress = function (evt) {
		const text = evt.getSource().getText()
		sap.m.URLHelper.triggerTel(text)
	}

	// Open native apps on different devices
	_Controller.prototype.onAddressObjectStatusPress = function (oEvent) {
		const sAddress = oEvent.getSource().data('fullAddress')
		const sEncodedAddress = encodeURIComponent(sAddress)
		// eslint-disable-next-line fiori-custom/sap-no-localstorage
		const sPreferredDevice = localStorage.getItem('preferredDevice')
		let sTargetDevice = ''

		if (sPreferredDevice) {
			sTargetDevice = sPreferredDevice
		} else {
			// eslint-disable-next-line fiori-custom/sap-no-navigator
			const userAgent = navigator.userAgent || navigator.vendor || window.opera
			const isIPad = /iPad/.test(userAgent) && !window.MSStream
			const isAndroid = /android/i.test(userAgent)
			const isWindowsPhone = /windows phone/i.test(userAgent)

			if (isIPad) {
				sTargetDevice = 'ios'
			} else if (isAndroid) {
				sTargetDevice = 'android'
			} else if (isWindowsPhone) {
				sTargetDevice = 'windowsphone'
			} else {
				sTargetDevice = 'other'
			}
		}

		if (sTargetDevice === 'ios'){
			window.open(`https://maps.apple.com/?saddr=Current%20Location&daddr=${sEncodedAddress}`, '_blank')
			// sap.m.URLHelper.redirect(`https://maps.apple.com/?saddr=Current%20Location&daddr=${sAddress}`, true)
		} else if (sTargetDevice === 'android'){
			window.open(`https://maps.google.com/?saddr=Your%20location&daddr=${sEncodedAddress}`, '_blank')
			// sap.m.URLHelper.redirect(`https://maps.google.com/?saddr=Current%20Location&daddr=${sAddress}`, true)
		} else if (sTargetDevice === 'windowsphone') {
			window.open(`bingmaps:?rtp=~adr.${sEncodedAddress}`, '_blank')
			// sap.m.URLHelper.redirect(`bingmaps:?rtp=~adr.${sEncodedAddress}`, true)
		} else {
			this._layoutControl.setSelectedSection(this.byId('idMapSection'))
		}
	}

	_Controller.prototype._initDeviceSelect = function (oEvent) {
		// Initialize the dropdown with device options
		const oDeviceSelect = this.byId('deviceSelect')
		const aDeviceOptions = [
			{ key: 'ios', text: 'Apple Maps' },
			{ key: 'android', text: 'Google Maps' },
			{ key: 'windowsphone', text: 'Bing Maps' },
			{ key: 'other', text: 'In-app Map' }
		]
		const oModel = new sap.ui.model.json.JSONModel({ devices: aDeviceOptions })
		oDeviceSelect.setModel(oModel, 'devices')
		// eslint-disable-next-line fiori-custom/sap-no-localstorage
		oDeviceSelect.setSelectedKey(localStorage.getItem('preferredDevice') || 'other')
	}

	_Controller.prototype.onDeviceChange = function (oEvent) {
		const sSelectedDevice = oEvent.getParameter('selectedItem').getKey()
		// eslint-disable-next-line fiori-custom/sap-no-localstorage
		localStorage.setItem('preferredDevice', sSelectedDevice)
	}

	// Validate meter number
	_Controller.prototype.onMeterNumberInputChange = function (oEvent) {
		const oSource = oEvent.getSource()
		const sValue = oSource.getValue()
		const sMaxLength = oSource.getMaxLength()

		if (sValue === '') {
			oSource.setValueState(ValueState.Error)
			oSource.setValueStateText(this.getText('Error.MeterNumberRequired'))
		} else if (isNaN(sValue)) {
			oSource.setValueState(ValueState.Error)
			oSource.setValueStateText(this.getText('Error.MeterNumberNaN'))
		} else if (sValue === '0') {
			oSource.setValueState(ValueState.Error)
			oSource.setValueStateText(this.getText('Error.MeterNumberInvalid'))
		} else if (sValue.length > sMaxLength) {
			oSource.setValueState(ValueState.Warning)
			oSource.setValueStateText(this.getText('Error.MeterNumberExceedLength', [sMaxLength]))
		} else {
			oSource.setValueState(ValueState.None)
		}
	}

	// Validate meter readings
	_Controller.prototype.onMeterReadInputChange = function (oEvent) {
		const oSource = oEvent.getSource()
		const sValue = oSource.getValue()

		// Check for empty value, NaN, and zero
		if (sValue === '' || isNaN(sValue) || sValue === '0') {
			oSource.setValueState(this.formatter.checkMeterReading('', oSource.getValue()))
			oSource.setValueStateText(this.formatter.getMeterReadingErrorMessage('', oSource.getValue()))
			return
		}
	}

	// Update Old and New meter values based 'Service Requested' selection
	_Controller.prototype.onServiceRequestedSelectChange = function (oEvent) {
		const sServiceRequested = oEvent.getSource().getSelectedKey()

		const aMeterReadingSet = this._downloadModel.getProperty('/MeterReadingSet')
		const aSelectedMeterRead = aMeterReadingSet.find(obj => obj.Auart === this._orderType && obj.Ilart === sServiceRequested)

		this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/ZMobOldMeter`, aSelectedMeterRead?.Omet === 'X')
		this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/ZMobNewMeter`, aSelectedMeterRead?.Nmet === 'X')
	}

	// Update 'User Status' value as OData expects i.e. values separated by spaces.
	_Controller.prototype.onUStatusSelectionFinish = function (oEvent) {
		const aSelectedItems = oEvent.getSource().getSelectedKeys()
		const sUpdatedStatus = aSelectedItems.join(' ')
		this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/UserStatus`, sUpdatedStatus.trim())
	}

	// Set 'PartyAtHome' flag as OData expects
	_Controller.prototype.onPartySwitchChange = function (oEvent) {
		const bState = oEvent.getSource().getState()

		if (bState) {
			this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/Zzoprtyhome`, 'X')
		} else {
			this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/Zzoprtyhome`, '')
		}
	}

	// Set 'MeterRegistering' flag as OData expects
	_Controller.prototype.onMeterSwitchChange = function (oEvent) {
		const bState = oEvent.getSource().getState()
		if (bState) {
			this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/Zzometerreg`, 'X')
		} else {
			this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/Zzometerreg`, '')
		}
	}

	// Check for file upload status
	_Controller.prototype.handleUploadComplete = function (oEvent) {
		const sResponse = oEvent.getParameter('response')

		if (sResponse) {
			let sMsg = ''
			const m = /^\[(\d\d\d)\]:(.*)$/.exec(sResponse)
			if (m[1] == '200') {
				sMsg = 'Return Code: ' + m[1] + '\n' + m[2] + '(Upload Success)'
				oEvent.getSource().setValue('')
			} else {
				sMsg = 'Return Code: ' + m[1] + '\n' + m[2] + '(Upload Error)'
			}

			MessageToast.show(sMsg)
		}
	}

	// Set attachment data as OData expects
	_Controller.prototype.handleUploadValueChange = async function (oEvent) {
		const sAttachmentName = oEvent.getParameter('newValue')
		const oFile = oEvent.getParameter('files')[0]
		const oCompressedImage = await Utils.compressImage(oFile, 20)
		const sImageString = oCompressedImage.replace(/^data:image\/(png|jpeg);base64,/, '')

		this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/Imagestring`, sImageString)
		this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/Slug`, `${this._orderId}-${sAttachmentName}`)

		const oImageControl = this.byId('idUploadedImage')
		oImageControl.setSrc(oCompressedImage)

		const oClearButton = this.byId('idClearButton')
		oClearButton.setVisible(true)

		MessageToast.show(`${sAttachmentName} selected`)

		// during the save process, no validation is performed
		// this.getView().setBusy(true)
		sap.ui.core.BusyIndicator.show()
		const oPayload = this._preparePayload()
		const oWorkObject = this.getView().getBindingContext('download').getObject()
		await Workflow.save(oWorkObject, oPayload)
		// this.getView().setBusy(false)
		sap.ui.core.BusyIndicator.hide()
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

	// Check for file type of uploaded file
	_Controller.prototype.handleUploadTypeMissmatch = function (oEvent) {
		const aFileTypes = oEvent.getSource().getFileType()
		jQuery.each(aFileTypes, function (key, value) {aFileTypes[key] = '*.' +  value})
		const sSupportedFileTypes = aFileTypes.join(', ')
		MessageToast.show('The file type *.' + oEvent.getParameter('fileType') + ' is not supported. Choose one of the following types: ' + sSupportedFileTypes)
	}

	// Remove attachment
	_Controller.prototype.onAttchClearButtonPress = function (oEvent) {
		oEvent.getSource().setVisible(false)
		const oFileUploader = this.byId('fileUploader')
		const oImageControl = this.byId('idUploadedImage')

		oFileUploader.clear()
		oImageControl.setSrc('')

		this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/Imagestring`, '')
		this._downloadModel.setProperty(`/WoOperationSet/${this._currentIndex}/Slug`, '')

		MessageToast.show('Attachment cleared')
	}

	_Controller.prototype.onExit = function () {
		this.getRouter().getRoute('map').detachPatternMatched(this._onWorkOrderMatched, this)
		this.getRouter().getRoute('detail').detachPatternMatched(this._onWorkOrderMatched, this)
	}

	return _Controller
})
