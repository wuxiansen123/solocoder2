const auth = require('./auth');
const errorHandler = require('./errorHandler');
const requestLogger = require('./requestLogger');

module.exports = {
  ...auth,
  errorHandler,
  requestLogger,
};
