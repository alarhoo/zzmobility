sap.ui.define([
	'bwwb/fiori/zzmobility/lib/DownloadOrders',
	'bwwb/fiori/zzmobility/lib/Workorder',
	'bwwb/fiori/zzmobility/lib/Offline',
	'bwwb/fiori/zzmobility/lib/ActivityLog',
	'bwwb/fiori/zzmobility/lib/Utils',
	'sap/m/MessageToast',
	'bwwb/fiori/zzmobility/lib/Logger'
], function (DownloadOrders, Workorder, Offline, ActivityLog, Utils, MessageToast, Logger) {

	let ORDER_ID = ''
	const WORKFLOW_STATE = new Map()

	return {
		initWorkflowState: function () {
			const configModel = sap.ui.getCore().getModel('config')
			const { onstart, onhold, onsite, onsave, oncomplete } = configModel.getProperty('/ModelData/helper/workflowState')
			WORKFLOW_STATE.set('onstart', onstart)
			WORKFLOW_STATE.set('onhold', onhold)
			WORKFLOW_STATE.set('onsite', onsite)
			WORKFLOW_STATE.set('onsave', onsave)
			WORKFLOW_STATE.set('oncomplete', oncomplete)
		},

		start: function () {
			// Get the operational data for the selected Orderid
			const downloadModel = sap.ui.getCore().getModel('download')
			const index = downloadModel.getProperty('/CurrentIndex')
			const { Orderid, WorkActual, UserStatus } = downloadModel.getProperty(`/WoOperationSet/${index}`)
			const updatedWorkorderState = Workorder.start(Orderid, WorkActual)
			downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkorderState`, updatedWorkorderState)

			if (!updatedWorkorderState) {
				MessageToast.show(Utils.getResourceBundle().getText('ORDER_NOT_STARTED'), {
					width: 'auto',
					duration: 5000
				})
				return
			}

			// check if order has cancel status, if not, make form editable
			const bHasCancelStatus = Utils.checkOrderHasCancelStatus(UserStatus)

			if (bHasCancelStatus) {
				MessageToast.show(Utils.getResourceBundle().getText('ORDER_HAS_CANCELLED'), {
					width: 'auto',
					duration: 5000
				})
			} else if (!bHasCancelStatus) {
				MessageToast.show(Utils.getResourceBundle().getText('ORDER_STARTED'), {
					width: 'auto',
					duration: 5000
				})
			}
			this._updateWorkFlowState('onstart')

			if (bHasCancelStatus) {
				downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkflowState/editableFields`, false)
				downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkflowState/buttons/startEnabled`, false)
			}

		},

		hold: function (workObject) {
			const downloadModel = sap.ui.getCore().getModel('download')
			const index = downloadModel.getProperty('/CurrentIndex')
			const { ZMobWorkorderState, Orderid } = workObject
			const updatedWorkorderState = Workorder.hold(ZMobWorkorderState)
			downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkorderState`, updatedWorkorderState)

			const { actualWork: { days, hours, minutes, seconds } } = updatedWorkorderState
			const sMessage = Utils.getResourceBundle().getText('ORDER_HOLD', [Orderid, days, hours, minutes, seconds])
			MessageToast.show(sMessage, {
				width: 'auto',
				duration: 5000
			})

			this._updateWorkFlowState('onhold')
		},

		onsite: function (workObject) {
			const downloadModel = sap.ui.getCore().getModel('download')
			const index = downloadModel.getProperty('/CurrentIndex')
			const { ZMobWorkorderState, UserStatus } = workObject

			// check if order has cancel status, if not, make form editable
			const bHasCancelStatus = Utils.checkOrderHasCancelStatus(UserStatus)

			if (bHasCancelStatus) {
				MessageToast.show(Utils.getResourceBundle().getText('Error.CannotStart'))
			} else {
				const updatedWorkorderState = Workorder.onsite(ZMobWorkorderState)
				downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkorderState`, updatedWorkorderState)
				MessageToast.show(Utils.getResourceBundle().getText('ORDER_RESUMED'), {
					width: 'auto',
					duration: 5000
				})
			}

			this._updateWorkFlowState('onsite')

			if (bHasCancelStatus) {
				downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkflowState/editableFields`, false)
				downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkflowState/buttons/startEnabled`, false)
			}

		},

		save: async function (workObject, oPayload) {
			sap.ui.core.BusyIndicator.show()
			// during the save process, no validation is performed
			try {
				const downloadModel = sap.ui.getCore().getModel('download')
				const index = downloadModel.getProperty('/CurrentIndex')
				const { ZMobWorkorderState, Orderid } = workObject
				ORDER_ID = Orderid
				const { oWorkOrder: updatedWorkorderState, oPayload: updatedPayload } = Workorder.save(ZMobWorkorderState, oPayload)
				downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkorderState`, updatedWorkorderState)
				Logger.info(`Saving Order: ${Orderid}`)
				Logger.info(updatedPayload)

				const bOffline = await Offline.isOffline()
				if (bOffline) {
					Offline.add(Orderid, updatedPayload)

					ActivityLog.add(Orderid, 'Information', Orderid, Utils.getResourceBundle().getText('ORDER_PUSHED_TO_OFFLINE', [Orderid]))
					sap.m.MessageToast.show(Utils.getResourceBundle().getText('OFFLINE_MESSAGE'))
				} else {
					await Workorder.syncToSAP(updatedPayload)

					// Once save is completed, update the download model with saved data
					const newOperationData = await DownloadOrders.getSingleWorkOrder(Orderid)
					const currentData = downloadModel.getProperty(`/WoOperationSet/${index}`)
					const updatedOperationData = { ...currentData, ...newOperationData }
					downloadModel.setProperty(`/WoOperationSet/${index}`, updatedOperationData)

					const message = Utils.getResourceBundle().getText('ORDER_SAVED_SUCCESS')
					sap.m.MessageToast.show(message)
					ActivityLog.add(Orderid, 'Success', Orderid, message)
				}

				this._updateWorkFlowState('onsave')
			} catch (oError) {
				this._handlePOSTCallError(oError)
			} finally {
				sap.ui.core.BusyIndicator.hide()
			}
		},

		complete: async function (workObject, oPayload) {
			sap.ui.core.BusyIndicator.show()
			// during the save process, no validation is performed
			try {
				const downloadModel = sap.ui.getCore().getModel('download')
				const index = downloadModel.getProperty('/CurrentIndex')
				const { ZMobWorkorderState, Orderid } = workObject
				ORDER_ID = Orderid
				const { oWorkOrder: updatedWorkorderState, oPayload: updatedPayload } = Workorder.complete(ZMobWorkorderState, oPayload)
				downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkorderState`, updatedWorkorderState)
				Logger.info(`Completing Order: ${Orderid}`)
				Logger.info(updatedPayload)

				await this._handleOfflineOrSync(Orderid, updatedPayload)

				const { actualWork: { hours, minutes, seconds } } = updatedWorkorderState
				const sLogText = Utils.getResourceBundle().getText('ORDER_COMPLETED', [Orderid, hours, minutes, seconds])
				ActivityLog.add(Orderid, 'Success', Orderid, sLogText)
			} catch (oError) {
				this._handlePOSTCallError(oError)
			} finally {
				sap.ui.core.BusyIndicator.hide()
			}
		},

		syncOfflineQueueToSAP: function () {
			try {
				const operationDataset = Offline.getOperationDataSet()
				const mainModel = sap.ui.getCore().getModel('main')
				operationDataset.forEach(function (oPayload) {
					const { Orderid } = oPayload
					ORDER_ID = Orderid
					mainModel.create('/WoOperationSet', oPayload, {
						success: function (oData, oResponse) {
							const successMessage = Utils.getResourceBundle().getText('ORDER_SYNC_SUCCESS', [Orderid])
							ActivityLog.add(Orderid, 'Success', Orderid, successMessage)
							Offline.remove(Orderid)
							sap.m.MessageToast.show(successMessage)
						},
						error: function (oError) {
							sap.m.MessageToast.show(oError.message)
							this._handlePOSTCallError(oError)

							const hasRemoved = Offline.remove(Orderid)
							if (hasRemoved) {
								const errorMessageOffline = Utils.getResourceBundle().getText('ORDER_DELETED_OFFLINE_QUEUE', [oError.message])
								ActivityLog.add(Orderid, 'Error', Orderid, errorMessageOffline)
							}
						}.bind(this)
					})
				})
			} catch (error) {
				MessageToast.show(error.message)
			}
		},

		_updateWorkFlowState: function (sAction) {
			const workFlowState = { ...WORKFLOW_STATE.get(sAction) }
			const downloadModel = sap.ui.getCore().getModel('download')
			const index = downloadModel.getProperty('/CurrentIndex')
			//Multiple start button should not happen
			if (sAction === 'onstart') {
				const workOperationSet = downloadModel.getProperty('/WoOperationSet')
				const currentOrderid = downloadModel.getProperty(`/WoOperationSet/${index}/Orderid`)
				const inProgressOrderIds = workOperationSet
					.filter(op=> op.Orderid !== currentOrderid && op.ZMobWorkflowState && op.ZMobWorkflowState.inProgress === true)
					.map(op => op.Orderid)
				  workOperationSet.forEach((op, index) => {
					if (inProgressOrderIds.includes(op.Orderid)){
						downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkflowState`, { ...WORKFLOW_STATE.get('onhold') })
					} else if (op.Orderid === currentOrderid){
						downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkflowState`, workFlowState)
					}
				})
			} else {
				downloadModel.setProperty(`/WoOperationSet/${index}/ZMobWorkflowState`, workFlowState)
			}
			downloadModel.refresh()
		},

		_handleOfflineOrSync: async function (Orderid, updatedPayload) {
			const downloadModel = sap.ui.getCore().getModel('download')
			const index = downloadModel.getProperty('/CurrentIndex')
			const bOffline = await Offline.isOffline()
			if (bOffline) {
				Offline.add(Orderid, updatedPayload)
				ActivityLog.add(Orderid, 'Information', Orderid, Utils.getResourceBundle().getText('ORDER_PUSHED_TO_OFFLINE', [Orderid]))
				sap.m.MessageToast.show(Utils.getResourceBundle().getText('OFFLINE_MESSAGE'))
				return false
			} else {
				const response = await Workorder.syncToSAP(updatedPayload)
				Logger.log(response)

				this._updateWorkFlowState('oncomplete')

				downloadModel.setProperty(`/WoOperationSet/${index}/ZMobActive`, false)

				const deletedWoOperationSet = downloadModel.getProperty('/WoOperationSet').filter(item => !item.ZMobActive)
				const existingDeletedOrders = downloadModel.getProperty('/ZMObDeletedOrders') || []
				downloadModel.setProperty('/ZMObDeletedOrders', existingDeletedOrders.concat(deletedWoOperationSet))

				const activeWoOperationSet = downloadModel.getProperty('/WoOperationSet').filter(item => item.ZMobActive)
				downloadModel.setProperty('/WoOperationSet', activeWoOperationSet)

				const activeAddressListSet = downloadModel.getProperty('/AddressListSet')
			  const matched = activeAddressListSet.filter(item1 => activeWoOperationSet.some(item2 => item2.Orderid === item1.sOrderID))
				downloadModel.setProperty('/AddressListSet', matched)

				return response
			}
		},

		// error for POST call is returned in xml format
		// parse xml response to json, create log and show error message
		_handlePOSTCallError: function (error) {
			const { message, responseText } = error
			const xmlError = Utils.parseErrorXmlToJson(responseText)
			Logger.error('POST Failed')
			Logger.error(xmlError)
			let messageText = `${xmlError.code}: ${xmlError.message}`
			xmlError.innerError.errorDetails.forEach((errorDetail) => {
				messageText += `\n${errorDetail.code}: ${errorDetail.message}`
			})

			ActivityLog.add(ORDER_ID, 'Error', ORDER_ID, messageText)
			MessageToast.show(message)
		}
	}
})
