sap.ui.define([
	'bwwb/fiori/zzmobility/lib/DownloadOrders',
	'bwwb/fiori/zzmobility/lib/DataSanitize',
	'bwwb/fiori/zzmobility/lib/ActivityLog',
	'bwwb/fiori/zzmobility/lib/Utils',
	'bwwb/fiori/zzmobility/lib/Logger',
	'sap/m/MessageToast'
], function (DownloadOrders, DataSanitize, ActivityLog, Utils, Logger, MessageToast) {

	const AutoRefresh = {
		// OData is designed to fetch delta for only below entities
		// ["OrderListSet", "WoOperationSet", "PmactivityTypeSet", "Floc_LtextSet", "OrderLTextSet", "UStatusSet", "AdditionalMeterSet"]
		checkDeltaChange: async function () {
			try {
				const downloadModel = sap.ui.getCore().getModel('download')
				const aEntitySetsForDelta = downloadModel.getProperty('/DeltaTokens')

				const oAllEntitiesData = await DownloadOrders.downloadEntities(aEntitySetsForDelta)
				Logger.log('Delta data downloaded successfully.')
				Logger.log(oAllEntitiesData)
				Logger.log('New Delta tokens:')
				Logger.log(oAllEntitiesData['DeltaTokens'])

				this._sanitizeDeltaData(oAllEntitiesData)
				// reset timer
				const autoRefreshIntervalInMins = Utils.getModel('config').getProperty('/General/AutoRefreshIntervalInMins')
				const initialCounterInSeconds = autoRefreshIntervalInMins * 60
				Utils.getModel('config').setProperty('/General/AutoRefreshCountDownTimer', initialCounterInSeconds)
			} catch (error) {
				MessageToast.show(error.message)
				Logger.error(error)
			}
		},

		//
		_sanitizeDeltaData: async function (oAllEntitiesData) {
			const { WoOperationSet: newWoOperationSet, OrderListSet: newOrderListSet, ZMObDeletedOrders } = oAllEntitiesData

			const downloadModel = sap.ui.getCore().getModel('download')

			const existingOrderListSet = downloadModel.getProperty('/OrderListSet')
			const updatedOrderListSet = Utils.mergeData(existingOrderListSet, newOrderListSet, [])
			downloadModel.setProperty('/OrderListSet', updatedOrderListSet)

			const existingWoOperationSet = downloadModel.getProperty('/WoOperationSet')
			// add list icon for delta orders
			let updatedNewWoOperationSet = this._addListIconForDelta(newWoOperationSet)

			updatedNewWoOperationSet = Utils.mergeData(existingWoOperationSet, updatedNewWoOperationSet, [])
			updatedNewWoOperationSet = this._setInactiveFlagForDeletedOrders(updatedNewWoOperationSet, ZMObDeletedOrders)
			const activeWoOperationSet = updatedNewWoOperationSet.filter(item => item.ZMobActive)
			const deletedWoOperationSet = updatedNewWoOperationSet.filter(item => !item.ZMobActive)
			downloadModel.setProperty('/WoOperationSet', activeWoOperationSet)
			// Set the deleted orders to download model for reference
			downloadModel.setProperty('/ZMObDeletedOrders', deletedWoOperationSet)

			const { updated, added } = this._compareDatasets(existingWoOperationSet, newWoOperationSet)
			Logger.log('Updated:')
			Logger.log(updated)
			Logger.log('Added:')
			Logger.log(added)
			Logger.log('Deleted:')
			Logger.log(deletedWoOperationSet)

			if (added.length > 0 || deletedWoOperationSet.length > 0) {
				const deltaOrders = this._processDeltaOrders(added, updated, deletedWoOperationSet)
				downloadModel.setProperty('/OrderUpdates', deltaOrders)

				// Publish an event when delta data is loaded
				// The master page subscribes to this event in order to show delta updates
				sap.ui.getCore().getEventBus().publish('bwwb.fiori.zzmobility', 'deltaLoaded', oAllEntitiesData)
			}

			if (added.length > 0 || updated.length > 0 || deletedWoOperationSet.length > 0) {
				const message = Utils.getResourceBundle().getText('ORDERS_HAVE_UPDATES')
				MessageToast.show(message)
			}

			if (added.length > 0) {
				const oAddedWoOperationSet = await DataSanitize.sanitizeDelta(added)
				const existingWoOperationSet = downloadModel.getProperty('/WoOperationSet')
				const addedNewWoOperationSet = Utils.mergeData(existingWoOperationSet, oAddedWoOperationSet, [])
				downloadModel.setProperty('/WoOperationSet', addedNewWoOperationSet)

				// populate address set for the newly added order
				const existingAddressListSet = downloadModel.getProperty('/AddressListSet')
				added.forEach(newOrder => {
					existingAddressListSet.push(newOrder.ZMobAddressForMap[0])
				})
				downloadModel.setProperty('/AddressListSet', existingAddressListSet)
			}

			// Log the activity
			added.forEach(({ Orderid }) => {
				const message = Utils.getResourceBundle().getText('ORDER_ADDED')
				ActivityLog.add(Orderid, 'Success', Orderid, message)
			})

			// updated.forEach(({ Orderid }) => {
			// 	const message = Utils.getResourceBundle().getText('ORDER_UPDATED')
			// 	ActivityLog.add(Orderid, 'Warning', Orderid, message)
			// })

			deletedWoOperationSet.forEach(({ Orderid }) => {
				const message = Utils.getResourceBundle().getText('ORDER_REMOVED')
				ActivityLog.add(Orderid, 'Error', Orderid, message)
			})
		},

		_setInactiveFlagForDeletedOrders: function (WoOperationSet, ZMObDeletedOrders) {
			return WoOperationSet.map(order => ({
				...order,
				ZMobActive: !ZMObDeletedOrders.includes(order.Orderid)
			}))
		},

		_addListIconForDelta: function (WoOperationSet) {
			return WoOperationSet.map(order => ({
				...order,
				ZMobListIcon: 'sap-icon://cause' // Updated Order
			}))
		},

		// DELTA
		// Check if orders are added, updated from the backoffice
		_compareDatasets: function (original, newData) {
			const originalIds = new Set(original.map(item => item.Orderid)) // Create a Set for efficient lookups
			const newDataIds = new Set(newData.map(item => item.Orderid))

			const updated = []
			const unchanged = []
			const added = []

			// Find updated items
			for (const newItem of newData) {
				const originalItem = original.find(item => item.Orderid === newItem.Orderid)
				if (originalItem && !this._deepEqual(originalItem, newItem)) {
					updated.push(newItem)
				}
			}

			// Find unchanged items
			for (const originalItem of original) {
				if (!newDataIds.has(originalItem.Orderid)) {
					unchanged.push(originalItem)
				}
			}

			// Find added items
			for (const newItem of newData) {
				if (!originalIds.has(newItem.Orderid)) {
					added.push(newItem)
				}
			}

			return { updated, unchanged, added }
		},

		_processDeltaOrders: (addedOrders, updatedOrders, deletedOrders) => {
			// Add Status to each order in respective arrays
			const formattedAdded = addedOrders.map(({ Orderid, OrderType }) => ({ Orderid, OrderType, Status: 'Added' }))
			const formattedUpdated = updatedOrders.map(({ Orderid, OrderType }) => ({ Orderid, OrderType, Status: 'Updated' }))
			const formattedDeleted = deletedOrders.map(({ Orderid, OrderType }) => ({ Orderid, OrderType, Status: 'Deleted' }))

			// Combine all arrays into one
			return [...formattedAdded, ...formattedUpdated, ...formattedDeleted]
		},

		// Helper function for deep comparison of objects
		_deepEqual: function (object1, object2) {
			return JSON.stringify(object1) === JSON.stringify(object2)
		}
	}

	return AutoRefresh
})
