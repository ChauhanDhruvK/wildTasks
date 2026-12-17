const parseInput = require('../validators/parseInput');

// Express 5 exposes req.query through a getter. Leave the raw request intact.
function validate(schemas) {
  return (req, res, next) => {
    const validated = res.locals.validated ?? {};
    for (const [source, schema] of Object.entries(schemas)) {
      validated[source] = parseInput(schema, req[source]);
    }
    res.locals.validated = validated;
    next();
  };
}

module.exports = validate;
