import RightsRequest from '../models/RightsRequest.js';
import { generateLegalLetterText } from '../services/aiService.js';
import { generatePdfBuffer } from '../services/pdfService.js';

export const downloadLegalLetter = async (req, res, next) => {
  try {
    const { language = 'en' } = req.query;
    const request = await RightsRequest.findById(req.params.id).populate('user', 'fullName');

    if (!request) return res.status(404).json({ message: 'Request not found' });

    const body = await generateLegalLetterText({
      language,
      outcome: request.status,
      requestType: request.requestType,
      userName: request.user.fullName,
      note: request.resolutionNote
    });

    const pdf = await generatePdfBuffer('DPDP Rights Request Response', body);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=rights-response-${request._id}.pdf`);
    res.send(pdf);
  } catch (error) {
    next(error);
  }
};
