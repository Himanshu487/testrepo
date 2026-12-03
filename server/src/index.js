import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import { connectDatabase } from './db.js'
import { AttendanceLog, AuditLog, Employee, LeaveBalance, LeaveRequest, Policy, PolicyAcknowledgment } from './models.js'

dotenv.config()
const app = express()
let databaseReady = false
app.use(cors())
app.use(express.json())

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

app.get('/api/health', (_, res) => res.json({ ok: true, service: 'TiA People API', database: databaseReady ? 'connected' : 'fallback-memory', databaseName: process.env.MONGODB_DB || 'tia_people' }))
app.get('/api/me', (_, res) => res.json(employee))
app.get('/api/dashboard', (_, res) => res.json({ employee, attendance: { presentDays: 18, expectedDays: 22, checkIn: '09:18 AM', mode: 'Office' }, leave: { available: 12, used: 5 }, requests }))
app.get('/api/requests', (_, res) => res.json(requests))
app.get('/api/policies', async (_, res) => {
  if (databaseReady) return res.json(await Policy.find({ isActive: true }).sort({ effectiveDate: -1 }).lean())
  res.json(policies)
})
app.post('/api/policies/:policyId/acknowledge', async (req, res) => {
  const acknowledgedAt = new Date()
  if (databaseReady) {
    const [policy, person] = await Promise.all([Policy.findOne({ _id: req.params.policyId }), Employee.findOne({ employeeCode: employee.id })])
    if (policy && person) {
      const acknowledgment = await PolicyAcknowledgment.findOneAndUpdate({ policy: policy._id, employee: person._id }, { policy: policy._id, employee: person._id, signedAt: acknowledgedAt, policyVersion: policy.version, ipAddress: req.ip }, { upsert: true, new: true })
      await AuditLog.create({ action: 'POLICY_ACKNOWLEDGED', resourceType: 'Policy', resourceId: policy._id, payload: { employeeId: person._id, version: policy.version }, ipAddress: req.ip })
      return res.status(201).json({ policyId: policy._id, employeeId: person._id, acknowledgedAt: acknowledgment.signedAt, ipAddress: req.ip, persisted: true })
    }
  }
  res.status(201).json({ policyId: req.params.policyId, employeeId: employee.id, acknowledgedAt, ipAddress: req.ip, persisted: false })
})
app.get('/api/leave/balances', async (_, res) => {
  if (databaseReady) {
    const person = await Employee.findOne({ employeeCode: employee.id }).lean()
    if (person) return res.json(await LeaveBalance.find({ employee: person._id, fiscalYear: 2026 }).lean())
  }
  res.json(leaveBalances)
})
app.get('/api/admin/summary', (_, res) => res.json(adminSummary))
app.get('/api/organization/tree', (_, res) => res.json({ name: 'Tangentia India', title: 'Executive Leadership', children: [{ name: 'Priya Shah', title: 'Head of Design', children: [{ name: 'Aarav Mehta', title: 'Product Designer', status: 'Active' }, { name: 'Riya Kapoor', title: 'UX Researcher', status: 'Remote' }] }] }))
app.get('/api/approvals', (_, res) => res.json(requests.filter(request => request.status === 'Pending')))
app.post('/api/attendance/clock', async (req, res) => {
  const event = { ...req.body, employeeId: employee.id, timestamp: new Date().toISOString() }
  if (databaseReady) {
    const person = await Employee.findOne({ employeeCode: employee.id })
    if (person) {
      const eventTime = new Date()
      const dayStart = new Date(eventTime); dayStart.setHours(0, 0, 0, 0)
      const dayEnd = new Date(eventTime); dayEnd.setHours(23, 59, 59, 999)
      const update = req.body.action === 'clock-out' ? { clockOut: eventTime } : { clockIn: eventTime, workMode: req.body.workMode || 'OFFICE' }
      await AttendanceLog.findOneAndUpdate({ employee: person._id, workDate: { $gte: dayStart, $lt: dayEnd } }, { $set: update, $setOnInsert: { employee: person._id, workDate: dayStart, status: 'PRESENT' } }, { upsert: true, new: true })
    }
  }
  res.status(201).json({ message: 'Attendance event recorded', event })
})
app.post('/api/leave', async (req, res) => {
  const request = { ...req.body, id: `REQ-${Date.now()}`, status: 'Pending' }
  if (databaseReady) {
    const person = await Employee.findOne({ employeeCode: employee.id })
    if (person) {
      const saved = await LeaveRequest.create({ employee: person._id, leaveType: req.body.leaveType || 'CL', startDate: req.body.startDate, endDate: req.body.endDate, totalDays: req.body.totalDays, reason: req.body.reason })
      request.id = saved._id
    }
  }
  res.status(201).json({ message: 'Leave request submitted', request })
})

const port = process.env.PORT || 5000
async function startServer() {
  try { databaseReady = await connectDatabase() } catch (error) {
    console.error(`MongoDB connection failed: ${error.message}`)
    if (process.env.REQUIRE_MONGODB === 'true') process.exit(1)
  }
  app.listen(port, () => console.log(`TiA People API running on http://localhost:${port}`))
}
startServer()
