import mongoose from 'mongoose'

const { Schema, model } = mongoose
const ref = (name, required = true) => ({ type: Schema.Types.ObjectId, ref: name, required })
const timestamps = true

export const User = model('User', new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['EMPLOYEE', 'MANAGER', 'HR_ADMIN'], default: 'EMPLOYEE', index: true },
  status: { type: String, enum: ['ACTIVE', 'LOCKED', 'SEPARATED'], default: 'ACTIVE', index: true },
  mandatoryPoliciesSigned: { type: Boolean, default: false, index: true },
  lastLoginAt: Date
}, { timestamps }))

export const AuthSession = model('AuthSession', new Schema({
  user: ref('User'), tokenHash: { type: String, required: true, unique: true, index: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { timestamps }))

export const Notification = model('Notification', new Schema({
  user: ref('User'), title: { type: String, required: true }, message: { type: String, default: '' },
  category: { type: String, default: 'GENERAL' }, resourcePath: String, readAt: Date
}, { timestamps }))
Notification.schema.index({ user: 1, readAt: 1, createdAt: -1 })

export const Employee = model('Employee', new Schema({
  user: ref('User'), employeeCode: { type: String, required: true, unique: true, index: true },
  firstName: { type: String, required: true }, lastName: { type: String, required: true },
  email: { type: String, required: true, lowercase: true, index: true },
  designation: String, department: { type: String, index: true }, branch: String,
  manager: { type: Schema.Types.ObjectId, ref: 'Employee', default: null, index: true },
  ancestors: [{ type: Schema.Types.ObjectId, ref: 'Employee' }],
  joiningDate: Date, lifecycleStatus: { type: String, enum: ['ACTIVE', 'ON_NOTICE', 'SEPARATED'], default: 'ACTIVE', index: true },
  workMode: { type: String, enum: ['OFFICE', 'REMOTE', 'HYBRID'], default: 'OFFICE' },
  avatarUrl: String, phone: String, dateOfBirth: Date
}, { timestamps }))
Employee.schema.index({ ancestors: 1 })

export const Policy = model('Policy', new Schema({
  title: { type: String, required: true }, version: { type: String, required: true }, documentUrl: String,
  fileName: String, mimeType: String, fileContent: { type: Buffer, select: false },
  isMandatory: { type: Boolean, default: true, index: true }, isActive: { type: Boolean, default: true, index: true }, effectiveDate: Date,
  audience: [{ type: String, enum: ['EMPLOYEE', 'MANAGER', 'HR_ADMIN'] }]
}, { timestamps }))

export const PolicyAcknowledgment = model('PolicyAcknowledgment', new Schema({
  policy: ref('Policy'), employee: ref('Employee'), signedAt: { type: Date, default: Date.now }, ipAddress: String, policyVersion: String
}, { timestamps }))
PolicyAcknowledgment.schema.index({ policy: 1, employee: 1 }, { unique: true })

export const AttendanceLog = model('AttendanceLog', new Schema({
  employee: ref('Employee'), workDate: { type: Date, required: true }, clockIn: Date, clockOut: Date,
  workMode: { type: String, enum: ['OFFICE', 'REMOTE', 'HYBRID'] }, status: { type: String, enum: ['PRESENT', 'LATE', 'HALF_DAY', 'ABSENT', 'HOLIDAY', 'ANOMALY_PENDING_REGULARIZATION'], default: 'PRESENT', index: true },
  productiveMinutes: Number, source: { type: String, enum: ['WEB', 'BIOMETRIC', 'RFID', 'ADMIN'], default: 'WEB' }
}, { timestamps }))
AttendanceLog.schema.index({ employee: 1, workDate: 1 }, { unique: true })

export const RegularizationRequest = model('RegularizationRequest', new Schema({
  attendanceLog: ref('AttendanceLog'), employee: ref('Employee'), reason: { type: String, required: true },
  status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING', index: true }, approver: ref('Employee', false), remarks: String, resolvedAt: Date
}, { timestamps }))

export const LeaveBalance = model('LeaveBalance', new Schema({
  employee: ref('Employee'), leaveType: { type: String, enum: ['PL', 'CL', 'SL', 'LOP'], required: true }, allocatedDays: { type: Number, default: 0 }, usedDays: { type: Number, default: 0 }, fiscalYear: { type: Number, required: true }
}, { timestamps }))
LeaveBalance.schema.index({ employee: 1, leaveType: 1, fiscalYear: 1 }, { unique: true })

export const LeaveRequest = model('LeaveRequest', new Schema({
  employee: ref('Employee'), leaveType: { type: String, enum: ['PL', 'CL', 'SL', 'LOP'], required: true }, startDate: Date, endDate: Date, totalDays: Number,
  reason: String, status: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'], default: 'PENDING', index: true }, approvedBy: ref('Employee', false), resolvedAt: Date
}, { timestamps }))
LeaveRequest.schema.index({ employee: 1, startDate: 1, endDate: 1 })

export const DocumentRecord = model('DocumentRecord', new Schema({
  employee: ref('Employee'), category: { type: String, enum: ['KYC', 'PAYSLIP', 'TAX', 'CONTRACT', 'LETTER'], required: true }, documentType: String, fileUrl: String, storageKey: String,
  fileName: String, mimeType: String, fileContent: { type: Buffer, select: false },
  verificationStatus: { type: String, enum: ['PENDING', 'VERIFIED', 'REJECTED'], default: 'PENDING', index: true }, verifiedBy: ref('User', false), rejectionReason: String
}, { timestamps }))

export const UnifiedRequest = model('UnifiedRequest', new Schema({
  employee: ref('Employee'), requestType: { type: String, enum: ['LEAVE', 'REGULARIZATION', 'LETTER', 'EXPENSE', 'SEPARATION', 'ASSET'], required: true, index: true }, referenceId: { type: Schema.Types.ObjectId, required: true },
  currentStatus: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED', 'READY'], default: 'PENDING', index: true }, assignedApprover: ref('Employee', false), slaDeadline: Date, resolvedAt: Date
}, { timestamps }))

export const Goal = model('Goal', new Schema({
  employee: ref('Employee'), fiscalYear: { type: Number, required: true, index: true }, title: String, description: String, targetMetric: String, weightagePercent: Number, currentProgress: { type: Number, default: 0 }, managerApprovalStatus: { type: String, enum: ['PENDING', 'APPROVED', 'CHANGES_REQUESTED'], default: 'PENDING' }
}, { timestamps }))
export const GoalEvaluation = model('GoalEvaluation', new Schema({ goal: ref('Goal'), cyclePhase: { type: String, enum: ['MID_YEAR', 'ANNUAL'] }, selfScore: Number, managerScore: Number, calibratedScore: Number, feedbackComments: String, evaluatedAt: Date }, { timestamps }))

export const Award = model('Award', new Schema({ title: String, description: String, badgeIconUrl: String, defaultPoints: Number, category: String, isActive: { type: Boolean, default: true } }, { timestamps }))
export const Recognition = model('Recognition', new Schema({ recipient: ref('Employee'), sender: ref('Employee'), award: ref('Award'), pointsAwarded: Number, citation: String, awardedAt: { type: Date, default: Date.now } }, { timestamps }))
export const RewardWallet = model('RewardWallet', new Schema({ employee: { ...ref('Employee'), unique: true }, currentBalance: { type: Number, default: 0 }, lifetimeEarned: { type: Number, default: 0 }, lifetimeRedeemed: { type: Number, default: 0 } }, { timestamps }))
export const RewardsLedger = model('RewardsLedger', new Schema({ employee: ref('Employee'), transactionType: { type: String, enum: ['CREDIT', 'DEBIT'] }, points: Number, reasonCategory: String, referenceId: Schema.Types.ObjectId }, { timestamps }))
export const RedemptionCatalog = model('RedemptionCatalog', new Schema({ itemName: String, category: { type: String, enum: ['GIFT_CARD', 'MERCHANDISE', 'PERK'] }, pointCost: Number, stockQuantity: Number, isActive: { type: Boolean, default: true } }, { timestamps }))

export const ReliefCampaign = model('ReliefCampaign', new Schema({ title: String, beneficiaryEmployee: ref('Employee'), targetAmount: Number, raisedAmount: { type: Number, default: 0 }, status: { type: String, enum: ['DRAFT', 'ACTIVE', 'CLOSED'], default: 'DRAFT', index: true }, startDate: Date, endDate: Date, description: String }, { timestamps }))
export const CampaignDonation = model('CampaignDonation', new Schema({ campaign: ref('ReliefCampaign'), donorEmployee: ref('Employee'), pledgeAmount: Number, paymentMethod: { type: String, enum: ['ONE_TIME', 'PAYROLL_DEDUCTION'] }, payrollCycleMonth: String, deductionStatus: { type: String, enum: ['PENDING', 'QUEUED', 'COMPLETED', 'FAILED'], default: 'PENDING' } }, { timestamps }))
export const DisbursementRecord = model('DisbursementRecord', new Schema({ campaign: ref('ReliefCampaign'), disbursedAmount: Number, disbursementDate: Date, proofFileUrl: String, authorizedBy: ref('User') }, { timestamps }))

export const SocialInitiative = model('SocialInitiative', new Schema({ title: String, category: String, description: String, startDate: Date, endDate: Date, volunteerCap: Number, impactPointsAwarded: Number, status: { type: String, enum: ['DRAFT', 'PUBLISHED', 'COMPLETED'], default: 'DRAFT', index: true } }, { timestamps }))
export const InitiativeParticipant = model('InitiativeParticipant', new Schema({ initiative: ref('SocialInitiative'), employee: ref('Employee'), hoursLogged: Number, proofDocUrl: String, verificationStatus: { type: String, enum: ['PENDING', 'VERIFIED', 'REJECTED'], default: 'PENDING' }, verifiedBy: ref('User', false) }, { timestamps }))

export const TravelRequest = model('TravelRequest', new Schema({ employee: ref('Employee'), destination: String, startDate: Date, endDate: Date, purpose: String, advanceRequested: Number, advanceApproved: Number, status: { type: String, enum: ['DRAFT', 'PENDING', 'MANAGER_APPROVED', 'FINANCE_APPROVED', 'REJECTED', 'SETTLED'], default: 'DRAFT', index: true }, approver: ref('Employee', false) }, { timestamps }))
export const ExpenseReport = model('ExpenseReport', new Schema({ travelRequest: ref('TravelRequest'), employee: ref('Employee'), totalAmount: Number, currency: { type: String, default: 'INR' }, status: { type: String, enum: ['DRAFT', 'SUBMITTED', 'MANAGER_APPROVED', 'FINANCE_AUDIT', 'APPROVED', 'REJECTED', 'PAID'], default: 'DRAFT', index: true }, managerApprovedAt: Date, financeApprovedAt: Date }, { timestamps }))
export const ExpenseItem = model('ExpenseItem', new Schema({ report: ref('ExpenseReport'), category: String, amount: Number, taxAmount: Number, receiptUrl: String, receiptHash: { type: String, index: true }, currency: String, conversionRate: Number }, { timestamps }))

export const SeparationRecord = model('SeparationRecord', new Schema({ employee: ref('Employee'), resignationDate: Date, lwd: Date, noticeWaiverDays: Number, clearanceStatus: { type: String, enum: ['PENDING', 'IN_PROGRESS', 'CLEARED'], default: 'PENDING' }, fnfStatus: { type: String, enum: ['PENDING', 'PROCESSING', 'COMPLETED'], default: 'PENDING' } }, { timestamps }))
export const ClearanceTask = model('ClearanceTask', new Schema({ separation: ref('SeparationRecord'), department: { type: String, enum: ['MANAGER', 'IT', 'ADMIN', 'FINANCE'] }, assignedTo: ref('User', false), status: { type: String, enum: ['PENDING', 'COMPLETED', 'BLOCKED'], default: 'PENDING' }, remarks: String, completedAt: Date }, { timestamps }))

export const AuditLog = model('AuditLog', new Schema({ actor: ref('User', false), action: { type: String, required: true }, resourceType: String, resourceId: Schema.Types.ObjectId, payload: Schema.Types.Mixed, ipAddress: String }, { timestamps }))
AuditLog.schema.index({ createdAt: -1 })
