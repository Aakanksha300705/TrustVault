import app from './app.js';
import { connectDB } from './config/db.js';
import { env } from './config/env.js';
import cron from 'node-cron';
import RightsRequest from './models/RightsRequest.js';
import { expireOldSnapshots } from './services/rollbackService.js';

const start = async () => {
  try {
    await connectDB();

    cron.schedule('0 * * * *', async () => {
      try {
        const now = new Date();

        await RightsRequest.updateMany(
          {
            status: 'pending',
            slaDeadline: { $lt: now }
          },
          { slaStatus: 'overdue' }
        );

        await RightsRequest.updateMany(
          {
            status: 'pending',
            slaDeadline: {
              $lt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
              $gt: now
            }
          },
          { slaStatus: 'due_soon' }
        );

        await RightsRequest.updateMany(
          {
            status: 'pending',
            slaDeadline: {
              $gt: new Date(now.getTime() + 24 * 60 * 60 * 1000)
            }
          },
          { slaStatus: 'on_track' }
        );
      } catch (cronError) {
        console.error('SLA updater failed', cronError.message);
      }
    });

    cron.schedule('0 * * * *', async () => {
      try {
        await expireOldSnapshots();
        console.log('Expired old rollback snapshots');
      } catch (cronError) {
        console.error('Rollback snapshot expiry failed', cronError.message);
      }
    });

    app.listen(env.port, () => {
      console.log(`Server running on http://localhost:${env.port}`);
    });
  } catch (error) {
    console.error('Failed to start server', error);
    process.exit(1);
  }
};

start();