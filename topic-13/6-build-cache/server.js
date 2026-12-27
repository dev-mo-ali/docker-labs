const express = require('express');

const app = express();

app.get('/', (req, res) => res.send('<h1>Build cache demo: version v1</h1>'));

app.listen(8080, () => console.log('Listening on 8080'));
