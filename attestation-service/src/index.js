require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const attestationRoutes = require('./routes/attestation');
const { initSupabase } = require('./config/supabase');

const app = express();
const PORT = process.env.ATTESTATION_SERVICE_PORT || 3001;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan('combined'));

// Initialize Supabase
initSupabase();

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    service: 'attestation-service',
    timestamp: new Date().toISOString()
  });
});

// Routes
app.use('/v1', attestationRoutes);

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    timestamp: new Date().toISOString()
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    error: 'Not found',
    path: req.path
  });
});

app.listen(PORT, () => {
  console.log(`🔐 UATB Attestation Service running on port ${PORT}`);
  console.log(`📍 Health check: http://localhost:${PORT}/health`);
  console.log(`🔑 Attest endpoint: http://localhost:${PORT}/v1/attest`);
});

module.exports = app;
