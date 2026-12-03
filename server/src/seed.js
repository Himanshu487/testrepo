import dotenv from 'dotenv'
import { connectDatabase, disconnectDatabase } from './db.js'
import { hashPassword } from './auth.js'
import { Employee, LeaveBalance, Policy, User } from './models.js'

dotenv.config()

const policies = [
  ['Code of Conduct', '3.2'], ['IT & Data Security', '4.0'], ['Workplace Guidelines', '2.8'], ['Leave Rules', '5.1']
]

async function seed() {
  await connectDatabase()
  const user = await User.findOneAndUpdate({ email: 'aarav.mehta@tangentia.com' }, { $setOnInsert: { email: 'aarav.mehta@tangentia.com', passwordHash: await hashPassword('development-only-change-me'), role: 'EMPLOYEE' } }, { upsert: true, new: true })
  const person = await Employee.findOneAndUpdate({ employeeCode: 'EMP-1042' }, { $set: { user: user._id, firstName: 'Aarav', lastName: 'Mehta', email: user.email, designation: 'Product Designer', department: 'Digital Experience', branch: 'Bengaluru', joiningDate: new Date('2024-04-08'), lifecycleStatus: 'ACTIVE' } }, { upsert: true, new: true })
  for (const [title, version] of policies) await Policy.findOneAndUpdate({ title, version }, { $set: { title, version, isMandatory: true, isActive: true, effectiveDate: new Date('2026-12-01'), audience: ['EMPLOYEE', 'MANAGER', 'HR_ADMIN'] } }, { upsert: true })
  for (const [leaveType, allocatedDays] of [['PL', 18], ['CL', 8], ['SL', 10], ['LOP', 0]]) await LeaveBalance.findOneAndUpdate({ employee: person._id, leaveType, fiscalYear: 2026 }, { $setOnInsert: { employee: person._id, leaveType, allocatedDays, usedDays: leaveType === 'PL' ? 6 : leaveType === 'CL' ? 3 : leaveType === 'SL' ? 1 : 0, fiscalYear: 2026 } }, { upsert: true })
  console.log('TiA People development data seeded.')
  await disconnectDatabase()
}

seed().catch(error => { console.error(error); process.exitCode = 1 })
