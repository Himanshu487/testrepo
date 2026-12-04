import dotenv from 'dotenv'
import { connectDatabase, disconnectDatabase } from './db.js'
import { AuditLog, Employee, User } from './models.js'

dotenv.config()

const email = String(process.argv[2] || 'manager@tangentia.com').trim().toLowerCase()

async function assignManager() {
  if (!/^\S+@tangentia\.com$/.test(email)) throw new Error('Use a @tangentia.com manager email.')
  await connectDatabase()
  const user = await User.findOne({ email })
  if (!user) throw new Error(`No account found for ${email}. Create that account in the portal first.`)
  const manager = await Employee.findOne({ user: user._id })
  if (!manager) throw new Error(`The account ${email} has no employee profile.`)
  user.role = 'MANAGER'
  await user.save()
  const result = await Employee.updateMany({ _id: { $ne: manager._id } }, { $set: { manager: manager._id, ancestors: [manager._id] } })
  await AuditLog.create({ actor: user._id, action: 'DEFAULT_MANAGER_ASSIGNED', resourceType: 'Employee', resourceId: manager._id, payload: { assignedEmployeeCount: result.modifiedCount } })
  console.log(`Updated ${email} to MANAGER and assigned ${result.modifiedCount} employee records to this manager.`)
}

assignManager().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(disconnectDatabase)
