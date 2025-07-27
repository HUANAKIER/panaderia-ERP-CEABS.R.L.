import { Router } from 'express';
import { pool } from '../utils/database';

const router = Router();

// Basic health check
router.get('/', async (req, res) => {
  try {
    // Check database connection
    const dbResult = await pool.query('SELECT NOW()');
    
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      database: {
        status: 'connected',
        timestamp: dbResult.rows[0].now
      },
      uptime: process.uptime(),
      memory: process.memoryUsage()
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: 'Database connection failed'
    });
  }
});

// Database health check
router.get('/database', async (req, res) => {
  try {
    const result = await pool.query('SELECT 1 as healthy');
    res.json({
      status: 'healthy',
      result: result.rows[0]
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      error: 'Database check failed'
    });
  }
});

export default router;