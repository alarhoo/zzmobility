sap.ui.define([
	'bwwb/fiori/zzmobility/controller/BaseController'
], function (BaseController) {

	const className = 'bwwb.fiori.zzmobility.controller.NotFound'

	const _Controller = BaseController.extend(className, {
		constructor: function () {}
	})

	_Controller.prototype.onAfterRendering = function () {
		this.getOwnerComponent().getFcl().then(function (fcl) {
			fcl.setLayout('OneColumn')
		})
	}

	return _Controller
})
