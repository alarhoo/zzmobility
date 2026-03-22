sap.ui.define([
	'sap/ui/core/UIComponent',
	'bwwb/fiori/zzmobility/model/models',
	'sap/f/FlexibleColumnLayoutSemanticHelper',
	'bwwb/fiori/zzmobility/lib/DownloadOrders',
	'bwwb/fiori/zzmobility/lib/Utils',
	'bwwb/fiori/zzmobility/lib/Offline',
	'bwwb/fiori/zzmobility/lib/Logger',
	'bwwb/fiori/zzmobility/js/dom-to-image.min'
], function (UIComponent, models, FlexibleColumnLayoutSemanticHelper, DownloadOrders, Utils, Offline, Logger, domtoimage) {

	return UIComponent.extend('bwwb.fiori.zzmobility.Component', {
		metadata: {
			manifest: 'json'
		},

		init: async function () {
			// constants
			this._EVENT_CHANNEL = 'bwwb.fiori.zzmobility'

			// call the base component's init function
			UIComponent.prototype.init.apply(this, arguments)

			// Set models to the core so it's globally accessible
			const mainModel = this.getModel('main')
			this._downloadModel = this.getModel('download')
			this._activityModel = this.getModel('activity')
			this._offlineModel = this.getModel('offline')
			this._helperModel = this.getModel('helper')
			this._configModel = this.getModel('config')

			sap.ui.getCore().setModel(mainModel, 'main')
			sap.ui.getCore().setModel(this._downloadModel, 'download')
			sap.ui.getCore().setModel(this._activityModel, 'activity')
			sap.ui.getCore().setModel(this._offlineModel, 'offline')
			sap.ui.getCore().setModel(this._configModel, 'config')

			// create a model for layout
			this._layoutModel = new sap.ui.model.json.JSONModel()
			this.setModel(this._layoutModel)
			// set the device model
			this.setModel(models.createDeviceModel(), 'device')

			// enable routing
			this._router = this.getRouter()
			this._router.attachBeforeRouteMatched(this._onBeforeRouteMatched, this)
			this._router.initialize()

			mainModel.attachMetadataFailed(this._onMetadataFailed, this)
			mainModel.attachRequestSent(this._onRequestSent, this)
			mainModel.attachRequestCompleted(this._onRequestCompleted, this)
			mainModel.attachRequestFailed(this._onRequestFailed, this)

			await this._downloadAllEntityData()

			// initialize offline feature
			const isOfflineInitialized = Offline.init()
			if (!isOfflineInitialized) {
				sap.m.MessageBox.error('Offline initialization failed!')
			}
		},

		_downloadAllEntityData: async function () {
			// eslint-disable-next-line fiori-custom/sap-no-navigator
			if (!navigator.onLine) {
				this._bindModelsFromLocalStorage()
				return
			}

			const aEntitySets = [
				'OrderListSet',
				'WoOperationSet',
				'PmactivityTypeSet',
				'Floc_LtextSet',
				'OrderLTextSet',
				'UStatusSet',
				'SystCondSet',
				'PrioritySet',
				'TruckSet',
				// 'ConfigSet',
				'MeterReadingSet',
				'AdditionalMeterSet'
			]

			const oAllEntitiesData = await DownloadOrders.downloadEntities(aEntitySets)
			Logger.log('Entity data downloaded successfully.')
			Logger.log(oAllEntitiesData)
			Logger.log('Delta tokens:')
			Logger.log(oAllEntitiesData['DeltaTokens'])

			if (oAllEntitiesData.WoOperationSet.length === 0) {
				sap.m.MessageBox.error('No orders assigned.', {
					onClose: () => {
						parent.location.hash = 'Shell-home'
					}
				})
				return
			}

			if (oAllEntitiesData.WoOperationSet?.error) {
				sap.m.MessageBox.error('Error in orders.', {
					onClose: () => {
						parent.location.hash = 'Shell-home'
					}
				})
				return
			}

			this._downloadModel.setData(oAllEntitiesData)

			const oUserInfo = await Utils.getUserInfo()
			this._downloadModel.setProperty('/UserInfo', oUserInfo)

			// Publish an event when data is loaded
			// This is required as we download all the data here at component and this will not be availbale in other pages
			// The master and detail pages subscribe to this event in order to fetch data and update detail UI accordingly
			sap.ui.getCore().getEventBus().publish(this._EVENT_CHANNEL, 'dataLoaded', oAllEntitiesData)
		},

		_onBeforeRouteMatched: function (oEvent) {
			let sLayout = oEvent.getParameters().arguments.layout

			// If there is no layout parameter, set a default layout (normally OneColumn)
			if (!sLayout) {
				sLayout = sap.f.LayoutType.OneColumn
			}

			this._layoutModel.setProperty('/layout', sLayout)
		},

		_bindModelsFromLocalStorage: function () {
			const {
				downloadedData,
				activityData,
				offlineQueueData,
				helperData
			} = Offline.getAppData()
			this._downloadModel.setData(downloadedData)
			this._activityModel.setData(activityData)
			this._offlineModel.setData(offlineQueueData)
			this._helperModel.setData(helperData)
		},

		getContentDensityClass: function () {
			return sap.ui.Device.support.touch ? 'sapUiSizeCozy' : 'sapUiSizeCompact'
		},

		// Flexible Column Layout API
		getHelper: function () {
			return this.getFcl().then(function (oFCL) {
				const settings = {
					defaultTwoColumnLayoutType: sap.f.LayoutType.TwoColumnsMidExpanded,
					defaultThreeColumnLayoutType: sap.f.LayoutType.ThreeColumnsMidExpanded,
					initialColumnsCount: 2,
					maxColumnsCount: 2
				}
				return FlexibleColumnLayoutSemanticHelper.getInstanceFor(oFCL, settings)
			})
		},

		getFcl: function () {
			return new Promise(
				function (resolve, reject) {
					const oFCL = this.getRootControl().byId('flexibleColumnLayout')
					if (!oFCL) {
						this.getRootControl().attachAfterInit(function (oEvent) {
							resolve(oEvent.getSource().byId('flexibleColumnLayout'))
						}, this)
						return
					}
					resolve(oFCL)
				}.bind(this)
			)
		},

		// Event Listeners for the main model
		_onMetadataFailed: function (oEvent) {
			const oError = oEvent.getParameter('error')
			sap.m.MessageBox.error('Metadata failed to load:', oError?.message)
		},

		_onRequestSent: function () {
			sap.ui.core.BusyIndicator.show()
		},

		_onRequestCompleted: function () {
			sap.ui.core.BusyIndicator.hide()
		},

		_onRequestFailed: function (oEvent) {
			// parse xml response to json and show as error
			//const { statusCode, statusText, message, responseText } = oEvent.getParameters().response
			//Display the message specific to order error and report issue error message in mail
			const { responseText } = oEvent.getParameters().response
			const xmlError = Utils.parseErrorXmlToJson(responseText)
			let reportMail = '\n' +
				`. ${xmlError.code}: ${xmlError.message}` + '\n' +
				`. SAP Service: ${xmlError.innerError.application.serviceId}` + '\n' +
				`. SAP Transaction: ${xmlError.innerError.errorResolution.sapTransaction}` + '\n' +
				`. SAP Note: ${xmlError.innerError.errorResolution.sapNote}` + '\n'
			xmlError.innerError.errorDetails?.forEach((errorDetail) => {
				reportMail = reportMail + `.${errorDetail.code}: ${errorDetail.message}` + '\n'
			})

			reportMail += '\n'

			const formattedHTML = xmlError.innerError.errorDetails[0].message
			// sap.m.MessageBox.error(formattedHTML, {
			// 	actions: ['Report Issue', sap.m.MessageBox.Action.CLOSE],
			// 	onClose: (oAction) => {
			// 		if (oAction === 'Report Issue') {
			// 			Utils.reportIssue(reportMail)
			// 		}
			// 	}
			// })

			// Display error message
			// sap.m.MessageBox.error(message, {
			// 	title: `${statusCode}: ${statusText}`,
			// 	details: formattedHTML,
			// 	actions: ['Report Issue', sap.m.MessageBox.Action.CLOSE],
			// 	onClose: (oAction) => {
			// 		if (oAction === 'Report Issue') {
			// 			Utils.reportIssue()
			// 		}
			// 	}
			// })

			const dialog = new sap.m.Dialog({
				//title: `${statusCode}: ${statusText} - ${message}`,
				title: 'Error',
				type: 'Message',
				content: new sap.m.FormattedText({ htmlText: formattedHTML }),
				beginButton: new sap.m.Button({
					type: 'Reject',
					text: 'Report Issue',
					press: () => {
						Utils.reportIssue(reportMail)
					}
				}),
				endButton: new sap.m.Button({
					text: 'Close',
					press: function () {
						dialog.close()
					}
				}),
				afterClose: function () {
					dialog.destroy()
				}
			})

			dialog.open()
		}
	})
})
