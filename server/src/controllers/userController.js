import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { decrypt, maskAadhaar, maskPan, maskBankAccount } from '../utils/encryption.js';

export const sanitizeUser = (user) => {
  const userObj = user?.toObject ? user.toObject() : { ...user };

  delete userObj.password;

  if (userObj.aadhaar) {
    userObj.aadhaar = maskAadhaar(decrypt(userObj.aadhaar));
  }
  if (userObj.pan) {
    userObj.pan = maskPan(decrypt(userObj.pan));
  }
  if (userObj.bankAccount) {
    userObj.bankAccount = maskBankAccount(decrypt(userObj.bankAccount));
  }

  return userObj;
};

export const getMyProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    return res.json(sanitizeUser(user));
  } catch (error) {
    next(error);
  }
};

export const updateMyProfile = async (req, res, next) => {
  try {
    const { fullName, phone, address } = req.body;

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (fullName !== undefined) user.fullName = String(fullName).trim();
    if (phone !== undefined) user.phone = String(phone).trim();
    if (address !== undefined) user.address = String(address).trim();

    await user.save();

    const sanitized = sanitizeUser(user);

    return res.json({
      id: sanitized._id,
      fullName: sanitized.fullName,
      email: sanitized.email,
      role: sanitized.role,
      department: sanitized.department,
      phone: sanitized.phone || '',
      address: sanitized.address || '',
      aadhaar: sanitized.aadhaar || '—',
      pan: sanitized.pan || '—',
      bankAccount: sanitized.bankAccount || '—'
    });
  } catch (error) {
    next(error);
  }
};

export const changeMyPassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'currentPassword and newPassword are required' });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) return res.status(400).json({ message: 'Current password is incorrect' });

    user.password = await bcrypt.hash(newPassword, 10);
    await user.save();

    return res.json({ message: 'Password changed successfully' });
  } catch (error) {
    next(error);
  }
};
