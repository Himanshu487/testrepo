import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import { AuthSession, Award, CampaignDonation, DocumentRecord, Employee, ExpenseReport, Goal, InitiativeParticipant, LeaveBalance, LeaveRequest, Notification, Policy, PolicyAcknowledgment, Recognition, RedemptionCatalog, ReliefCampaign, RegularizationRequest, RewardWallet, SocialInitiative, TravelRequest, User, AttendanceLog, AuditLog } from './models.js'
import { createSessionToken, hashPassword, hashSessionToken, publicUser, verifyPassword } from './auth.js'
import { connectDatabase } from './db.js'

dotenv.config()
const app = express()
let databaseReady = false
const configuredOrigins = (process.env.CLIENT_ORIGIN || '').split(',').map(origin => origin.trim()).filter(Boolean)
const localOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173']
const deployedOrigins = ['https://keen-biscochitos-f918e1.netlify.app']
app.use(cors({ origin: [...new Set([...localOrigins, ...deployedOrigins, ...configuredOrigins])] }))
app.use(express.json({ limit: '6mb' }))

const employee = { id: 'EMP-1042', name: 'Aarav Mehta', role: 'Product Designer', department: 'Digital Experience', manager: 'Priya Shah', location: 'Bengaluru', status: 'Active' }
const requests = [
  { id: 'REQ-2381', type: 'Leave application', title: 'Casual Leave · 20–21 Dec', status: 'Pending', date: '03 Dec 2026', icon: 'calendar' },
  { id: 'REQ-2378', type: 'Regularization', title: 'Missed clock-out · 28 Nov', status: 'Approved', date: '02 Dec 2026', icon: 'clock' },
  { id: 'REQ-2369', type: 'Letter request', title: 'Employment verification', status: 'Ready', date: '30 Nov 2026', icon: 'file' }
]
const policies = [
  { id: 'POL-001', title: 'Code of Conduct', version: '3.2', mandatory: true, effectiveDate: '2026-12-01' },
  { id: 'POL-002', title: 'IT & Data Security', version: '4.0', mandatory: true, effectiveDate: '2026-12-01' },
  { id: 'POL-003', title: 'Workplace Guidelines', version: '2.8', mandatory: true, effectiveDate: '2026-12-01' },
  { id: 'POL-004', title: 'Leave Rules', version: '5.1', mandatory: true, effectiveDate: '2026-12-01' }
]
const leaveBalances = [
  { leaveType: 'Paid Leave', allocated: 18, used: 6, available: 12 },
  { leaveType: 'Casual Leave', allocated: 8, used: 3, available: 5 },
  { leaveType: 'Sick Leave', allocated: 10, used: 1, available: 9 },
  { leaveType: 'Loss of Pay', allocated: 0, used: 0, available: 0 }
]
const adminSummary = { headcount: 248, presentToday: 218, pendingApprovals: 14, policyCompliance: 98, departments: 12 }
const policySeeds = [['Code of Conduct', '3.2'], ['IT & Data Security', '4.0'], ['Workplace Guidelines', '2.8'], ['Leave Rules', '5.1']]
const rewardSeeds = [['Coffee voucher', 'GIFT_CARD', 250], ['Wellbeing day', 'PERK', 500], ['TiA People hoodie', 'MERCHANDISE', 800]]
const initiativeSeeds = [
  ['Tree plantation drive', 'Environment', 'Join the local planting day and log your volunteer hours.', 4],
  ['Green office pledge', 'Sustainability', 'Make a small change to reduce your office footprint.', 2]
]

app.get('/api/health', (_, res) => res.json({ ok: true, service: 'TiA People API', database: databaseReady ? 'connected' : 'fallback-memory', databaseName: process.env.MONGODB_DB || 'tia_people' }))

function makeEmployeeCode() {
  return `EMP-${Date.now().toString().slice(-6)}${Math.floor(Math.random() * 90 + 10)}`
}

function isTangentiaEmail(email) {
  return /^\S+@tangentia\.com$/i.test(email)
}

async function startSession(user, res, status = 200) {
  const token = createSessionToken()
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  await AuthSession.create({ user: user._id, tokenHash: hashSessionToken(token), expiresAt })
  const employee = await Employee.findOne({ user: user._id }).lean()
  return res.status(status).json({ token, expiresAt, user: publicUser(user, employee) })
}

app.post('/api/auth/signup', async (req, res) => {
  if (!databaseReady) return res.status(503).json({ error: 'Account creation requires an active MongoDB connection.' })
  const firstName = typeof req.body.firstName === 'string' ? req.body.firstName.trim() : ''
  const lastName = typeof req.body.lastName === 'string' ? req.body.lastName.trim() : ''
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''
  const password = typeof req.body.password === 'string' ? req.body.password : ''
  if (!firstName || !lastName || !isTangentiaEmail(email) || password.length < 8) {
    return res.status(400).json({ error: 'Use your @tangentia.com work email, enter your first and last name, and choose a password of at least 8 characters.' })
  }
  try {
    if (await User.exists({ email })) return res.status(409).json({ error: 'An account with this email already exists.' })
    const user = await User.create({ email, passwordHash: await hashPassword(password), role: 'EMPLOYEE' })
    let person
    try {
      const managerEmail = String(process.env.DEFAULT_MANAGER_EMAIL || 'manager@tangentia.com').trim().toLowerCase()
      const managerUser = email === managerEmail ? null : await User.findOne({ email: managerEmail, role: 'MANAGER', status: 'ACTIVE' }).select('_id').lean()
      const manager = managerUser && await Employee.findOne({ user: managerUser._id }).select('_id ancestors').lean()
      person = await Employee.create({ user: user._id, employeeCode: makeEmployeeCode(), firstName, lastName, email, designation: 'Employee', department: 'General', lifecycleStatus: 'ACTIVE', manager: manager?._id || null, ancestors: manager ? [...(manager.ancestors || []), manager._id] : [] })
    } catch (error) {
      await User.deleteOne({ _id: user._id })
      throw error
    }
    const fiscalYear = new Date().getFullYear()
    await LeaveBalance.insertMany([
      { employee: person._id, leaveType: 'PL', allocatedDays: 18, usedDays: 0, fiscalYear },
      { employee: person._id, leaveType: 'CL', allocatedDays: 8, usedDays: 0, fiscalYear },
      { employee: person._id, leaveType: 'SL', allocatedDays: 10, usedDays: 0, fiscalYear },
      { employee: person._id, leaveType: 'LOP', allocatedDays: 0, usedDays: 0, fiscalYear }
    ])
    await RewardWallet.create({ employee: person._id, currentBalance: 0, lifetimeEarned: 0, lifetimeRedeemed: 0 })
    if (await ReliefCampaign.countDocuments({ status: 'ACTIVE' }) === 0) await ReliefCampaign.create({ beneficiaryEmployee: person._id, title: 'Employee emergency relief fund', description: 'Voluntary support for colleagues facing an emergency.', targetAmount: 600000, raisedAmount: 0, status: 'ACTIVE', startDate: new Date(), endDate: new Date(new Date().setMonth(new Date().getMonth() + 1)) })
    await AuditLog.create({ actor: user._id, action: 'ACCOUNT_CREATED', resourceType: 'User', resourceId: user._id, ipAddress: req.ip })
    return startSession(user, res, 201)
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ error: 'An account with this email already exists.' })
    console.error(`Signup failed: ${error.message}`)
    return res.status(500).json({ error: 'Unable to create your account right now.' })
  }
})

app.post('/api/auth/login', async (req, res) => {
  if (!databaseReady) return res.status(503).json({ error: 'Sign in requires an active MongoDB connection.' })
  const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : ''
  const password = typeof req.body.password === 'string' ? req.body.password : ''
  if (!isTangentiaEmail(email)) return res.status(400).json({ error: 'Sign in with your @tangentia.com work email.' })
  const user = await User.findOne({ email }).select('+passwordHash')
  let passwordMatches = user ? await verifyPassword(password, user.passwordHash) : false
  if (user?.passwordHash === 'development-only-change-me' && password === 'development-only-change-me') {
    user.passwordHash = await hashPassword(password)
    passwordMatches = true
  }
  if (!user || user.status !== 'ACTIVE' || !passwordMatches) {
    return res.status(401).json({ error: 'Email or password is incorrect.' })
  }
  user.lastLoginAt = new Date()
  await user.save()
  return startSession(user, res)
})

async function loadSession(req) {
  const token = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : ''
  if (!token) return null
  const session = await AuthSession.findOne({ tokenHash: hashSessionToken(token), expiresAt: { $gt: new Date() } }).populate('user')
  if (!session || session.user.status !== 'ACTIVE') return null
  return { token, session, user: session.user }
}

app.get('/api/auth/me', async (req, res) => {
  if (!databaseReady) return res.status(503).json({ error: 'Session checks require an active MongoDB connection.' })
  const auth = await loadSession(req)
  if (!auth) return res.status(401).json({ error: 'Your session has expired. Please sign in again.' })
  const employee = await Employee.findOne({ user: auth.user._id }).lean()
  return res.json({ user: publicUser(auth.user, employee) })
})

app.post('/api/auth/logout', async (req, res) => {
  const token = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : ''
  if (token && databaseReady) await AuthSession.deleteOne({ tokenHash: hashSessionToken(token) })
  return res.status(204).end()
})

app.use('/api', async (req, res, next) => {
  if (!databaseReady) return res.status(503).json({ error: 'This service requires an active MongoDB connection.' })
  try {
    const auth = await loadSession(req)
    if (!auth) return res.status(401).json({ error: 'Please sign in to continue.' })
    req.authUser = auth.user
    next()
  } catch (error) {
    next(error)
  }
})

const currentEmployee = req => Employee.findOne({ user: req.authUser._id })
const roleIsAdmin = user => ['MANAGER', 'HR_ADMIN'].includes(user.role)
const notifyUser = (user, title, message, category = 'GENERAL', resourcePath) => Notification.create({ user, title, message, category, resourcePath })
async function notifyManagers(title, message, resourcePath) {
  const managers = await User.find({ role: { $in: ['MANAGER', 'HR_ADMIN'] }, status: 'ACTIVE' }).select('_id').lean()
  if (managers.length) await Notification.insertMany(managers.map(manager => ({ user: manager._id, title, message, category: 'APPROVAL', resourcePath })))
}
async function managedEmployeeIds(user) {
  const manager = await Employee.findOne({ user: user._id }).select('_id').lean()
  if (!manager) return []
  return Employee.find({ $or: [{ manager: manager._id }, { ancestors: manager._id }] }).distinct('_id')
}
function scopeEmployees(filter, ids) {
  return ids ? { ...filter, employee: { $in: ids } } : filter
}

app.get('/api/notifications', async (req, res) => {
  const items = await Notification.find({ user: req.authUser._id }).sort({ createdAt: -1 }).limit(50).lean()
  res.json({ items, unreadCount: items.filter(item => !item.readAt).length })
})
app.patch('/api/notifications/:id/read', async (req, res) => {
  const item = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.authUser._id, readAt: null }, { $set: { readAt: new Date() } }, { new: true })
  if (!item) return res.status(404).json({ error: 'Unread notification not found.' })
  res.json(item)
})
app.post('/api/notifications/read-all', async (req, res) => {
  await Notification.updateMany({ user: req.authUser._id, readAt: null }, { $set: { readAt: new Date() } })
  res.status(204).end()
})

app.get('/api/documents/:id/download', async (req, res) => {
  const person = await currentEmployee(req)
  const managerIds = req.authUser.role === 'MANAGER' ? await managedEmployeeIds(req.authUser) : null
  const filter = req.authUser.role === 'HR_ADMIN' ? { _id: req.params.id } : managerIds ? { _id: req.params.id, employee: { $in: managerIds } } : { _id: req.params.id, employee: person?._id }
  const item = await DocumentRecord.findOne(filter).select('+fileContent')
  if (!item?.fileContent) return res.status(404).json({ error: 'Uploaded file not found.' })
  res.type(item.mimeType || 'application/octet-stream')
  res.attachment(item.fileName || 'document')
  res.send(item.fileContent)
})

async function employeeRequests(employeeId) {
  const [leave, travel, documents, corrections] = await Promise.all([
    LeaveRequest.find({ employee: employeeId }).sort({ createdAt: -1 }).lean(),
    TravelRequest.find({ employee: employeeId }).sort({ createdAt: -1 }).lean(),
    DocumentRecord.find({ employee: employeeId }).sort({ createdAt: -1 }).lean(),
    RegularizationRequest.find({ employee: employeeId }).populate('attendanceLog', 'workDate').sort({ createdAt: -1 }).lean()
  ])
  return [
    ...leave.map(item => ({ id: String(item._id), type: 'Leave application', title: `${item.leaveType} leave · ${new Date(item.startDate).toLocaleDateString()} – ${new Date(item.endDate).toLocaleDateString()}`, status: item.status, date: item.createdAt, reason: item.reason })),
    ...travel.map(item => ({ id: String(item._id), type: 'Travel request', title: `${item.destination} · ${item.purpose}`, status: item.status, date: item.createdAt })),
    ...documents.map(item => ({ id: String(item._id), type: 'Document request', title: item.documentType || item.category, status: item.verificationStatus, date: item.createdAt })),
    ...corrections.map(item => ({ id: String(item._id), type: 'Attendance correction', title: `Attendance · ${item.attendanceLog?.workDate ? new Date(item.attendanceLog.workDate).toLocaleDateString() : 'date'}`, status: item.status, reason: item.reason, date: item.createdAt }))
  ].sort((a, b) => new Date(b.date) - new Date(a.date))
}

app.get('/api/me', async (req, res) => {
  const person = await currentEmployee(req)
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  return res.json({ ...person.toObject(), role: req.authUser.role })
})

app.patch('/api/me', async (req, res) => {
  const allowed = ['phone', 'branch', 'workMode']
  const update = Object.fromEntries(Object.entries(req.body || {}).filter(([key]) => allowed.includes(key)))
  if (update.workMode && !['OFFICE', 'REMOTE', 'HYBRID'].includes(update.workMode)) return res.status(400).json({ error: 'Choose a valid work mode.' })
  const person = await Employee.findOneAndUpdate({ user: req.authUser._id }, { $set: update }, { new: true, runValidators: true })
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  return res.json(person)
})

app.get('/api/dashboard', async (req, res) => {
  const person = await currentEmployee(req)
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const [attendance, balances, requests, policies, acknowledgments, wallet, participants] = await Promise.all([
    AttendanceLog.findOne({ employee: person._id, workDate: today }).lean(),
    LeaveBalance.find({ employee: person._id, fiscalYear: new Date().getFullYear() }).lean(),
    employeeRequests(person._id),
    Policy.find({ isActive: true }).lean(),
    PolicyAcknowledgment.find({ employee: person._id }).distinct('policy'),
    RewardWallet.findOne({ employee: person._id }).lean(),
    InitiativeParticipant.find({ employee: person._id }).lean()
  ])
  const presentDays = await AttendanceLog.countDocuments({ employee: person._id, workDate: { $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) }, clockIn: { $exists: true } })
  res.json({ employee: person, attendance, presentDays, balances, wallet, impactHours: participants.reduce((sum, item) => sum + (item.hoursLogged || 0), 0), requests: requests.slice(0, 5), pendingPolicies: policies.filter(policy => policy.isMandatory && !acknowledgments.some(id => String(id) === String(policy._id))) })
})

app.get('/api/requests', async (req, res) => {
  const person = await currentEmployee(req)
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  res.json(await employeeRequests(person._id))
})

app.get('/api/policies', async (req, res) => {
  const person = await currentEmployee(req)
  const [items, signed] = await Promise.all([
    Policy.find({ isActive: true }).sort({ effectiveDate: -1 }).lean(),
    PolicyAcknowledgment.find(person ? { employee: person._id } : {}).distinct('policy')
  ])
  res.json(items.map(item => ({ ...item, acknowledged: signed.some(id => String(id) === String(item._id)) })))
})

app.post('/api/policies/:policyId/acknowledge', async (req, res) => {
  const person = await currentEmployee(req)
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  const policy = await Policy.findOne({ _id: req.params.policyId, isActive: true })
  if (!policy) return res.status(404).json({ error: 'Policy not found.' })
  const acknowledgment = await PolicyAcknowledgment.findOneAndUpdate({ policy: policy._id, employee: person._id }, { policy: policy._id, employee: person._id, signedAt: new Date(), policyVersion: policy.version, ipAddress: req.ip }, { upsert: true, new: true })
  await AuditLog.create({ actor: req.authUser._id, action: 'POLICY_ACKNOWLEDGED', resourceType: 'Policy', resourceId: policy._id, payload: { employeeId: person._id, version: policy.version }, ipAddress: req.ip })
  res.status(201).json({ policyId: policy._id, acknowledgedAt: acknowledgment.signedAt })
})

app.get('/api/leave/balances', async (req, res) => {
  const person = await currentEmployee(req)
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  res.json(await LeaveBalance.find({ employee: person._id, fiscalYear: new Date().getFullYear() }).lean())
})

app.get('/api/admin/summary', async (req, res) => {
  if (!roleIsAdmin(req.authUser)) return res.status(403).json({ error: 'Manager or HR administrator access is required.' })
  const [headcount, presentToday, leaveApprovals, attendanceApprovals, travelApprovals, documentApprovals, expenseApprovals, communityApprovals, goalApprovals, departments] = await Promise.all([
    Employee.countDocuments({ lifecycleStatus: 'ACTIVE' }),
    AttendanceLog.countDocuments({ workDate: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) }, clockIn: { $exists: true } }),
    LeaveRequest.countDocuments({ status: 'PENDING' }),
    RegularizationRequest.countDocuments({ status: 'PENDING' }),
    TravelRequest.countDocuments({ status: 'PENDING' }),
    DocumentRecord.countDocuments({ verificationStatus: 'PENDING' }),
    ExpenseReport.countDocuments({ status: 'SUBMITTED' }),
    InitiativeParticipant.countDocuments({ verificationStatus: 'PENDING' }),
    Goal.countDocuments({ managerApprovalStatus: 'PENDING' }),
    Employee.distinct('department')
  ])
  const pendingApprovals = leaveApprovals + attendanceApprovals + travelApprovals + documentApprovals + expenseApprovals + communityApprovals + goalApprovals
  const [totalPolicies, activeEmployees, signedPolicies] = await Promise.all([
    Policy.countDocuments({ isActive: true, isMandatory: true }),
    Employee.countDocuments({ lifecycleStatus: 'ACTIVE' }),
    PolicyAcknowledgment.countDocuments({ policy: { $in: await Policy.find({ isActive: true, isMandatory: true }).distinct('_id') } })
  ])
  const expectedAcknowledgments = totalPolicies * activeEmployees
  res.json({ headcount, presentToday, pendingApprovals, policyCompliance: expectedAcknowledgments ? Math.min(100, Math.round(signedPolicies / expectedAcknowledgments * 100)) : 100, departments: departments.length })
})

app.get('/api/admin/policies', async (req, res) => {
  if (req.authUser.role !== 'HR_ADMIN') return res.status(403).json({ error: 'HR administrator access is required.' })
  res.json(await Policy.find().sort({ isActive: -1, effectiveDate: -1, createdAt: -1 }).lean())
})

app.post('/api/admin/policies', async (req, res) => {
  if (req.authUser.role !== 'HR_ADMIN') return res.status(403).json({ error: 'HR administrator access is required.' })
  const title = String(req.body.title || '').trim().slice(0, 140)
  const version = String(req.body.version || '').trim().slice(0, 40)
  const effectiveDate = req.body.effectiveDate ? new Date(req.body.effectiveDate) : new Date()
  const fileData = typeof req.body.fileData === 'string' ? req.body.fileData : ''
  const mimeType = String(req.body.mimeType || '').toLowerCase()
  let fileContent
  let fileName
  if (!title || !version || Number.isNaN(effectiveDate.valueOf())) return res.status(400).json({ error: 'Enter a policy title, version, and valid effective date.' })
  if (fileData) {
    if (!['application/pdf', 'image/png', 'image/jpeg', 'text/plain'].includes(mimeType)) return res.status(400).json({ error: 'Upload a PDF, PNG, JPG, or plain text policy document.' })
    if (fileData.length > 4_200_000) return res.status(413).json({ error: 'Policy documents must be 3 MB or smaller.' })
    fileContent = Buffer.from(fileData, 'base64')
    if (!fileContent.length || fileContent.length > 3 * 1024 * 1024) return res.status(413).json({ error: 'Policy documents must be 3 MB or smaller.' })
    fileName = String(req.body.fileName || `${title}.pdf`).replace(/[\\/\r\n]/g, '_').slice(0, 160)
  }
  const policy = await Policy.create({ title, version, effectiveDate, isMandatory: req.body.isMandatory !== false, isActive: true, audience: ['EMPLOYEE', 'MANAGER', 'HR_ADMIN'], fileName, mimeType: fileContent ? mimeType : undefined, fileContent })
  const recipients = await Employee.find({ lifecycleStatus: 'ACTIVE' }).select('user').lean()
  if (recipients.length) await Notification.insertMany(recipients.map(person => ({ user: person.user, title: 'New company policy', message: `${policy.title} (version ${policy.version}) is available in your portal.`, category: 'POLICY', resourcePath: '/policies' })))
  await AuditLog.create({ actor: req.authUser._id, action: 'POLICY_CREATED', resourceType: 'Policy', resourceId: policy._id, payload: { version, isMandatory: policy.isMandatory }, ipAddress: req.ip })
  const policyResponse = policy.toObject()
  delete policyResponse.fileContent
  res.status(201).json(policyResponse)
})

app.patch('/api/admin/policies/:id', async (req, res) => {
  if (req.authUser.role !== 'HR_ADMIN') return res.status(403).json({ error: 'HR administrator access is required.' })
  const isActive = req.body.action === 'restore' ? true : req.body.action === 'remove' ? false : null
  if (isActive === null) return res.status(400).json({ error: 'Choose remove or restore.' })
  const policy = await Policy.findByIdAndUpdate(req.params.id, { $set: { isActive } }, { new: true, runValidators: true })
  if (!policy) return res.status(404).json({ error: 'Policy not found.' })
  await AuditLog.create({ actor: req.authUser._id, action: isActive ? 'POLICY_RESTORED' : 'POLICY_REMOVED', resourceType: 'Policy', resourceId: policy._id, ipAddress: req.ip })
  const recipients = await Employee.find({ lifecycleStatus: 'ACTIVE' }).select('user').lean()
  if (recipients.length) await Notification.insertMany(recipients.map(person => ({ user: person.user, title: isActive ? 'Policy restored' : 'Policy removed', message: `${policy.title} (version ${policy.version}) ${isActive ? 'is available' : 'has been removed'} in your portal.`, category: 'POLICY', resourcePath: '/policies' })))
  res.json(policy)
})

app.get('/api/policies/:id/download', async (req, res) => {
  const filter = req.authUser.role === 'HR_ADMIN' ? { _id: req.params.id } : { _id: req.params.id, isActive: true }
  const policy = await Policy.findOne(filter).select('+fileContent')
  if (!policy?.fileContent) return res.status(404).json({ error: 'Policy file not found.' })
  if (policy.audience?.length && !policy.audience.includes(req.authUser.role)) return res.status(403).json({ error: 'This policy is not available for your role.' })
  res.type(policy.mimeType || 'application/octet-stream')
  res.attachment(policy.fileName || 'policy-document')
  res.send(policy.fileContent)
})

// Workforce views are organization-wide for HR and restricted to reporting employees for managers.
app.get('/api/admin/employees', async (req, res) => {
  if (!['HR_ADMIN', 'MANAGER'].includes(req.authUser.role)) return res.status(403).json({ error: 'HR administrator or manager access is required.' })
  const teamIds = req.authUser.role === 'MANAGER' ? await managedEmployeeIds(req.authUser) : null
  const people = await Employee.find(teamIds ? { _id: { $in: teamIds } } : {}).sort({ firstName: 1, lastName: 1 }).lean()
  const userIds = people.map(person => person.user)
  const users = await User.find({ _id: { $in: userIds } }).select('email role status lastLoginAt').lean()
  const userById = new Map(users.map(user => [String(user._id), user]))
  const employeeIds = people.map(person => person._id)
  const [leaveRequests, documents, attendance] = await Promise.all([
    LeaveRequest.find({ employee: { $in: employeeIds }, status: 'PENDING' }).select('employee').lean(),
    DocumentRecord.find({ employee: { $in: employeeIds }, verificationStatus: 'PENDING' }).select('employee').lean(),
    AttendanceLog.find({ employee: { $in: employeeIds }, workDate: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) }, clockIn: { $exists: true } }).select('employee').lean()
  ])
  const countByEmployee = records => records.reduce((counts, record) => counts.set(String(record.employee), (counts.get(String(record.employee)) || 0) + 1), new Map())
  const pendingLeaveByEmployee = countByEmployee(leaveRequests)
  const pendingDocumentsByEmployee = countByEmployee(documents)
  const presentByEmployee = countByEmployee(attendance)
  res.json(people.map(person => ({
    ...person,
    account: userById.get(String(person.user)) || null,
    pendingLeave: pendingLeaveByEmployee.get(String(person._id)) || 0,
    pendingDocuments: pendingDocumentsByEmployee.get(String(person._id)) || 0,
    presentToday: Boolean(presentByEmployee.get(String(person._id)))
  })))
})

app.get('/api/admin/employees/search', async (req, res) => {
  if (!['HR_ADMIN', 'MANAGER'].includes(req.authUser.role)) return res.status(403).json({ error: 'HR administrator or manager access is required.' })
  const search = String(req.query.q || '').trim()
  if (search.length < 2) return res.json([])
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const matcher = new RegExp(escaped, 'i')
  const employeeIds = req.authUser.role === 'MANAGER' ? await managedEmployeeIds(req.authUser) : null
  const people = await Employee.find({ ...(employeeIds ? { _id: { $in: employeeIds } } : {}), $or: [{ firstName: matcher }, { lastName: matcher }, { email: matcher }, { employeeCode: matcher }, { department: matcher }] })
    .sort({ firstName: 1, lastName: 1 }).limit(15).select('firstName lastName email employeeCode designation department branch lifecycleStatus').lean()
  res.json(people)
})

app.get('/api/admin/employees/:id/activity', async (req, res) => {
  if (!['HR_ADMIN', 'MANAGER'].includes(req.authUser.role)) return res.status(403).json({ error: 'HR administrator or manager access is required.' })
  const person = await Employee.findById(req.params.id).lean()
  if (!person) return res.status(404).json({ error: 'Employee not found.' })
  if (req.authUser.role === 'MANAGER') {
    const employeeIds = await managedEmployeeIds(req.authUser)
    if (!employeeIds.some(id => String(id) === String(person._id))) return res.status(404).json({ error: 'Employee not found in your reporting team.' })
  }
  const [leaveBalances, leaveRequests, attendance, documents, travelRequests, expenses, goals, policies, participations, wallet, donations, recognitions, auditEntries, user] = await Promise.all([
    LeaveBalance.find({ employee: person._id, fiscalYear: new Date().getFullYear() }).lean(),
    LeaveRequest.find({ employee: person._id }).sort({ createdAt: -1 }).limit(100).lean(),
    AttendanceLog.find({ employee: person._id }).sort({ workDate: -1 }).limit(90).lean(),
    DocumentRecord.find({ employee: person._id }).sort({ createdAt: -1 }).lean(),
    TravelRequest.find({ employee: person._id }).sort({ createdAt: -1 }).lean(),
    ExpenseReport.find({ employee: person._id }).sort({ createdAt: -1 }).lean(),
    Goal.find({ employee: person._id }).sort({ createdAt: -1 }).lean(),
    PolicyAcknowledgment.find({ employee: person._id }).populate('policy', 'title version').sort({ signedAt: -1 }).lean(),
    InitiativeParticipant.find({ employee: person._id }).populate('initiative', 'title category').sort({ createdAt: -1 }).lean(),
    RewardWallet.findOne({ employee: person._id }).lean(),
    CampaignDonation.find({ donorEmployee: person._id }).populate('campaign', 'title').sort({ createdAt: -1 }).lean(),
    Recognition.find({ $or: [{ recipient: person._id }, { sender: person._id }] }).populate('recipient', 'firstName lastName').populate('sender', 'firstName lastName').populate('award', 'title').sort({ awardedAt: -1 }).lean(),
    AuditLog.find({ actor: person.user }).sort({ createdAt: -1 }).limit(100).lean(),
    User.findById(person.user).select('email role status lastLoginAt').lean()
  ])
  res.json({ employee: person, account: user, leaveBalances, leaveRequests, attendance, documents, travelRequests, expenses, goals, policies, participations, wallet, donations, recognitions, auditEntries })
})

app.get('/api/organization/tree', async (req, res) => {
  const people = await Employee.find({ lifecycleStatus: 'ACTIVE' }).select('firstName lastName designation workMode manager').lean()
  const byId = new Map(people.map(person => [String(person._id), { name: `${person.firstName} ${person.lastName}`, title: person.designation || 'Employee', status: person.workMode || 'OFFICE', children: [] }]))
  const roots = []
  for (const person of people) {
    const node = byId.get(String(person._id))
    const parent = person.manager && byId.get(String(person.manager))
    if (parent) parent.children.push(node); else roots.push(node)
  }
  res.json({ name: 'Organization', title: 'People & teams', children: roots })
})

app.get('/api/manager/team', async (req, res) => {
  if (req.authUser.role !== 'MANAGER') return res.status(403).json({ error: 'Manager access is required.' })
  const employeeIds = await managedEmployeeIds(req.authUser)
  const people = await Employee.find({ _id: { $in: employeeIds } }).sort({ firstName: 1, lastName: 1 }).lean()
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0)
  const dayEnd = new Date(dayStart); dayEnd.setDate(dayEnd.getDate() + 1)
  const [onLeaveToday, presentToday] = await Promise.all([
    LeaveRequest.find({ employee: { $in: employeeIds }, status: 'APPROVED', startDate: { $lt: dayEnd }, endDate: { $gte: dayStart } }).populate('employee', 'firstName lastName email employeeCode department designation').sort({ startDate: 1 }).lean(),
    AttendanceLog.find({ employee: { $in: employeeIds }, workDate: dayStart, clockIn: { $exists: true } }).distinct('employee')
  ])
  const present = new Set(presentToday.map(String))
  res.json({ employees: people.map(person => ({ ...person, presentToday: present.has(String(person._id)) })), onLeaveToday })
})

app.get('/api/approvals', async (req, res) => {
  if (!roleIsAdmin(req.authUser)) return res.status(403).json({ error: 'Manager or HR administrator access is required.' })
  const teamIds = req.authUser.role === 'MANAGER' ? await managedEmployeeIds(req.authUser) : null
  const filter = query => scopeEmployees(query, teamIds)
  const [leave, corrections, travel, documents, expenses, community, goals] = await Promise.all([
    LeaveRequest.find(filter({ status: 'PENDING' })).populate('employee', 'firstName lastName email employeeCode').sort({ createdAt: 1 }).lean(),
    RegularizationRequest.find(filter({ status: 'PENDING' })).populate('employee', 'firstName lastName email employeeCode').populate('attendanceLog', 'workDate').sort({ createdAt: 1 }).lean(),
    TravelRequest.find(filter({ status: 'PENDING' })).populate('employee', 'firstName lastName email employeeCode').sort({ createdAt: 1 }).lean(),
    DocumentRecord.find(filter({ verificationStatus: 'PENDING' })).populate('employee', 'firstName lastName email employeeCode').sort({ createdAt: 1 }).lean(),
    ExpenseReport.find(filter({ status: 'SUBMITTED' })).populate('employee', 'firstName lastName email employeeCode').sort({ createdAt: 1 }).lean(),
    InitiativeParticipant.find(filter({ verificationStatus: 'PENDING' })).populate('employee', 'firstName lastName email employeeCode').populate('initiative', 'title').sort({ createdAt: 1 }).lean(),
    Goal.find(filter({ managerApprovalStatus: 'PENDING' })).populate('employee', 'firstName lastName email employeeCode').sort({ createdAt: 1 }).lean()
  ])
  res.json([
    ...leave.map(item => ({ ...item, kind: 'leave' })),
    ...corrections.map(item => ({ ...item, kind: 'attendance' })),
    ...travel.map(item => ({ ...item, kind: 'travel' })),
    ...documents.map(item => ({ ...item, kind: 'document' })),
    ...expenses.map(item => ({ ...item, kind: 'expense' })),
    ...community.map(item => ({ ...item, kind: 'community' })),
    ...goals.map(item => ({ ...item, kind: 'goal' }))
  ].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)))
})

app.patch('/api/approvals/:id', async (req, res) => {
  if (!roleIsAdmin(req.authUser)) return res.status(403).json({ error: 'Manager or HR administrator access is required.' })
  const status = req.body.action === 'approve' ? 'APPROVED' : req.body.action === 'reject' ? 'REJECTED' : null
  if (!status) return res.status(400).json({ error: 'Choose approve or reject.' })
  const approver = await currentEmployee(req)
  const teamIds = req.authUser.role === 'MANAGER' ? await managedEmployeeIds(req.authUser) : null
  const filter = query => scopeEmployees(query, teamIds)
  const leaveRequest = await LeaveRequest.findOne(filter({ _id: req.params.id, status: 'PENDING' }))
  let item = null
  if (leaveRequest) {
    if (status === 'APPROVED' && leaveRequest.leaveType !== 'LOP') {
      const balance = await LeaveBalance.findOne({ employee: leaveRequest.employee, leaveType: leaveRequest.leaveType, fiscalYear: new Date(leaveRequest.startDate).getFullYear() })
      if (!balance || balance.allocatedDays - balance.usedDays < leaveRequest.totalDays) return res.status(409).json({ error: 'There is not enough leave balance to approve this request.' })
      balance.usedDays += leaveRequest.totalDays
      await balance.save()
    }
    item = await LeaveRequest.findOneAndUpdate(filter({ _id: leaveRequest._id, status: 'PENDING' }), { $set: { status, approvedBy: approver?._id, resolvedAt: new Date() } }, { new: true })
  }
  let resourceType = 'LeaveRequest'
  if (!item) { item = await RegularizationRequest.findOneAndUpdate(filter({ _id: req.params.id, status: 'PENDING' }), { $set: { status, approver: approver?._id, resolvedAt: new Date() } }, { new: true }); resourceType = 'RegularizationRequest' }
  if (!item) { item = await TravelRequest.findOneAndUpdate(filter({ _id: req.params.id, status: 'PENDING' }), { $set: { status: status === 'APPROVED' ? 'MANAGER_APPROVED' : 'REJECTED', approver: approver?._id } }, { new: true }); resourceType = 'TravelRequest' }
  if (!item) { item = await DocumentRecord.findOneAndUpdate(filter({ _id: req.params.id, verificationStatus: 'PENDING' }), { $set: { verificationStatus: status === 'APPROVED' ? 'VERIFIED' : 'REJECTED', verifiedBy: req.authUser._id, ...(status === 'REJECTED' ? { rejectionReason: String(req.body.reason || 'Please contact HR for details.').slice(0, 500) } : { rejectionReason: '' }) } }, { new: true }); resourceType = 'DocumentRecord' }
  if (!item) { item = await ExpenseReport.findOneAndUpdate(filter({ _id: req.params.id, status: 'SUBMITTED' }), { $set: { status: status === 'APPROVED' ? 'APPROVED' : 'REJECTED', financeApprovedAt: status === 'APPROVED' ? new Date() : undefined } }, { new: true }); resourceType = 'ExpenseReport' }
  if (!item) { item = await InitiativeParticipant.findOneAndUpdate(filter({ _id: req.params.id, verificationStatus: 'PENDING' }), { $set: { verificationStatus: status === 'APPROVED' ? 'VERIFIED' : 'REJECTED', verifiedBy: req.authUser._id } }, { new: true }); resourceType = 'InitiativeParticipant' }
  if (!item) { item = await Goal.findOneAndUpdate(filter({ _id: req.params.id, managerApprovalStatus: 'PENDING' }), { $set: { managerApprovalStatus: status === 'APPROVED' ? 'APPROVED' : 'CHANGES_REQUESTED' } }, { new: true }); resourceType = 'Goal' }
  if (!item) return res.status(404).json({ error: 'Pending request not found.' })
  await AuditLog.create({ actor: req.authUser._id, action: `${resourceType.toUpperCase()}_${status}`, resourceType, resourceId: item._id, ipAddress: req.ip })
  const owner = await Employee.findById(item.employee).select('user').lean()
  if (owner) {
    const destination = ['DocumentRecord'].includes(resourceType) ? '/documents' : ['TravelRequest', 'ExpenseReport'].includes(resourceType) ? '/travel' : resourceType === 'InitiativeParticipant' ? '/community' : resourceType === 'Goal' ? '/performance' : '/requests'
    const itemName = resourceType === 'DocumentRecord' ? (item.fileName || item.documentType || 'your document') : resourceType === 'TravelRequest' ? `Travel to ${item.destination}` : resourceType === 'ExpenseReport' ? 'Your expense report' : resourceType === 'InitiativeParticipant' ? 'Your volunteer hours' : resourceType === 'Goal' ? `Goal: ${item.title}` : 'Your request'
    const result = resourceType === 'Goal' ? (status === 'APPROVED' ? 'approved' : 'returned for changes') : ['DocumentRecord', 'InitiativeParticipant'].includes(resourceType) && status === 'APPROVED' ? 'verified' : status.toLowerCase()
    const reviewer = req.authUser.role === 'MANAGER' ? 'Your manager' : 'HR'
    await notifyUser(owner.user, `${itemName} ${result}`, `${reviewer} has reviewed ${itemName}.`, ['DocumentRecord'].includes(resourceType) ? 'DOCUMENT' : 'REQUEST', destination)
  }
  res.json(item)
})

app.get('/api/attendance/today', async (req, res) => {
  const person = await currentEmployee(req)
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  const today = new Date(); today.setHours(0, 0, 0, 0)
  res.json(await AttendanceLog.findOne({ employee: person._id, workDate: today }).lean())
})
app.get('/api/attendance/history', async (req, res) => {
  const person = await currentEmployee(req)
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  res.json(await AttendanceLog.find({ employee: person._id }).sort({ workDate: -1 }).limit(90).lean())
})
app.post('/api/attendance/clock', async (req, res) => {
  const person = await currentEmployee(req)
  const action = req.body.action
  const workMode = req.body.workMode || 'OFFICE'
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  if (!['clock-in', 'clock-out'].includes(action) || !['OFFICE', 'REMOTE', 'HYBRID'].includes(workMode)) return res.status(400).json({ error: 'Choose a valid attendance action and work mode.' })
  const now = new Date(), dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0)
  let log = await AttendanceLog.findOne({ employee: person._id, workDate: dayStart })
  if (action === 'clock-in') {
    if (log?.clockIn) return res.status(409).json({ error: 'You are already clocked in today.' })
    log = log || new AttendanceLog({ employee: person._id, workDate: dayStart, status: 'PRESENT' })
    log.clockIn = now; log.workMode = workMode
  } else {
    if (!log?.clockIn) return res.status(409).json({ error: 'Clock in before clocking out.' })
    if (log.clockOut) return res.status(409).json({ error: 'You are already clocked out today.' })
    log.clockOut = now
  }
  await log.save()
  await AuditLog.create({ actor: req.authUser._id, action: `ATTENDANCE_${action.toUpperCase()}`, resourceType: 'AttendanceLog', resourceId: log._id, ipAddress: req.ip })
  res.status(201).json(log)
})

app.post('/api/attendance/regularize', async (req, res) => {
  const person = await currentEmployee(req)
  const workDate = new Date(req.body.workDate)
  const reason = String(req.body.reason || '').trim()
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  if (Number.isNaN(workDate.valueOf()) || workDate > new Date() || !reason) return res.status(400).json({ error: 'Choose a past attendance date and explain the correction.' })
  workDate.setHours(0, 0, 0, 0)
  const attendanceLog = await AttendanceLog.findOneAndUpdate({ employee: person._id, workDate }, { $setOnInsert: { employee: person._id, workDate, status: 'ANOMALY_PENDING_REGULARIZATION' } }, { upsert: true, new: true })
  const request = await RegularizationRequest.create({ employee: person._id, attendanceLog: attendanceLog._id, reason })
  await AuditLog.create({ actor: req.authUser._id, action: 'ATTENDANCE_REGULARIZATION_REQUESTED', resourceType: 'RegularizationRequest', resourceId: request._id, ipAddress: req.ip })
  await Promise.all([notifyUser(req.authUser._id, 'Attendance correction submitted', 'Your correction request is waiting for review.', 'REQUEST', '/requests'), notifyManagers('Attendance correction needs review', `${person.firstName} ${person.lastName} submitted an attendance correction.`, '/approvals')])
  res.status(201).json(request)
})

app.patch('/api/requests/:id/cancel', async (req, res) => {
  const person = await currentEmployee(req)
  const request = person && await LeaveRequest.findOneAndUpdate({ _id: req.params.id, employee: person._id, status: 'PENDING' }, { $set: { status: 'CANCELLED' } }, { new: true })
  if (!request) return res.status(404).json({ error: 'Pending request not found.' })
  res.json(request)
})

app.post('/api/leave', async (req, res) => {
  const person = await currentEmployee(req)
  const { leaveType = 'CL', startDate, endDate, reason } = req.body
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  if (!['PL', 'CL', 'SL', 'LOP'].includes(leaveType) || !startDate || !endDate || !reason?.trim()) return res.status(400).json({ error: 'Choose a leave type, dates, and enter a reason.' })
  const from = new Date(startDate), to = new Date(endDate)
  if (Number.isNaN(from.valueOf()) || Number.isNaN(to.valueOf()) || from > to || from < new Date(new Date().setHours(0, 0, 0, 0))) return res.status(400).json({ error: 'Choose valid future dates.' })
  let totalDays = 0
  for (const date = new Date(from); date <= to; date.setDate(date.getDate() + 1)) if (![0, 6].includes(date.getDay())) totalDays++
  if (totalDays < 1) return res.status(400).json({ error: 'The selected dates contain no working days.' })
  if (leaveType !== 'LOP') {
    const balance = await LeaveBalance.findOne({ employee: person._id, leaveType, fiscalYear: from.getFullYear() })
    const pending = await LeaveRequest.aggregate([{ $match: { employee: person._id, leaveType, status: 'PENDING' } }, { $group: { _id: null, days: { $sum: '$totalDays' } } }])
    const available = (balance?.allocatedDays || 0) - (balance?.usedDays || 0) - (pending[0]?.days || 0)
    if (totalDays > available) return res.status(400).json({ error: `Only ${Math.max(0, available)} ${leaveType} day(s) remain available.` })
  }
  const request = await LeaveRequest.create({ employee: person._id, leaveType, startDate: from, endDate: to, totalDays, reason: reason.trim() })
  await AuditLog.create({ actor: req.authUser._id, action: 'LEAVE_REQUESTED', resourceType: 'LeaveRequest', resourceId: request._id, ipAddress: req.ip })
  await Promise.all([notifyUser(req.authUser._id, 'Leave request submitted', 'Your request is waiting for manager approval.', 'REQUEST', '/requests'), notifyManagers('Leave request needs review', `${person.firstName} ${person.lastName} submitted a leave request.`, '/approvals')])
  res.status(201).json(request)
})

app.get('/api/workspace/:module', async (req, res) => {
  const person = await currentEmployee(req)
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  const { module } = req.params
  if (module === 'performance') return res.json(await Goal.find({ employee: person._id }).sort({ createdAt: -1 }).lean())
  if (module === 'rewards') {
    const [wallet, catalog, ledger] = await Promise.all([RewardWallet.findOne({ employee: person._id }).lean(), RedemptionCatalog.find({ isActive: true }).lean(), Recognition.find({ recipient: person._id }).populate('sender', 'firstName lastName').sort({ awardedAt: -1 }).limit(20).lean()])
    return res.json({ wallet: wallet || { currentBalance: 0, lifetimeEarned: 0, lifetimeRedeemed: 0 }, catalog, recognitions: ledger })
  }
  if (module === 'community') {
    const [initiatives, participations] = await Promise.all([SocialInitiative.find({ status: 'PUBLISHED' }).lean(), InitiativeParticipant.find({ employee: person._id }).lean()])
    return res.json({ initiatives, participations })
  }
  if (module === 'travel') {
    const [travelRequests, expenses] = await Promise.all([TravelRequest.find({ employee: person._id }).sort({ createdAt: -1 }).lean(), ExpenseReport.find({ employee: person._id }).sort({ createdAt: -1 }).lean()])
    return res.json({ travelRequests, expenses })
  }
  if (module === 'documents') return res.json(await DocumentRecord.find({ employee: person._id }).sort({ createdAt: -1 }).lean())
  if (module === 'support') return res.json(await ReliefCampaign.find({ status: 'ACTIVE' }).sort({ createdAt: -1 }).lean())
  if (module === 'attendance') return res.json(await AttendanceLog.find({ employee: person._id }).sort({ workDate: -1 }).limit(30).lean())
  if (module === 'leave') {
    const [balances, leave] = await Promise.all([LeaveBalance.find({ employee: person._id, fiscalYear: new Date().getFullYear() }).lean(), LeaveRequest.find({ employee: person._id }).sort({ createdAt: -1 }).lean()])
    return res.json({ balances, requests: leave })
  }
  if (module === 'requests') return res.json(await employeeRequests(person._id))
  return res.status(404).json({ error: 'Workspace module not found.' })
})

app.post('/api/workspace/:module', async (req, res) => {
  const person = await currentEmployee(req)
  if (!person) return res.status(404).json({ error: 'Employee profile not found.' })
  const { module } = req.params
  if (module === 'performance') {
    const { title, description = '', targetMetric = '', weightagePercent = 0 } = req.body
    if (!title?.trim() || Number(weightagePercent) < 0 || Number(weightagePercent) > 100) return res.status(400).json({ error: 'Enter a goal title and weight between 0 and 100.' })
    const goal = await Goal.create({ employee: person._id, fiscalYear: new Date().getFullYear(), title: title.trim(), description, targetMetric, weightagePercent: Number(weightagePercent) })
    await notifyManagers('Employee goal needs approval', `${person.firstName} ${person.lastName} submitted “${goal.title}” for review.`, '/approvals')
    return res.status(201).json(goal)
  }
  if (module === 'rewards' && req.body.action === 'redeem') {
    const item = await RedemptionCatalog.findOne({ _id: req.body.catalogId, isActive: true })
    const wallet = await RewardWallet.findOne({ employee: person._id })
    if (!item || !wallet) return res.status(404).json({ error: 'Reward item or wallet not found.' })
    if (wallet.currentBalance < item.pointCost) return res.status(400).json({ error: 'You do not have enough points for this reward.' })
    wallet.currentBalance -= item.pointCost; wallet.lifetimeRedeemed += item.pointCost
    await wallet.save()
    const redemption = await RedemptionCatalog.findOneAndUpdate({ _id: item._id, stockQuantity: { $gt: 0 } }, { $inc: { stockQuantity: -1 } }, { new: true })
    if (!redemption) { wallet.currentBalance += item.pointCost; wallet.lifetimeRedeemed -= item.pointCost; await wallet.save(); return res.status(409).json({ error: 'This reward is out of stock.' }) }
    await notifyUser(req.authUser._id, 'Reward redeemed', `${item.itemName} was redeemed for ${item.pointCost} points.`, 'REWARD', '/rewards')
    return res.status(201).json({ message: `${item.itemName} redeemed.`, wallet })
  }
  if (module === 'rewards' && req.body.action === 'recognize') {
    const recipient = await Employee.findOne({ email: String(req.body.email || '').trim().toLowerCase() })
    if (!recipient) return res.status(404).json({ error: 'No employee found with that email.' })
    if (String(recipient._id) === String(person._id)) return res.status(400).json({ error: 'You cannot recognize yourself.' })
    const title = String(req.body.title || 'Team contribution').trim().slice(0, 80)
    const award = await Award.findOneAndUpdate({ title }, { $setOnInsert: { title, defaultPoints: 50, category: 'Peer recognition' } }, { upsert: true, new: true })
    const record = await Recognition.create({ recipient: recipient._id, sender: person._id, award: award._id, pointsAwarded: award.defaultPoints, citation: String(req.body.citation || '').slice(0, 500) })
    const wallet = await RewardWallet.findOneAndUpdate({ employee: recipient._id }, { $inc: { currentBalance: award.defaultPoints, lifetimeEarned: award.defaultPoints }, $setOnInsert: { employee: recipient._id } }, { upsert: true, new: true })
    await notifyUser(recipient.user, 'You received recognition', `${person.firstName} ${person.lastName} recognized you for ${title}.`, 'REWARD', '/rewards')
    return res.status(201).json({ recognition: record, wallet })
  }
  if (module === 'community' && req.body.action === 'join') {
    const initiative = await SocialInitiative.findOne({ _id: req.body.initiativeId, status: 'PUBLISHED' })
    if (!initiative) return res.status(404).json({ error: 'Initiative not found.' })
    const participation = await InitiativeParticipant.findOneAndUpdate({ initiative: initiative._id, employee: person._id }, { $setOnInsert: { initiative: initiative._id, employee: person._id, hoursLogged: 0 } }, { upsert: true, new: true })
    await notifyUser(req.authUser._id, 'Initiative joined', `You joined ${initiative.title}.`, 'COMMUNITY', '/community')
    return res.status(201).json(participation)
  }
  if (module === 'community' && req.body.action === 'hours') {
    const hours = Number(req.body.hours)
    if (!Number.isFinite(hours) || hours <= 0 || hours > 24) return res.status(400).json({ error: 'Enter hours between 0 and 24.' })
    const participation = await InitiativeParticipant.findOneAndUpdate({ _id: req.body.participationId, employee: person._id }, { $inc: { hoursLogged: hours }, $set: { verificationStatus: 'PENDING' } }, { new: true })
    if (!participation) return res.status(404).json({ error: 'Join an initiative before logging hours.' })
    await notifyUser(req.authUser._id, 'Volunteer hours submitted', `${hours} hour(s) are waiting for verification.`, 'COMMUNITY', '/community')
    return res.json(participation)
  }
  if (module === 'travel') {
    if (req.body.action === 'expense') {
      const totalAmount = Number(req.body.totalAmount)
      if (!Number.isFinite(totalAmount) || totalAmount <= 0) return res.status(400).json({ error: 'Enter an expense amount greater than zero.' })
      const report = await ExpenseReport.create({ employee: person._id, totalAmount, currency: String(req.body.currency || 'INR').toUpperCase(), status: 'SUBMITTED' })
      await notifyUser(req.authUser._id, 'Expense report submitted', 'Your expense report has been saved.', 'EXPENSE', '/travel')
      return res.status(201).json(report)
    }
    const { destination, startDate, endDate, purpose } = req.body
    if (!destination?.trim() || !purpose?.trim() || !startDate || !endDate || new Date(startDate) > new Date(endDate)) return res.status(400).json({ error: 'Enter a destination, purpose, and valid travel dates.' })
    const request = await TravelRequest.create({ employee: person._id, destination: destination.trim(), startDate, endDate, purpose: purpose.trim(), advanceRequested: Math.max(0, Number(req.body.advanceRequested) || 0), status: 'PENDING' })
    await Promise.all([notifyUser(req.authUser._id, 'Travel request submitted', 'Your business travel request has been saved.', 'REQUEST', '/travel'), notifyManagers('Travel request needs review', `${person.firstName} ${person.lastName} submitted a travel request.`, '/approvals')])
    return res.status(201).json(request)
  }
  if (module === 'documents') {
    const documentType = String(req.body.documentType || '').trim()
    const fileData = typeof req.body.fileData === 'string' ? req.body.fileData : ''
    if (fileData) {
      const mimeType = String(req.body.mimeType || '').toLowerCase()
      const allowedMime = ['application/pdf', 'image/png', 'image/jpeg', 'text/plain']
      if (!allowedMime.includes(mimeType)) return res.status(400).json({ error: 'Upload a PDF, PNG, JPG, or plain text file.' })
      if (fileData.length > 4_200_000) return res.status(413).json({ error: 'Files must be 3 MB or smaller.' })
      const fileContent = Buffer.from(fileData, 'base64')
      if (!fileContent.length || fileContent.length > 3 * 1024 * 1024) return res.status(413).json({ error: 'Files must be 3 MB or smaller.' })
      const safeName = String(req.body.fileName || 'upload').replace(/[\\/\r\n]/g, '_').slice(0, 160)
      const category = ['KYC', 'PAYSLIP', 'TAX', 'CONTRACT', 'LETTER'].includes(req.body.category) ? req.body.category : 'KYC'
      const upload = await DocumentRecord.create({ employee: person._id, category, documentType: documentType || safeName, fileName: safeName, mimeType, fileContent, verificationStatus: 'PENDING' })
      await notifyUser(req.authUser._id, 'Document uploaded', `${safeName} was uploaded to your document vault.`, 'DOCUMENT', '/documents')
      return res.status(201).json(upload)
    }
    if (!documentType) return res.status(400).json({ error: 'Choose the document or letter you need.' })
    const request = await DocumentRecord.create({ employee: person._id, category: 'LETTER', documentType, verificationStatus: 'PENDING' })
    await notifyUser(req.authUser._id, 'Document request submitted', `${documentType} has been requested.`, 'DOCUMENT', '/documents')
    return res.status(201).json(request)
  }
  if (module === 'support' && req.body.action === 'donate') {
    const campaign = await ReliefCampaign.findOne({ _id: req.body.campaignId, status: 'ACTIVE' })
    const amount = Number(req.body.amount)
    if (!campaign) return res.status(404).json({ error: 'Campaign not found.' })
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ error: 'Enter a donation amount greater than zero.' })
    const donation = await CampaignDonation.create({ campaign: campaign._id, donorEmployee: person._id, pledgeAmount: amount, paymentMethod: req.body.paymentMethod === 'PAYROLL_DEDUCTION' ? 'PAYROLL_DEDUCTION' : 'ONE_TIME', deductionStatus: 'PENDING' })
    campaign.raisedAmount += amount; await campaign.save()
    await notifyUser(req.authUser._id, 'Support pledge recorded', `Your ₹${amount.toLocaleString()} pledge has been saved.`, 'SUPPORT', '/support')
    return res.status(201).json(donation)
  }
  return res.status(400).json({ error: 'This action is not supported.' })
})

app.patch('/api/workspace/performance/:id', async (req, res) => {
  const person = await currentEmployee(req)
  const progress = Number(req.body.currentProgress)
  if (!Number.isFinite(progress) || progress < 0 || progress > 100) return res.status(400).json({ error: 'Progress must be between 0 and 100.' })
  const goal = await Goal.findOneAndUpdate({ _id: req.params.id, employee: person?._id, managerApprovalStatus: 'APPROVED' }, { $set: { currentProgress: progress } }, { new: true })
  if (!goal) return res.status(404).json({ error: 'Goal not found.' })
  res.json(goal)
})

const port = process.env.PORT || 5000
async function startServer() {
  try { databaseReady = await connectDatabase() } catch (error) {
    console.error(`MongoDB connection failed: ${error.message}`)
    if (process.env.REQUIRE_MONGODB === 'true') process.exit(1)
  }
  if (databaseReady) {
    for (const [title, version] of policySeeds) await Policy.findOneAndUpdate({ title, version }, { $setOnInsert: { title, version, isMandatory: true, isActive: true, effectiveDate: new Date() } }, { upsert: true })
    for (const [itemName, category, pointCost] of rewardSeeds) await RedemptionCatalog.findOneAndUpdate({ itemName }, { $setOnInsert: { itemName, category, pointCost, stockQuantity: 25, isActive: true } }, { upsert: true })
    for (const [title, category, description, impactPointsAwarded] of initiativeSeeds) await SocialInitiative.findOneAndUpdate({ title }, { $setOnInsert: { title, category, description, impactPointsAwarded, status: 'PUBLISHED' } }, { upsert: true })
  }
  app.listen(port, () => console.log(`TiA People API running on http://localhost:${port}`))
}
startServer()
