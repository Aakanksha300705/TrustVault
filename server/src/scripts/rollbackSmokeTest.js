import '../config/env.js';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import RightsRequest from '../models/RightsRequest.js';
import DataInventory from '../models/DataInventory.js';
import RollbackSnapshot from '../models/RollbackSnapshot.js';
import { processCorrectRequest, processDeleteRequest } from '../services/rightsActionService.js';
import { createSnapshot, performRollback } from '../services/rollbackService.js';

const log = (msg) => console.log(`[SMOKE] ${msg}`);

const ensureAdmin = async () => {
  const admin = await User.findOne({ role: 'admin' });
  if (!admin) throw new Error('No admin user found');
  return admin;
};

const ensureEndUser = async () => {
  const user = await User.findOne({ role: 'end_user' });
  if (!user) throw new Error('No end_user found');
  return user;
};

const runCorrectRollback = async (admin, user) => {
  const originalAddress = user.address || 'Pune';
  const changedAddress = `SmokeAddr-${Date.now()}`;

  await User.findByIdAndUpdate(user._id, { address: originalAddress });

  const request = await RightsRequest.create({
    user: user._id,
    requestText: `Please correct my address to ${changedAddress}`,
    type: 'correct',
    status: 'pending',
    extractedField: 'address',
    extractedNewValue: changedAddress,
    aiConfidence: 10,
    autoProcess: false
  });

  await processCorrectRequest(user._id, request._id, 'address', changedAddress, {
    isAutoProcessed: false,
    actorId: admin._id,
    adminName: admin.fullName
  });

  const snapshot = await RollbackSnapshot.findOne({
    actionType: 'correct',
    originalRequestId: request._id,
    status: 'available'
  }).sort({ createdAt: -1 });

  if (!snapshot) throw new Error('Correct snapshot not created');

  await performRollback(snapshot._id, admin._id, 'Smoke test: revert correct change');

  const updatedUser = await User.findById(user._id);
  const updatedRequest = await RightsRequest.findById(request._id);

  if (updatedUser.address !== originalAddress) {
    throw new Error(`Correct rollback failed. Expected address=${originalAddress}, got=${updatedUser.address}`);
  }

  if (updatedRequest.status !== 'rolled_back') {
    throw new Error(`Correct request status not rolled_back. Got=${updatedRequest.status}`);
  }

  log('✅ CORRECT rollback passed');
};

const runDeleteRollback = async (admin, user) => {
  const originalReligion = user.religion || 'Hindu';
  const originalBlood = user.bloodGroup || 'O+';

  await User.findByIdAndUpdate(user._id, {
    religion: originalReligion,
    bloodGroup: originalBlood
  });

  const request = await RightsRequest.create({
    user: user._id,
    requestText: 'Please delete my religion and blood group',
    type: 'delete',
    status: 'pending',
    extractedFields: ['religion', 'bloodGroup'],
    fullDeletion: false,
    aiConfidence: 10,
    autoProcess: false
  });

  await processDeleteRequest(user._id, request._id, ['religion', 'bloodGroup'], false, admin._id, admin.fullName);

  const deletedUser = await User.findById(user._id);
  if (!(deletedUser.religion === null && deletedUser.bloodGroup === null)) {
    throw new Error('Delete action did not null fields before rollback');
  }

  const snapshot = await RollbackSnapshot.findOne({
    actionType: 'delete',
    originalRequestId: request._id,
    status: 'available'
  }).sort({ createdAt: -1 });

  if (!snapshot) throw new Error('Delete snapshot not created');

  await performRollback(snapshot._id, admin._id, 'Smoke test: revert delete change');

  const restoredUser = await User.findById(user._id);
  const updatedRequest = await RightsRequest.findById(request._id);

  if (restoredUser.religion !== originalReligion || restoredUser.bloodGroup !== originalBlood) {
    throw new Error(
      `Delete rollback failed. Expected religion=${originalReligion}, bloodGroup=${originalBlood}, got religion=${restoredUser.religion}, bloodGroup=${restoredUser.bloodGroup}`
    );
  }

  if (updatedRequest.status !== 'rolled_back') {
    throw new Error(`Delete request status not rolled_back. Got=${updatedRequest.status}`);
  }

  log('✅ DELETE rollback passed');
};

const runInventoryRollback = async (admin) => {
  let inventory = await DataInventory.findOne({ ownerDepartment: 'HR' });

  if (!inventory) {
    inventory = await DataInventory.create({
      datasetName: 'HR Employee Records',
      sourceType: 'schema',
      ownerDepartment: 'HR',
      columns: [
        { name: 'name', type: 'string', classification: 'pii' },
        { name: 'email', type: 'string', classification: 'pii' }
      ],
      overallClassification: 'pii',
      encryptionEnabled: false,
      consentCoveragePercent: 60
    });
  }

  const previousName = inventory.datasetName;

  const snapshot = await createSnapshot({
    actionType: 'inventory',
    originalInventoryId: inventory._id,
    affectedUserId: admin._id,
    performedBy: admin._id,
    snapshotData: { previousInventory: inventory.toObject() },
    rollbackWindowHours: 168
  });

  const changedName = `HR Employee Records Updated ${Date.now()}`;
  await DataInventory.findByIdAndUpdate(inventory._id, { datasetName: changedName });

  await performRollback(snapshot._id, admin._id, 'Smoke test: revert inventory update');

  const restoredInventory = await DataInventory.findById(inventory._id);
  if (restoredInventory.datasetName !== previousName) {
    throw new Error(`Inventory rollback failed. Expected datasetName=${previousName}, got=${restoredInventory.datasetName}`);
  }

  log('✅ INVENTORY rollback passed');
};

const main = async () => {
  await connectDB();

  const admin = await ensureAdmin();
  const endUser = await ensureEndUser();

  log(`Admin: ${admin.fullName} | End user: ${endUser.fullName}`);

  await runCorrectRollback(admin, endUser);
  await runDeleteRollback(admin, endUser);
  await runInventoryRollback(admin);

  log('🎉 All rollback smoke tests passed');
};

main()
  .then(async () => {
    await mongoose.connection.close();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('[SMOKE] ❌', error.message);
    await mongoose.connection.close();
    process.exit(1);
  });
