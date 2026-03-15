import RollbackSnapshot from '../models/RollbackSnapshot.js';
import User from '../models/User.js';
import DataInventory from '../models/DataInventory.js';
import RightsRequest from '../models/RightsRequest.js';
import AuditLog from '../models/AuditLog.js';

const toActorLabel = (user) => user?.fullName || user?.email || String(user?._id || 'System');

export const createSnapshot = async ({
  actionType,
  originalRequestId,
  originalInventoryId,
  affectedUserId,
  performedBy,
  snapshotData,
  rollbackWindowHours
}) => {
  const expiresAt = new Date(Date.now() + rollbackWindowHours * 60 * 60 * 1000);

  const snapshot = await RollbackSnapshot.create({
    actionType,
    originalRequestId,
    originalInventoryId,
    affectedUserId,
    performedBy,
    snapshotData,
    rollbackWindowHours,
    expiresAt,
    status: 'available'
  });

  return snapshot;
};

export const performRollback = async (snapshotId, adminId, rollbackReason) => {
  const snapshot = await RollbackSnapshot.findById(snapshotId);
  if (!snapshot) throw new Error('Snapshot not found');

  if (snapshot.status === 'rolled_back') {
    throw new Error('This action has already been rolled back');
  }

  if (new Date() > snapshot.expiresAt) {
    await RollbackSnapshot.findByIdAndUpdate(snapshotId, { status: 'expired' });
    throw new Error(
      `Rollback window has expired. Rollback was only available for ${snapshot.rollbackWindowHours} hours.`
    );
  }

  let rollbackResult = {};

  if (snapshot.actionType === 'correct') {
    const { field, oldValue } = snapshot.snapshotData || {};

    await User.findByIdAndUpdate(snapshot.affectedUserId, { [field]: oldValue });

    await RightsRequest.findByIdAndUpdate(snapshot.originalRequestId, {
      status: 'rolled_back',
      processingNote: `Rolled back by admin on ${new Date().toLocaleString()}`
    });

    rollbackResult = {
      message: `${field} restored to: ${oldValue}`,
      field,
      restoredValue: oldValue
    };
  }

  if (snapshot.actionType === 'delete') {
    const { deletedFields = {}, flags = {} } = snapshot.snapshotData || {};
    const updateObj = {};

    Object.keys(deletedFields).forEach((field) => {
      updateObj[field] = deletedFields[field];
    });

    if (flags.wasSoftDeleted) {
      updateObj.isDeleted = false;
      updateObj.deletedAt = null;
      updateObj.isActive = true;
      if (flags.previousFullName !== undefined) {
        updateObj.fullName = flags.previousFullName;
      }
    }

    await User.findByIdAndUpdate(snapshot.affectedUserId, updateObj);

    await RightsRequest.findByIdAndUpdate(snapshot.originalRequestId, {
      status: 'rolled_back',
      processingNote: `Deletion rolled back by admin on ${new Date().toLocaleString()}`
    });

    rollbackResult = {
      message: 'Deleted fields restored successfully',
      restoredFields: Object.keys(deletedFields),
      restoredValues: deletedFields
    };
  }

  if (snapshot.actionType === 'inventory') {
    const { previousInventory } = snapshot.snapshotData || {};
    const { _id, __v, createdAt, updatedAt, ...safeInventory } = previousInventory || {};

    await DataInventory.findByIdAndUpdate(snapshot.originalInventoryId, safeInventory);

    rollbackResult = {
      message: 'Data inventory restored to previous state',
      inventoryId: snapshot.originalInventoryId
    };
  }

  await RollbackSnapshot.findByIdAndUpdate(snapshotId, {
    status: 'rolled_back',
    rolledBackBy: adminId,
    rolledBackAt: new Date(),
    rollbackReason
  });

  const [adminUser, affectedUser] = await Promise.all([
    User.findById(adminId).select('fullName email'),
    User.findById(snapshot.affectedUserId).select('fullName email _id')
  ]);

  await AuditLog.create({
    actor: toActorLabel(adminUser),
    action: 'rollback_performed',
    module: snapshot.actionType === 'inventory' ? 'data_discovery' : 'rights_request',
    severity: 'high',
    details: `Rollback performed for ${snapshot.actionType} action. Reason: ${rollbackReason}. Result: ${rollbackResult.message}`,
    metadata: {
      actorId: String(adminId),
      affectedUserId: String(snapshot.affectedUserId),
      snapshotId: String(snapshot._id),
      actionType: snapshot.actionType,
      rollbackReason,
      rollbackResult
    }
  });

  await AuditLog.create({
    actor: affectedUser?.fullName || 'System',
    action: 'data_change_reversed',
    module: snapshot.actionType === 'inventory' ? 'data_discovery' : 'rights_request',
    severity: 'medium',
    details: `↩️ Data Change Reversed\nYour data was recently changed and has been reversed by the administrator.\nWhat was restored: ${rollbackResult.message}\nRestored on: ${new Date().toLocaleString()}\nReason: ${rollbackReason}\nIf you have questions contact your Data Protection Officer.`,
    metadata: {
      actorId: String(snapshot.affectedUserId),
      userEmail: affectedUser?.email || '',
      source: 'rollback_system',
      snapshotId: String(snapshot._id),
      actionType: snapshot.actionType,
      rollbackReason,
      restored: rollbackResult
    }
  });

  return rollbackResult;
};

export const getAvailableRollbacks = async () =>
  RollbackSnapshot.find({
    status: 'available',
    expiresAt: { $gt: new Date() }
  })
    .populate('affectedUserId', 'fullName email employeeId departmentName department')
    .populate('performedBy', 'fullName email role')
    .populate('rolledBackBy', 'fullName email role')
    .sort({ createdAt: -1 });

export const getAllRollbacks = async () =>
  RollbackSnapshot.find({})
    .populate('affectedUserId', 'fullName email employeeId departmentName department')
    .populate('performedBy', 'fullName email role')
    .populate('rolledBackBy', 'fullName email role')
    .sort({ createdAt: -1 })
    .limit(500);

export const getRollbackHistory = async () =>
  RollbackSnapshot.find({ status: { $in: ['rolled_back', 'expired'] } })
    .populate('affectedUserId', 'fullName email employeeId departmentName department')
    .populate('performedBy', 'fullName email role')
    .populate('rolledBackBy', 'fullName email role')
    .sort({ updatedAt: -1 })
    .limit(500);

export const expireOldSnapshots = async () => {
  await RollbackSnapshot.updateMany(
    {
      status: 'available',
      expiresAt: { $lt: new Date() }
    },
    { status: 'expired' }
  );
};
