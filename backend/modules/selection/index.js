const selectionRoutes = require('./selection.routes');
const selectionService = require('./selection.service');
const Applicant = require('./models/applicant.model');
const SelectionSettings = require('./models/selectionSettings.model');

module.exports = {
  routes: selectionRoutes,
  service: selectionService,
  Applicant,
  SelectionSettings,
};
