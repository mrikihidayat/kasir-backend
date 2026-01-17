
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const connectDB = require('./config/db'); 
const adminRoutes = require('./routes/adminRoutes'); 

const app = express();
const PORT = process.env.PORT || 4000;

connectDB(); 

app.use(cors());
app.use(bodyParser.json());

app.use('/api/admin', adminRoutes); 

app.get('/', (req, res) => {
  res.status(200).send('API Kasir Lauk Pauk Berjalan! (Status: OK)');
});


app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});