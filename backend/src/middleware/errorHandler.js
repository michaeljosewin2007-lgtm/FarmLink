function notFound(req, res) {
  res.status(404).json({ error: 'Resource not found.' });
}

function errorHandler(err, req, res, next) {
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
  console.error('[FarmLink API] request failed', JSON.stringify({
    status,
    code: typeof err.code === 'string' ? err.code.slice(0, 64) : 'UNKNOWN',
    method: req.method,
    route: req.route?.path || 'unmatched',
  }));
  const message = status < 500 && err.expose === true
    ? err.message
    : 'Something went wrong on our end. Please try again.';
  res.status(status).json({ error: message });
}

module.exports = { notFound, errorHandler };
