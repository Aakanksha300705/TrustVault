import AuditLog from '../models/AuditLog.js';
import RollbackSnapshot from '../models/RollbackSnapshot.js';

export const getAuditLogs = async (req, res, next) => {
  try {
    const { module, severity, search } = req.query;
    const filter = {};

    if (module) filter.module = module;
    if (severity) filter.severity = severity;
    if (search) filter.action = { $regex: search, $options: 'i' };

    const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(100);

    const requestIds = logs
      .map((log) => log?.metadata?.requestId)
      .filter(Boolean);
    const inventoryIds = logs
      .map((log) => log?.metadata?.inventoryId)
      .filter(Boolean);

    const snapshots = await RollbackSnapshot.find({
      $or: [
        { originalRequestId: { $in: requestIds } },
        { originalInventoryId: { $in: inventoryIds } }
      ]
    })
      .sort({ createdAt: -1 })
      .select('originalRequestId originalInventoryId status expiresAt rollbackWindowHours createdAt');

    const requestMap = new Map();
    const inventoryMap = new Map();
    snapshots.forEach((snapshot) => {
      if (snapshot.originalRequestId && !requestMap.has(String(snapshot.originalRequestId))) {
        requestMap.set(String(snapshot.originalRequestId), snapshot);
      }
      if (snapshot.originalInventoryId && !inventoryMap.has(String(snapshot.originalInventoryId))) {
        inventoryMap.set(String(snapshot.originalInventoryId), snapshot);
      }
    });

    const rows = logs.map((log) => {
      const requestSnapshot = log?.metadata?.requestId ? requestMap.get(String(log.metadata.requestId)) : null;
      const inventorySnapshot = log?.metadata?.inventoryId ? inventoryMap.get(String(log.metadata.inventoryId)) : null;
      const snapshot = requestSnapshot || inventorySnapshot;

      return {
        ...log.toObject(),
        rollback: snapshot
          ? {
              snapshotId: snapshot._id,
              status: snapshot.status,
              expiresAt: snapshot.expiresAt,
              rollbackWindowHours: snapshot.rollbackWindowHours,
              isAvailable: snapshot.status === 'available' && new Date(snapshot.expiresAt) > new Date()
            }
          : null
      };
    });

    return res.json(rows);
  } catch (error) {
    next(error);
  }
};

export const getMyActivityLogs = async (req, res, next) => {
  try {
    const { action } = req.query;
    const filter = {
      $or: [
        { actor: req.user.fullName },
        { 'metadata.actorId': String(req.user._id) },
        { 'metadata.userEmail': req.user.email }
      ]
    };

    if (action) {
      filter.action = { $regex: `^${action}$`, $options: 'i' };
    }

    const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(200);
    return res.json(logs);
  } catch (error) {
    next(error);
  }
};
