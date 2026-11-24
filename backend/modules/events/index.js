const router = require('./events.routes');
const eventsService = require('./events.service');

module.exports = {
  routes: router,
  eventsService,
};
