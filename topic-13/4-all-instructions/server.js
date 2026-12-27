const express = require('express');
const fs = require('fs');

const app = express();
const port = process.env.PORT || 8080;

// ENV is read at run time: fill the placeholder on every request
app.get('/', (req, res) => {
  const page = fs.readFileSync('public/index.html', 'utf8');
  res.send(
    page
      .replaceAll('__APP_NAME__', process.env.APP_NAME || 'not set')
      .replaceAll('__APP_ENV__', process.env.APP_ENV || 'not set')
  );
});

app.use(express.static('public'));

app.listen(port, () => console.log(`Express listening on port ${port}`));
