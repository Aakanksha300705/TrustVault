import mongoose from 'mongoose';
import { encrypt, decrypt, isEncrypted, maskAadhaar, maskPan, maskBankAccount } from '../utils/encryption.js';

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true },
    role: {
      type: String,
      enum: ['admin', 'data_officer', 'end_user'],
      required: true
    },
    department: { type: String, default: 'General' },
    phone: { type: String, default: '' },
    aadhaar: { type: String, default: '' },
    dob: { type: String, default: '' },
    address: { type: String, default: '' },
    pan: { type: String, default: '' },
    salary: { type: Number, default: 0 },
    bankAccount: { type: String, default: '' },
    upi: { type: String, default: '' },
    bloodGroup: { type: String, default: '' },
    religion: { type: String, default: '' },
    emergencyContact: { type: String, default: '' },
    employeeId: { type: String, default: '' },
    jobTitle: { type: String, default: '' },
    departmentName: { type: String, default: '' },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

userSchema.pre('save', function saveEncryptHook(next) {
  try {
    if (this.isModified('aadhaar') && this.aadhaar && !isEncrypted(this.aadhaar)) {
      this.aadhaar = encrypt(this.aadhaar);
    }

    if (this.isModified('pan') && this.pan && !isEncrypted(this.pan)) {
      this.pan = encrypt(this.pan);
    }

    if (this.isModified('bankAccount') && this.bankAccount && !isEncrypted(this.bankAccount)) {
      this.bankAccount = encrypt(this.bankAccount);
    }

    next();
  } catch (error) {
    next(error);
  }
});

userSchema.pre('findOneAndUpdate', function findOneAndUpdateEncryptHook(next) {
  try {
    const update = this.getUpdate() || {};

    const applyEncryption = (target) => {
      if (!target || typeof target !== 'object') return;

      if (target.aadhaar && !isEncrypted(target.aadhaar)) {
        target.aadhaar = encrypt(target.aadhaar);
      }

      if (target.pan && !isEncrypted(target.pan)) {
        target.pan = encrypt(target.pan);
      }

      if (target.bankAccount && !isEncrypted(target.bankAccount)) {
        target.bankAccount = encrypt(target.bankAccount);
      }
    };

    applyEncryption(update);
    applyEncryption(update.$set);

    this.setUpdate(update);

    next();
  } catch (error) {
    next(error);
  }
});

userSchema.methods.getDecryptedFields = function getDecryptedFields() {
  return {
    aadhaar: decrypt(this.aadhaar),
    pan: decrypt(this.pan),
    bankAccount: decrypt(this.bankAccount)
  };
};

userSchema.methods.getMaskedFields = function getMaskedFields() {
  return {
    aadhaar: maskAadhaar(decrypt(this.aadhaar)),
    pan: maskPan(decrypt(this.pan)),
    bankAccount: maskBankAccount(decrypt(this.bankAccount))
  };
};

export default mongoose.model('User', userSchema);
