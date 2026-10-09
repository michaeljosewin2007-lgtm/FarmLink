function asyncHandler(handler) {
  return function wrappedAsyncHandler(req, res, next) {
    return Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function wrapAsyncHandlers(handlers) {
  return Object.fromEntries(
    Object.entries(handlers).map(([name, handler]) => [
      name,
      typeof handler === 'function' ? asyncHandler(handler) : handler,
    ]),
  );
}

module.exports = { asyncHandler, wrapAsyncHandlers };
