sap.ui.define([
	'bwwb/fiori/zzmobility/model/formatter',
	'bwwb/fiori/zzmobility/lib/Logger'
], function (formatter, Logger) {

	const ACTIVITY_LOG = []

	return {
		add: function (orderId, type, title, description) {
			const activityModel = sap.ui.getCore().getModel('activity')

			// initialize a new log object with start time as current date
			const timestamp = formatter.getFormattedDate(new Date())

			// Find existing log entry for the given orderId
			const existingLog = ACTIVITY_LOG.find(log => log.orderId === orderId)

			if (!existingLog) {
				// If no existing log, create a new entry
				const newLog = {
					orderId,
					type,
					title,
					description: `${timestamp}\n${description}`
				}
				ACTIVITY_LOG.push(newLog)
			} else {
				// If log already exists for the orderId, update the description
				existingLog.description = `${timestamp}\n${description}` + `\n\n${existingLog.description}`
			}
			Logger.log(ACTIVITY_LOG)
			// Update the model with the new ACTIVITY_LOG array
			activityModel.setProperty('/ActivityLog', ACTIVITY_LOG)
		}
	}
})
