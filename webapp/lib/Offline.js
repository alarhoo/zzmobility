/* eslint-disable fiori-custom/sap-no-navigator */
sap.ui.define([
	'bwwb/fiori/zzmobility/lib/Logger'
], function (Logger) {

	let OFFLINE_LIST = []
	const PING_URL = '/sap/public/ping/?rand='

	const Offline = {
		_storage: null,
		_userId: null,
		_operationDataset: null,
		_offlineModel: null,

		// Initialize the offline storage using browser's local storage
		async init () {
			try {
				Offline._offlineModel = sap.ui.getCore().getModel('offline')

				const userId = sap.ui.getCore().getModel('download').getProperty('/UserInfo/id')
				Offline._userId = userId

				Offline._storage = jQuery.sap.storage(jQuery.sap.storage.Type.local)
				Offline._storage.put('userId', userId)
				Logger.info(`Offline storage initialzed for ${userId}`)

				Offline._initOperationDataset()
				return true
			} catch (error) {
				Logger.error(error)
				sap.m.MessageToast.show(error.message)
				return false
			}
		},

		// Check if the browser is offline
		isOffline: async function () {
			try {
				// If navigator is supported, check with it first
				if ('onLine' in navigator) {
					return !navigator.onLine
				}
				const response = await fetch(`${PING_URL}${Math.floor((1 + Math.random()) * 0x10000)}`, { method: 'HEAD' })
				if (response.status >= 200 && response.status < 300 || response.status === 304) {
					return false
				}
				return true
			} catch (error) {
				sap.m.MessageToast.show(error.message)
				return false
			}
		},

		// Initialize the offline operation dataset
		_initOperationDataset: function () {
			Offline._operationDataset = Offline._storage.get(Offline._userId + '-offlineOperationDataSet')
			if (Offline._operationDataset === null) {
				Offline._operationDataset = []
			}
			Offline._storage.put(Offline._userId + '-offlineOperationDataSet', Offline._operationDataset)
			Offline._offlineModel.setProperty('/OfflineQueue', Offline._operationDataset)
		},

		// Add an operation to the offline queue
		add: function (orderId, payload) {
			//const index = OFFLINE_LIST.findIndex(order => order.Orderid === orderId)
			//if (index === -1) {
			OFFLINE_LIST.push(payload)
			//} else {
			//OFFLINE_LIST[index] = payload
			//}

			Offline._offlineModel.setProperty('/OfflineQueue', OFFLINE_LIST)
			Offline._offlineModel.setProperty('/OfflineQueueLength', OFFLINE_LIST.length)

			Offline._storage.put(Offline._userId + '-offlineOperationDataSet', OFFLINE_LIST)
		},

		// Remove an operation from the offline queue
		remove: function (orderId) {
			const operationDataset = Offline._storage.get(Offline._userId + '-offlineOperationDataSet')
			const index = operationDataset.findIndex(order => order.Orderid === orderId)
			if (index === -1) {
				return false
			} else {
				operationDataset.splice(index, 1)
				Offline._storage.put(Offline._userId + '-offlineOperationDataSet', operationDataset)

				Offline._offlineModel.setProperty('/OfflineQueue', operationDataset)

				return true
			}
		},

		// Save the app data in local storage
		saveAppData: function (downloadedData, activityData, offlineQueueData, deltaData, helperData) {
			Offline._storage.put(Offline._userId + '-downloadedData', downloadedData)
			Offline._storage.put(Offline._userId + '-activityData', activityData)
			Offline._storage.put(Offline._userId + '-offlineQueueData', offlineQueueData)
			Offline._storage.put(Offline._userId + '-deltaData', deltaData)
			Offline._storage.put(Offline._userId + '-helperData', helperData)
		},

		// Clear the app data from local storage
		deleteAppData: function () {
			Offline._storage.put(Offline._userId + '-downloadedData', [])
			Offline._storage.put(Offline._userId + '-activityData', [])
			Offline._storage.put(Offline._userId + '-offlineQueueData', [])
			Offline._storage.put(Offline._userId + '-deltaData', [])
			Offline._storage.put(Offline._userId + '-helperData', [])
		},

		// Get the app data from local storage
		getAppData: function () {
			const downloadedData = Offline._storage.get(Offline._userId + '-downloadedData')
			const activityData = Offline._storage.get(Offline._userId + '-activityData')
			const offlineQueueData = Offline._storage.get(Offline._userId + '-offlineQueueData')
			const deltaData = Offline._storage.get(Offline._userId + '-deltaData')
			const helperData = Offline._storage.get(Offline._userId + '-helperData')
			return {
				downloadedData,
				activityData,
				offlineQueueData,
				deltaData,
				helperData
			}
		},

		// Clear the offline queue
		clearOfflineQueue: function () {
			if (Offline._operationDataset !== null) {
				OFFLINE_LIST = []
				Offline._offlineModel.setProperty('/OfflineQueue', OFFLINE_LIST)
				Offline._storage.put(Offline._userId + '-offlineOperationDataSet', OFFLINE_LIST)
			}
		},

		// Get the offline operation dataset
		getOperationDataSet () {
			return Offline._storage.get(`${Offline._userId}-offlineOperationDataSet`)
		},

		setOperationDataSet (dataset) {
			Offline._storage.put(`${Offline._userId}-offlineOperationDataSet`, dataset)
		}
	}

	return Offline
})
