import { getAllRollbacks, getAvailableRollbacks, getRollbackHistory, performRollback } from '../services/rollbackService.js';

export const listAllRollbacks = async (req, res, next) => {
  try {
    const items = await getAllRollbacks();
    return res.json(items);
  } catch (error) {
    next(error);
  }
};

export const listAvailableRollbacks = async (req, res, next) => {
  try {
    const items = await getAvailableRollbacks();
    return res.json(items);
  } catch (error) {
    next(error);
  }
};

export const rollbackBySnapshot = async (req, res, next) => {
  try {
    const rollbackReason = String(req.body?.rollbackReason || '').trim();
    if (!rollbackReason) {
      return res.status(400).json({ message: 'rollbackReason is required' });
    }

    const result = await performRollback(req.params.snapshotId, req.user._id, rollbackReason);
    return res.json(result);
  } catch (error) {
    if (error.message?.includes('expired')) {
      return res.status(400).json({ message: error.message });
    }
    if (error.message?.includes('already been rolled back')) {
      return res.status(400).json({ message: error.message });
    }
    if (error.message?.includes('Snapshot not found')) {
      return res.status(404).json({ message: error.message });
    }
    next(error);
  }
};

export const listRollbackHistory = async (req, res, next) => {
  try {
    const items = await getRollbackHistory();
    return res.json(items);
  } catch (error) {
    next(error);
  }
};
