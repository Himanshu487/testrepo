import mongoose from 'mongoose'

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI
  if (!uri) {
    if (process.env.REQUIRE_MONGODB === 'true') throw new Error('MONGODB_URI is required when REQUIRE_MONGODB=true')
    console.warn('MONGODB_URI is not set. Running with the in-memory development fallback.')
    return false
  }

  mongoose.set('strictQuery', true)
  await mongoose.connect(uri, {
    dbName: process.env.MONGODB_DB || 'tia_people'
  })
  console.log(`MongoDB connected: ${mongoose.connection.name}`)
  return true
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect()
}
