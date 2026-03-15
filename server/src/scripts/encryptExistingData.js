import dotenv from 'dotenv';

dotenv.config();

import mongoose from 'mongoose';
import User from '../models/User.js';
import { encrypt, isEncrypted } from '../utils/encryption.js';
import { env } from '../config/env.js';

const migrate = async () => {
  await mongoose.connect(env.mongoUri);
  console.log('Connected to MongoDB');

  const users = await User.find({});
  console.log(`Found ${users.length} users to check`);

  let encryptedCount = 0;
  let skipped = 0;

  for (const user of users) {
    let changed = false;

    if (user.aadhaar && !isEncrypted(user.aadhaar)) {
      user.aadhaar = encrypt(user.aadhaar);
      changed = true;
    }

    if (user.pan && !isEncrypted(user.pan)) {
      user.pan = encrypt(user.pan);
      changed = true;
    }

    if (user.bankAccount && !isEncrypted(user.bankAccount)) {
      user.bankAccount = encrypt(user.bankAccount);
      changed = true;
    }

    if (changed) {
      await User.updateOne(
        { _id: user._id },
        {
          aadhaar: user.aadhaar,
          pan: user.pan,
          bankAccount: user.bankAccount
        }
      );
      encryptedCount += 1;
      console.log(`✅ Encrypted: ${user.fullName}`);
    } else {
      skipped += 1;
      console.log(`⏭️ Already encrypted: ${user.fullName}`);
    }
  }

  console.log('==========================================');
  console.log('Migration complete!');
  console.log(`Encrypted: ${encryptedCount} users`);
  console.log(`Skipped: ${skipped} users`);
  console.log('==========================================');

  await mongoose.disconnect();
};

migrate().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exit(1);
});
