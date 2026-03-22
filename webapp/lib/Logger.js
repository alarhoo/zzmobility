/* eslint-disable no-console */
sap.ui.define([
], function () {
	const logBuffer = [] // Store logs for download

	function formatLog (level, ...args) {
		const timestamp = new Date().toISOString()
		const formattedArgs = args.map(arg => (typeof arg === 'object' ? JSON.stringify(arg) : arg)).join(' ')
		return `[${timestamp}] [${level}] ${formattedArgs}`
	}

	// eslint-disable-next-line consistent-return
	function writeLogsToFile () {
		if (logBuffer.length === 0) {
			return console.warn('No logs to download.')
		}

		const timestamp = new Date().toISOString()
		const blob = new Blob([logBuffer.join('\n')], { type: 'text/plain;charset=utf-8' })
		const link = Object.assign(document.createElement('a'), {
			href: URL.createObjectURL(blob),
			download: `${timestamp}-logs.txt`
		})
		link.click()
		URL.revokeObjectURL(link.href)
	}

	const Logger = {
		log: (...args) => {
			const logEntry = formatLog('LOG', ...args)
			logBuffer.push(logEntry)
			console.log(...args)
		},

		error: (...args) => {
			const logEntry = formatLog('ERROR', ...args)
			logBuffer.push(logEntry)
			console.error(...args)
		},

		info: (...args) => {
			const logEntry = formatLog('INFO', ...args)
			logBuffer.push(logEntry)
			console.info(...args)
		},

		warn: (...args) => {
			const logEntry = formatLog('WARN', ...args)
			logBuffer.push(logEntry)
			console.warn(...args)
		},

		downloadLogs: writeLogsToFile
	}

	return Logger
})
