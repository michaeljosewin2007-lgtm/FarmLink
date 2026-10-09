function notFound(req, res) {
  res.status(404).json({ error: 'Resource not found.' });
}

function errorHandler(err, req, res, next) {
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'Something went wrong on our end. Please try again.' });
}

module.exports = { notFound, errorHandler };
