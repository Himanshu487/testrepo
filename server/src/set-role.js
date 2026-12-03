import dotenv from 'dotenv'
import { connectDatabase, disconnectDatabase } from './db.js'
import { User } from './models.js'

dotenv.config()

const email = String(process.argv[2] || '').trim().toLowerCase()
const role = String(process.argv[3] || '').trim().toUpperCase()

async function setRole() {
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Usage: npm run set-role --workspace server -- <email> <EMPLOYEE|MANAGER|HR_ADMIN>')
  if (!['EMPLOYEE', 'MANAGER', 'HR_ADMIN'].includes(role)) throw new Error('Role must be EMPLOYEE, MANAGER, or HR_ADMIN.')
  await connectDatabase()
  const user = await User.findOneAndUpdate({ email }, { $set: { role } }, { new: true })
  if (!user) throw new Error(`No account found for ${email}. Create the account in the app first.`)
  console.log(`Updated ${user.email} to ${user.role}. Sign out and back in to refresh the session.`)
}

setRole().catch(error => { console.error(error.message); process.exitCode = 1 }).finally(disconnectDatabase)
