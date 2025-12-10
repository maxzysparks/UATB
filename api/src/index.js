require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { initSupabase } = require('./config/supabase');

// Routes
const eventsRoutes = require('./routes/events');
const policiesRoutes = require('./routes/policies');
const agentsRoutes = require('./routes/agents');
const vendorsRoutes = require('./routes/vendors');
const remediationsRoutes = require('./routes/remediations');

const app = express();
const PORT = process.env.API_PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(morgan('combined'));

// Initialize Supabase
initSupabase();

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    service: 'uatb-api',
    timestamp: new Date().toISOString()
  });
});

// API Routes
app.use('/api/v1/events', eventsRoutes);
app.use('/api/v1/policies', policiesRoutes);
app.use('/api/v1/agents', agentsRoutes);
app.use('/api/v1/vendors', vendorsRoutes);
app.use('/api/v1/remediations', remediationsRoutes);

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
  console.log(`🚀 UATB API running on port ${PORT}`);
  console.log(`📍 Health check: http://localhost:${PORT}/health`);
  console.log(`📊 Events API: http://localhost:${PORT}/api/v1/events`);
  console.log(`📜 Policies API: http://localhost:${PORT}/api/v1/policies`);
});

module.exports = app;
