sap.ui.define([
	'sap/m/MessageBox',
	'bwwb/fiori/zzmobility/lib/DataSanitize',
	'bwwb/fiori/zzmobility/lib/Utils',
	'bwwb/fiori/zzmobility/lib/Logger'
], function (MessageBox, DataSanitize, Utils, Logger) {

	return {
		downloadEntities: async function (entitySets) {
			const oAllEntitiesData = {}

			const aPromises = entitySets.map((entitySet) => this._fetchEntitySetData(entitySet))
			const aResolvedData = await Promise.allSettled(aPromises)

			const aDeltaTokens = []
			aResolvedData.forEach(async (result) => {
				const { entitySet } = result?.value || result.reason
				if (result.status === 'fulfilled') {
					const entityData = result.value.data.results
					const deltaLink = result.value.deltaLink
					if (deltaLink) {
						aDeltaTokens.push(deltaLink)
					}
					if (entitySet === 'WoOperationSet') {
						// Some data like meter info, functional details are missing in operational data
						// Hence, fetch those details from 'OrderListSet' by combining both order and operation data
						// EquipmentDesc, DispatchID, FunctLoc, Material, MaterialDesc
						oAllEntitiesData[entitySet] = Utils.mergeData(entityData, oAllEntitiesData['OrderListSet'], [])
						// get deleted work orders
						const deletedOrders = result.value?.deletedOrders || []
						oAllEntitiesData['ZMObDeletedOrders'] = deletedOrders
					} else if (entitySet === 'TruckSet') {
						//Sorting for Select truck number Dialog
						entityData.sort(function (a, b){
							return parseInt(a.WorkCenter.replace(/\D/g, ''), 10) - parseInt(b.WorkCenter.replace(/\D/g, ''), 10)
						})
						oAllEntitiesData[entitySet] = entityData
					}	else {
						oAllEntitiesData[entitySet] = entityData // Store successful results
					}
				} else {
					oAllEntitiesData[entitySet] = result.reason // Store failed results
				}
			})

			this._checkFailedEntitySets(oAllEntitiesData)

			const aMeterReadSummary = await DataSanitize.downloadMeterReadSummary(oAllEntitiesData['WoOperationSet'])

			// Perform data manipulation to keep everything in one place
			oAllEntitiesData['WoOperationSet'] = DataSanitize.sanitize(oAllEntitiesData, aMeterReadSummary, false)
			oAllEntitiesData['AddressListSet'] = DataSanitize.populateAddressData(oAllEntitiesData['WoOperationSet'])
			oAllEntitiesData['DeltaTokens'] = aDeltaTokens

			// // the entire data is now collected as
			// oAllEntitiesData = {
			// 	'OrderListSet': [],
			// 	'WoOperationSet': [{
			// 		ZMobSequenceNumber: '',
			// 		ZMobActive: true,
			// 		ZMobAddressForMap: [],
			// 		ZMobOldMeter: '',
			// 		ZMobNewMeter: '',
			// 		ZMobAdditionalMeters: [],
			// 		ZMobFunctionalLocationText: '',
			// 		ZMobMeterStatusSet: [],
			// 		ZMobPrioritySet: [],
			// 		ZMobServiceRequestedSet: [],
			// 		ZMobUserStatusSet: [],
			// 		ZMobFullAddress: '',
			// 		ZMobListIcon: '',
			// 		ZMobMeterReadSummary: [],
			// 		ZMobFinalComments: '',
			// 		ZMobAdditionalComments: '',
			// 		ZMobCommentsCollection: []
			// 	}],
			// 	'PmactivityTypeSet': [],
			// 	'Floc_LtextSet': [],
			// 	'OrderLTextSet': [],
			// 	'UStatusSet': [],
			// 	'SystCondSet': [],
			// 	'PrioritySet': [],
			// 	'TruckSet': [],
			// 	// 'ConfigSet': [],
			// 	'MeterReadingSet': [],
			// 	'AdditionalMeterSet': [],
			// 	'AddressListSet': [],
			// 	'DeltaTokens': []
			// }
			return oAllEntitiesData
		},

		_fetchEntitySetData: async function (entitySet) {
			// const viewInstance = sap.ui.core.Component.getOwnerIdFor(sap.ui.getCore().byId('__xmlview0'))
			const deltaToken = this._extractDeltaToken(entitySet)
			const deltaParams = {
				'!deltatoken': deltaToken
			}
			// // TODO: OData Issue: The entity set 'OrderLTextSet' with delta parameters returns incorrect results
			// // Hence, call without delta parameter to retrieve all data
			// if (splitEntitySet[0] === 'OrderLTextSet') {
			// 	deltaParams = {}
			// }

			const model = sap.ui.getCore().getModel('main')
			const response = await new Promise((resolve, reject) => {
				model.read('/' + entitySet, {
					urlParameters: deltaToken ? deltaParams : {},
					success: (data, response) => {
						const { deltaLink, deletedOrders } = this._processDeltaTokenAndDeletedOrders(response)
						resolve({
							status: 'fulfilled',
							data,
							entitySet: entitySet.split('?')[0],
							deltaLink,
							deletedOrders
						})
					},
					error: (error) =>
						reject({
							status: 'rejected',
							error,
							entitySet: entitySet.split('?')[0],
							deltaLink: null,
							deletedOrders: null
						})
				})
			})
			return response
		},

		// Processes the response from a delta request to extract the delta link and a list of deleted order IDs.
		_processDeltaTokenAndDeletedOrders: function (response) {
			const parser = new DOMParser()
			const xmlDoc = parser.parseFromString(response.body, 'application/xml')

			// example: <link rel="delta" href="WoOperationSet?!deltatoken='0050568F68C31EDFB2D1877FDF8F6BA9_20250202090606'"/>
			const deltaLinkNode = xmlDoc.querySelector('link[rel="delta"]')
			const deltaLink = deltaLinkNode?.getAttribute('href') || null

			// example: <at:deleted-entry ref="https://web1.bwwb.org/sap/opu/odata/sap/ZUTE_ERP_UT_WORK_ORDER_SRV/WoOperationSet('21175486')" when="2025-02-02T09:06:06Z"/>
			const deletedEntries = Array.from(xmlDoc.getElementsByTagName('at:deleted-entry'))
			const deletedOrders = deletedEntries.map((entry) => {
				const ref = entry.getAttribute('ref')
				const match = ref.match(/WoOperationSet\('(.*?)'\)/)
				return match ? match[1] : null
			}).filter(Boolean)

			return { deltaLink, deletedOrders }
		},

		_checkFailedEntitySets: function (obj) {
			let sErrorDetail = ''
			let sFailedEntitySet = 'Failed entity sets - '
			for (const key in obj) {
				if (obj.hasOwnProperty.call(obj, key)) {
					if (!Array.isArray(obj[key])) {
						sFailedEntitySet += key + ', '
						const { responseText, statusCode, statusText } = obj[key].error
						const xmlError = Utils.parseErrorXmlToJson(responseText)
						sErrorDetail += `<p><strong>${key}</strong> (${statusCode}: ${statusText})</p><p>${xmlError.code}: ${xmlError.message}</p>`
					}
				}
			}
			sFailedEntitySet.substring(0, sFailedEntitySet?.length - 4)

			if (sErrorDetail) {
				MessageBox.error(sFailedEntitySet, {
					title: 'Error with downloaded entity sets',
					actions: ['Report Issue', MessageBox.Action.CLOSE],
					onClose: (oAction) => {
						if (oAction === 'Report Issue') {
							Utils.reportIssue(sErrorDetail)
						}
					},
					details: sErrorDetail,
					styleClass: 'errorBox'
				})
			}
		},

		_extractDeltaToken: function (url) {
			const regex = /!deltatoken='([^']+)'/
			const match = url.match(regex)

			if (match && match.length > 1) {
				return match[1]
			} else {
				return null
			}
		},

		getSingleWorkOrder: async function (sOrderID) {
			const sWOPath = `WoOperationSet('${sOrderID}')`
			const sLTextPath = `WoOperationSet('${sOrderID}')/OrderLTextSet`

			const aEntitySets = [sWOPath, sLTextPath]
			const aPromises = aEntitySets.map((entitySet) => this._fetchEntitySetData(entitySet))
			const aResolvedData = await Promise.allSettled(aPromises)

			let oWOOperation = {}
			let oLText = {}
			if (aResolvedData[0].status === 'fulfilled') {
				oWOOperation = aResolvedData[0].value.data
			} else {
				MessageBox.error('Work order fetch failed')
				return aResolvedData[0].reason
			}

			if (aResolvedData[1].status === 'fulfilled') {
				oLText = aResolvedData[1].value.data.results
			} else {
				MessageBox.error('Comments fetch failed')
				return aResolvedData[0].reason
			}

			DataSanitize.addCommentTextArea(oWOOperation, oLText)
			return oWOOperation
		}
	}
})
