// Minimal flash-message middleware (replaces the unmaintained `connect-flash`
// package, which triggers a Node deprecation warning). Stores one-time
// messages in the session, keyed by type (e.g. 'error', 'success').
module.exports = function flash() {
  return function (req, res, next) {
    req.flash = function (type, message) {
      req.session._flash = req.session._flash || {};

      if (type && message) {
        // Setting a message
        req.session._flash[type] = req.session._flash[type] || [];
        req.session._flash[type].push(message);
        return;
      }

      if (type) {
        // Reading (and clearing) messages of a given type
        const messages = req.session._flash[type] || [];
        delete req.session._flash[type];
        return messages;
      }

      return req.session._flash;
    };
    next();
  };
};
