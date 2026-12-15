class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const notFound = (what = 'Resource') => new HttpError(404, `${what} not found`);

module.exports = { HttpError, notFound };
