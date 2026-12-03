const locationsData = require('../data/locations.js');

module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { id, region } = req.query || {};
  if (id !== undefined && locationsData[id]) {
    return res.status(200).json(locationsData[id]);
  }

  if (region) {
    const filtered = {};
    Object.keys(locationsData).forEach((k) => {
      if (locationsData[k].region === region) {
        filtered[k] = locationsData[k];
      }
    });
    return res.status(200).json(filtered);
  }

  return res.status(200).json(locationsData);
};
