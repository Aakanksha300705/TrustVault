import RightsRequest from '../models/RightsRequest.js';
import { classifyRightsRequest, generateLegalLetterText } from '../services/aiService.js';

const queueMap = {
  access: 'Data Governance',
  correct: 'Customer Operations',
  delete: 'Security & Compliance',
  portability: 'Platform Engineering'
};

export const createRightsRequest = async (req, res, next) => {
  try {
    const { requestText } = req.body;
    const requestType = await classifyRightsRequest(requestText);

    const request = await RightsRequest.create({
      user: req.user._id,
      requestText,
      requestType,
      departmentQueue: queueMap[requestType] || 'Data Governance',
      status: 'pending'
    });

    return res.status(201).json(request);
  } catch (error) {
    next(error);
  }
};

export const getRightsRequests = async (req, res, next) => {
  try {
    const filter = req.user.role === 'end_user' ? { user: req.user._id } : {};
    const requests = await RightsRequest.find(filter).populate('user', 'fullName email').sort({ createdAt: -1 });
    return res.json(requests);
  } catch (error) {
    next(error);
  }
};

export const updateRightsRequestStatus = async (req, res, next) => {
  try {
    const { status, resolutionNote = '' } = req.body;
    const request = await RightsRequest.findById(req.params.id).populate('user', 'fullName');
    if (!request) return res.status(404).json({ message: 'Request not found' });

    request.status = status;
    request.resolutionNote = resolutionNote;

    if (['approved', 'rejected'].includes(status)) {
      const letter = await generateLegalLetterText({
        language: 'en',
        outcome: status,
        requestType: request.requestType,
        userName: request.user.fullName,
        note: resolutionNote
      });
      request.legalLetter = letter;
    }

    await request.save();

    // TODO: add SLA timers and escalation hooks for overdue queues.
    return res.json(request);
  } catch (error) {
    next(error);
  }
};
